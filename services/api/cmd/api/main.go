package main

import (
	"context"
	"errors"
	"flag"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"erkek/api/internal/auth"
	"erkek/api/internal/config"
	"erkek/api/internal/db"
	"erkek/api/internal/httpapi"
	"erkek/api/internal/mail"
	"erkek/api/internal/notify"
	"erkek/api/internal/store"
)

var version = "dev"

func main() {
	healthcheck := flag.Bool("healthcheck", false, "probe the local /healthz endpoint and exit (for Docker HEALTHCHECK)")
	flag.Parse()
	if *healthcheck {
		os.Exit(probe())
	}

	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	if err := run(log); err != nil {
		log.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := db.Connect(ctx, cfg.DatabaseURL, log)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool, log); err != nil {
		return err
	}

	st := store.New(pool)
	if cfg.AdminEmail != "" && cfg.AdminPassword != "" {
		hash, err := auth.HashPassword(cfg.AdminPassword)
		if err != nil {
			return err
		}
		created, err := st.EnsureAdmin(ctx, cfg.AdminEmail, hash)
		if err != nil {
			return err
		}
		if created {
			log.Info("bootstrap admin created", "email", cfg.AdminEmail)
		} else if err := syncAdminPassword(ctx, log, st, cfg.AdminEmail, cfg.AdminPassword, hash); err != nil {
			return err
		}
	}

	mailer, err := mail.New(cfg.SMTP, log)
	if err != nil {
		return err
	}

	srv := httpapi.New(httpapi.Deps{
		Config:   cfg,
		Store:    st,
		Admin:    store.NewAdmin(pool),
		Tokens:   auth.NewTokenManager(cfg.JWTSecret, cfg.JWTTTL),
		Mailer:   mailer,
		Notifier: notify.New(cfg.BotURL, cfg.ServiceToken),
		Log:      log,
	})

	httpSrv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           srv.Router(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	// Housekeeping: drop sessions that expired or were revoked long ago.
	go func() {
		t := time.NewTicker(6 * time.Hour)
		defer t.Stop()
		for {
			if n, err := st.DeleteStaleSessions(ctx); err != nil {
				log.Warn("delete stale sessions", "err", err)
			} else if n > 0 {
				log.Info("stale sessions deleted", "count", n)
			}
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
		}
	}()

	liveDone := make(chan struct{})
	go func() {
		defer close(liveDone)
		srv.RunLive(ctx)
	}()

	errCh := make(chan error, 1)
	go func() {
		log.Info("api listening", "addr", cfg.HTTPAddr, "env", cfg.Env, "version", version)
		errCh <- httpSrv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		log.Info("shutting down")
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	err = httpSrv.Shutdown(shutdownCtx)
	<-liveDone // Shutdown does not know about WebSockets: RunLive says goodbye to them
	return err
}

func probe() int {
	addr := os.Getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	if addr[0] == ':' {
		addr = "127.0.0.1" + addr
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	// addr comes from our own HTTP_ADDR and always points at localhost.
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+addr+"/healthz", nil) //nolint:gosec // G704: local health probe
	if err != nil {
		return 1
	}
	resp, err := http.DefaultClient.Do(req) //nolint:gosec // G704: local health probe
	if err != nil {
		return 1
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

// syncAdminPassword makes ADMIN_PASSWORD the admin panel password: when the existing bootstrap admin
// has another password, it is replaced and the account's old sessions are signed out.
func syncAdminPassword(ctx context.Context, log *slog.Logger, st *store.Store, email, password, hash string) error {
	u, err := st.UserByEmail(ctx, email)
	if errors.Is(err, store.ErrNotFound) {
		return nil
	}
	if err != nil || u.Role != "admin" || auth.CheckPassword(u.PasswordHash, password) {
		return err
	}
	if err := st.SetPassword(ctx, u.ID, hash); err != nil {
		return err
	}
	if _, err := st.RevokeUserSessions(ctx, u.ID, ""); err != nil {
		return err
	}
	log.Info("admin password updated from ADMIN_PASSWORD", "email", email)
	return nil
}
