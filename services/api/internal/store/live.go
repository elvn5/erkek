package store

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

// LiveEvent is one announcement of the database triggers (migration 0016): something changed for UserID.
type LiveEvent struct {
	UserID string `json:"user"`
	// NotificationID is set when a notification was added; otherwise some were read or removed.
	NotificationID string `json:"notification"`
	// SessionID is set when that session was signed out.
	SessionID string `json:"session"`
}

// ListenLive receives the announcements of every API instance until ctx ends or the connection fails.
// ready is called once listening has started: whatever happened before that was missed.
func (s *Store) ListenLive(ctx context.Context, ready func(), handle func(LiveEvent)) error {
	pooled, err := s.pool.Acquire(ctx)
	if err != nil {
		return err
	}
	// Taken out of the pool for good: a listening connection must not serve other queries.
	conn := pooled.Hijack()
	defer conn.Close(context.WithoutCancel(ctx)) //nolint:errcheck // the connection is done with either way

	if _, err := conn.Exec(ctx, "LISTEN live"); err != nil {
		return err
	}
	ready()
	for {
		// A quiet minute ends in a ping, which notices a connection that died silently.
		waitCtx, cancel := context.WithTimeout(ctx, time.Minute)
		n, err := conn.WaitForNotification(waitCtx)
		cancel()
		if err != nil {
			if ctx.Err() != nil || !pgconn.Timeout(err) {
				return err
			}
			pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
			err = conn.Ping(pingCtx)
			cancel()
			if err != nil {
				return err
			}
			continue
		}
		var e LiveEvent
		if err := json.Unmarshal([]byte(n.Payload), &e); err != nil {
			return fmt.Errorf("live payload %q: %w", n.Payload, err)
		}
		handle(e)
	}
}
