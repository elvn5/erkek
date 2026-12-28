package httpapi

import (
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"erkek/api/internal/auth"
	"erkek/api/internal/config"
	"erkek/api/internal/mail"
	"erkek/api/internal/notify"
	"erkek/api/internal/store"
	"erkek/api/openapi"
)

type Server struct {
	cfg      config.Config
	store    *store.Store
	admin    *store.Admin
	tokens   *auth.TokenManager
	mailer   mail.Mailer
	notifier *notify.Client
	log      *slog.Logger
	limiter  *rateLimiter
	live     *liveHub
	// Friend requests and messages, by user.
	communityLimiter *rateLimiter
}

type Deps struct {
	Config   config.Config
	Store    *store.Store
	Admin    *store.Admin
	Tokens   *auth.TokenManager
	Mailer   mail.Mailer
	Notifier *notify.Client
	Log      *slog.Logger
}

func New(d Deps) *Server {
	return &Server{
		cfg: d.Config, store: d.Store, admin: d.Admin, tokens: d.Tokens,
		mailer: d.Mailer, notifier: d.Notifier, log: d.Log,
		limiter:          newRateLimiter(20, time.Minute),
		communityLimiter: newRateLimiter(60, time.Minute),
		live:             newLiveHub(),
	}
}

func (s *Server) Router() *gin.Engine {
	if s.cfg.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	// Only Caddy (on the private docker network) may set X-Forwarded-For.
	_ = r.SetTrustedProxies([]string{"127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"})
	r.Use(gin.Recovery(), s.requestLog(), s.cors())
	r.MaxMultipartMemory = 1 << 20

	r.GET("/healthz", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"status": "ok"}) })
	r.GET("/readyz", s.ready)

	v1 := r.Group("/api/v1")
	v1.GET("/health", s.ready)
	v1.GET("/openapi.yaml", func(c *gin.Context) { c.Data(http.StatusOK, "application/yaml", openapi.Spec) })

	authG := v1.Group("/auth", s.rateLimit())
	authG.POST("/register", s.register)
	authG.POST("/login", s.login)
	authG.POST("/admin-login", s.adminLogin)
	authG.POST("/refresh", s.refresh)
	authG.POST("/logout", s.requireAuth(), s.logout)
	authG.POST("/verify-email", s.verifyEmail)
	authG.POST("/resend-verification", s.requireAuth(), s.resendVerification)
	authG.POST("/forgot-password", s.forgotPassword)
	authG.POST("/reset-password", s.resetPassword)

	me := v1.Group("/me", s.requireAuth())
	me.GET("", s.getMe)
	me.PATCH("", s.updateMe)
	me.POST("/password", s.changePassword)
	me.GET("/sessions", s.listSessions)
	me.DELETE("/sessions", s.revokeOtherSessions)
	me.DELETE("/sessions/:id", s.revokeSession)
	me.POST("/telegram", s.createTelegramLink)
	me.DELETE("/telegram", s.unlinkTelegram)
	me.GET("/history", s.history)
	me.DELETE("/history", s.clearHistory)
	me.PUT("/history/:postId", s.recordView)
	me.DELETE("/history/:postId", s.deleteView)
	me.GET("/quests", s.questPath)
	me.POST("/quests/progress", s.advanceQuest)
	me.GET("/measurements", s.latestMeasurement)
	me.POST("/measurements", s.addMeasurement)
	me.GET("/business", s.business)
	me.PUT("/business/niches/:id", s.putNiche)
	me.DELETE("/business/niches/:id", s.deleteNiche)
	me.PUT("/business/niches/:id/records/:day", s.putNicheRecord)
	me.DELETE("/business/niches/:id/records/:day", s.deleteNicheRecord)
	me.GET("/level", s.level)
	me.GET("/community", s.community)
	me.PUT("/push-ups/:id", s.addSet(store.PushUps))
	me.PUT("/squats/:id", s.addSet(store.Squats))
	me.PUT("/plank/:id", s.addSet(store.Plank))
	me.PUT("/pike-push-ups/:id", s.addSet(store.PikePushUps))
	me.PUT("/handstand-push-ups/:id", s.addSet(store.HandstandPushUps))
	me.PUT("/side-plank-raises/:id", s.addSet(store.SidePlankRaises))
	me.PUT("/neck-curls/:id", s.addSet(store.NeckCurls))
	me.PUT("/neck-extensions/:id", s.addSet(store.NeckExtensions))

	// Article images: public so <img> tags load without a token; names are random.
	v1.GET("/uploads/:name", s.serveUpload)

	// The home feed, stories and profiles are public so search engines (and the SSR web app) can read them;
	// a signed-in reader still gets their own liked / following flags.
	public := v1.Group("", s.optionalAuth())
	public.GET("/feed", s.homeFeed) // signed out: only for_you
	public.GET("/posts/:id", s.getPost)
	public.GET("/posts/:id/replies", s.postReplies)
	public.GET("/users/:username", s.getProfile)
	public.GET("/users/:username/posts", s.userPosts)
	v1.GET("/sitemap.xml", s.sitemap)

	// A WebSocket: browsers cannot add an Authorization header, so the token is its first message.
	v1.GET("/notifications/live", s.liveNotifications)

	social := v1.Group("", s.requireAuth())
	social.POST("/posts", s.createPost)
	social.PATCH("/posts/:id", s.updatePost)
	social.POST("/uploads", s.uploadImage)
	social.DELETE("/posts/:id", s.deletePost)
	social.PUT("/posts/:id/like", s.setLike(true))
	social.DELETE("/posts/:id/like", s.setLike(false))
	social.PUT("/posts/:id/repost", s.setRepost(true))
	social.DELETE("/posts/:id/repost", s.setRepost(false))
	social.GET("/users/:username/followers", s.userFollows("followers"))
	social.GET("/users/:username/following", s.userFollows("following"))
	social.PUT("/users/:username/follow", s.setFollow(true))
	social.DELETE("/users/:username/follow", s.setFollow(false))
	social.GET("/search/posts", s.searchPosts)
	social.GET("/search/users", s.searchUsers)
	social.GET("/explore/trends", s.trends)
	social.GET("/explore/who-to-follow", s.whoToFollow)
	social.GET("/notifications", s.listNotifications)
	social.GET("/notifications/unread-count", s.unreadNotifications)
	social.POST("/notifications/read", s.readNotifications)

	// Friends and private messages, for those who have finished three quests.
	com := v1.Group("/community", s.requireAuth(), s.requireCommunity())
	com.GET("/people", s.people)
	com.GET("/friends", s.friends)
	com.PUT("/friends/:username", s.limitWrites(), s.befriend)
	com.DELETE("/friends/:username", s.unfriend)
	com.GET("/blocks", s.blocked)
	com.PUT("/blocks/:username", s.block)
	com.DELETE("/blocks/:username", s.unblock)
	com.GET("/chats/:username/messages", s.messages)
	com.PUT("/chats/:username/messages/:id", s.limitWrites(), s.sendMessage)
	com.POST("/chats/:username/read", s.readMessages)

	notes := v1.Group("/notes", s.requireAuth())
	notes.GET("", s.listNotes)
	notes.POST("", s.createNote)
	notes.PUT("/:id", s.updateNote)
	notes.DELETE("/:id", s.deleteNote)

	adm := v1.Group("/admin", s.requireAuth(), s.requireAdmin())
	adm.GET("/stats", s.adminStats)
	adm.GET("/dashboard", s.adminDashboard)
	adm.GET("/users", s.adminListUsers)
	adm.POST("/users", s.adminCreateUser)
	adm.GET("/users/:id", s.adminGetUser)
	adm.PATCH("/users/:id", s.adminUpdateUser)
	adm.DELETE("/users/:id", s.adminDeleteUser)
	adm.GET("/users/:id/progress", s.adminUserProgress)
	adm.PUT("/users/:id/progress/:questId", s.adminSetProgress)
	adm.DELETE("/users/:id/progress/:questId", s.adminDeleteProgress)
	adm.GET("/posts", s.adminListPosts)
	adm.POST("/posts", s.adminCreatePost)
	adm.GET("/posts/:id", s.adminGetPost)
	adm.PATCH("/posts/:id", s.adminUpdatePost)
	adm.DELETE("/posts/:id", s.adminDeletePost)
	adm.GET("/tables", s.adminTables)
	adm.GET("/tables/:table", s.adminTable)
	adm.GET("/tables/:table/rows", s.adminRows)
	adm.POST("/tables/:table/rows", s.adminInsert)
	adm.GET("/tables/:table/rows/:id", s.adminGet)
	adm.PATCH("/tables/:table/rows/:id", s.adminUpdate)
	adm.DELETE("/tables/:table/rows/:id", s.adminDelete)
	adm.POST("/users/:id/notify", s.adminNotifyUser)

	// Service-to-service endpoints. Not routed by Caddy; reachable only inside the docker network.
	internal := r.Group("/internal", s.requireServiceToken())
	internal.POST("/telegram/link", s.internalTelegramLink)
	internal.GET("/telegram/users/:chatId", s.internalTelegramUser)
	internal.DELETE("/telegram/users/:chatId", s.internalTelegramUnlink)
	internal.GET("/stats", s.internalStats)

	r.NoRoute(func(c *gin.Context) { fail(c, http.StatusNotFound, "not found") })
	return r
}

func (s *Server) ready(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
	defer cancel()
	if err := s.store.Ping(ctx); err != nil {
		fail(c, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

// ---- helpers ----

func fail(c *gin.Context, status int, msg string) {
	c.AbortWithStatusJSON(status, gin.H{"error": msg})
}

// storeErr maps store errors to HTTP responses.
func (s *Server) storeErr(c *gin.Context, err error) {
	var ve store.ValidationError
	switch {
	case errors.Is(err, store.ErrNotFound):
		fail(c, http.StatusNotFound, "not found")
	case errors.Is(err, store.ErrConflict):
		fail(c, http.StatusConflict, "already exists")
	case errors.Is(err, store.ErrForbidden):
		fail(c, http.StatusForbidden, "forbidden")
	case errors.As(err, &ve):
		fail(c, http.StatusBadRequest, ve.Msg)
	default:
		s.log.Error("internal error", "path", c.FullPath(), "err", err)
		fail(c, http.StatusInternalServerError, "internal error")
	}
}

func (s *Server) sendMailAsync(msg mail.Message) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := s.mailer.Send(ctx, msg); err != nil {
			s.log.Error("send email failed", "to", msg.To, "subject", msg.Subject, "err", err)
		}
	}()
}

func (s *Server) notifyTelegramAsync(chatID *int64, text string) {
	if chatID == nil || s.notifier == nil {
		return
	}
	id := *chatID
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := s.notifier.Telegram(ctx, id, text); err != nil {
			s.log.Warn("telegram notify failed", "err", err)
		}
	}()
}

// ---- middleware ----

const (
	ctxUserID    = "uid"
	ctxRole      = "role"
	ctxSessionID = "sid"
)

// anonymousViewer stands in for a signed-out reader: a valid uuid that matches no user,
// so per-viewer flags (liked, following, isMe) come out false.
const anonymousViewer = "00000000-0000-0000-0000-000000000000"

// optionalAuth lets signed-out readers through as anonymousViewer. A token that is sent but
// invalid is still a 401, so the client refreshes it instead of silently reading anonymously.
func (s *Server) optionalAuth() gin.HandlerFunc {
	auth := s.requireAuth()
	return func(c *gin.Context) {
		if c.GetHeader("Authorization") == "" {
			c.Set(ctxUserID, anonymousViewer)
			c.Next()
			return
		}
		auth(c)
	}
}

func (s *Server) requireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.GetHeader("Authorization")
		token, ok := strings.CutPrefix(h, "Bearer ")
		if !ok || token == "" {
			fail(c, http.StatusUnauthorized, "missing bearer token")
			return
		}
		claims, err := s.tokens.Parse(token)
		if err != nil {
			fail(c, http.StatusUnauthorized, "invalid or expired token")
			return
		}
		// One indexed lookup per request makes logout / revocation effective immediately.
		active, err := s.store.SessionActive(c.Request.Context(), claims.SessionID, claims.Subject)
		if err != nil {
			s.storeErr(c, err)
			return
		}
		if !active {
			fail(c, http.StatusUnauthorized, "session expired or revoked")
			return
		}
		c.Set(ctxUserID, claims.Subject)
		c.Set(ctxRole, claims.Role)
		c.Set(ctxSessionID, claims.SessionID)
		c.Next()
	}
}

func (s *Server) requireAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Re-check the role in the DB so a demoted admin loses access before the JWT expires.
		u, err := s.store.UserByID(c.Request.Context(), c.GetString(ctxUserID))
		if err != nil || u.Role != "admin" {
			fail(c, http.StatusForbidden, "admin only")
			return
		}
		c.Next()
	}
}

func (s *Server) requireServiceToken() gin.HandlerFunc {
	return func(c *gin.Context) {
		got := c.GetHeader("X-Service-Token")
		if s.cfg.ServiceToken == "" || subtle.ConstantTimeCompare([]byte(got), []byte(s.cfg.ServiceToken)) != 1 {
			fail(c, http.StatusUnauthorized, "invalid service token")
			return
		}
		c.Next()
	}
}

func (s *Server) cors() gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if origin != "" && slices.Contains(s.cfg.CORSOrigins, origin) {
			h := c.Writer.Header()
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Vary", "Origin")
			h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			h.Set("Access-Control-Max-Age", "600")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func (s *Server) requestLog() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		path := c.FullPath()
		if path == "/healthz" || path == "/readyz" {
			return
		}
		s.log.Info("http",
			"method", c.Request.Method,
			"path", c.Request.URL.Path,
			"status", c.Writer.Status(),
			"dur_ms", time.Since(start).Milliseconds(),
			"ip", c.ClientIP(),
		)
	}
}

func (s *Server) rateLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !s.limiter.Allow(c.ClientIP()) {
			fail(c, http.StatusTooManyRequests, "too many requests, try again later")
			return
		}
		c.Next()
	}
}
