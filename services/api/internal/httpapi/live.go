package httpapi

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/gin-gonic/gin"

	"erkek/api/internal/store"
)

const (
	// closeUnauthorized tells the client to renew its access token, or that the session is over.
	closeUnauthorized websocket.StatusCode = 4401

	liveAuthTimeout  = 10 * time.Second
	liveWriteTimeout = 10 * time.Second
	livePingInterval = 30 * time.Second
	// liveQueue is how many changes may wait for a slow connection before it is dropped.
	liveQueue = 64
)

// ---- hub: the WebSockets held by this API instance ----

type liveClose struct {
	code   websocket.StatusCode
	reason string
}

type liveConn struct {
	userID, sessionID string
	// events are changes to pass on; the zero event means some may have been missed.
	events chan store.LiveEvent
	closed chan liveClose
}

func (c *liveConn) close(code websocket.StatusCode, reason string) {
	select {
	case c.closed <- liveClose{code, reason}:
	default: // already closing
	}
}

func (c *liveConn) push(e store.LiveEvent) {
	select {
	case c.events <- e:
	default:
		c.close(websocket.StatusTryAgainLater, "too slow")
	}
}

type liveHub struct {
	mu    sync.Mutex
	users map[string]map[*liveConn]struct{}
	down  bool
	wg    sync.WaitGroup
}

func newLiveHub() *liveHub {
	return &liveHub{users: map[string]map[*liveConn]struct{}{}}
}

// add registers a connection; false means the server is shutting down.
func (h *liveHub) add(c *liveConn) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.down {
		return false
	}
	if h.users[c.userID] == nil {
		h.users[c.userID] = map[*liveConn]struct{}{}
	}
	h.users[c.userID][c] = struct{}{}
	h.wg.Add(1)
	return true
}

func (h *liveHub) remove(c *liveConn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.users[c.userID], c)
	if len(h.users[c.userID]) == 0 {
		delete(h.users, c.userID)
	}
	h.wg.Done()
}

func (h *liveHub) dispatch(e store.LiveEvent) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.users[e.UserID] {
		switch e.SessionID {
		case "":
			c.push(e)
		case c.sessionID:
			c.close(closeUnauthorized, "signed out")
		}
	}
}

func (h *liveHub) each(f func(*liveConn)) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for _, conns := range h.users {
		for c := range conns {
			f(c)
		}
	}
}

// resync makes every connection start over from the database.
func (h *liveHub) resync() {
	h.each(func(c *liveConn) { c.push(store.LiveEvent{}) })
}

// shutdown says goodbye to all connections and waits for them to finish.
func (h *liveHub) shutdown() {
	h.mu.Lock()
	h.down = true
	h.mu.Unlock()
	h.each(func(c *liveConn) { c.close(websocket.StatusGoingAway, "server restarting") })
	h.wg.Wait()
}

// RunLive feeds the WebSockets of this instance with changes made through any instance, until ctx ends;
// then it closes them.
func (s *Server) RunLive(ctx context.Context) {
	defer s.live.shutdown()
	for {
		err := s.store.ListenLive(ctx, s.live.resync, s.live.dispatch)
		if ctx.Err() != nil {
			return
		}
		s.log.Warn("live notifications: listening again", "err", err)
		select {
		case <-ctx.Done():
			return
		case <-time.After(2 * time.Second):
		}
	}
}

// ---- one connection ----

type liveAuth struct {
	Token string `json:"token"`
}

// liveMessage goes to the client:
//   - "ready": signed in, or changes may have been missed: load the list anew;
//   - "notification": a new one arrived;
//   - "unread": some were read or removed;
//   - "ping": nothing new; silence longer than a minute means the connection is dead.
type liveMessage struct {
	Type         string              `json:"type"`
	Unread       *int64              `json:"unread,omitempty"`
	Notification *store.Notification `json:"notification,omitempty"`
}

// upgradeWriter sends the 101 header past gin, which since 1.11 refuses to hand over a connection
// that it has written a header to.
type upgradeWriter struct{ gin.ResponseWriter }

func (w upgradeWriter) WriteHeaderNow() {
	if raw, ok := w.ResponseWriter.(interface{ Unwrap() http.ResponseWriter }); ok {
		raw.Unwrap().WriteHeader(w.Status())
	}
}

func (s *Server) liveNotifications(c *gin.Context) {
	// Same-origin pages and native apps (no Origin header) are let in, and the origins listed here.
	origins := slices.Clone(s.cfg.CORSOrigins)
	if s.cfg.PublicURL != "" {
		origins = append(origins, s.cfg.PublicURL)
	}
	ws, err := websocket.Accept(upgradeWriter{c.Writer}, c.Request, &websocket.AcceptOptions{OriginPatterns: origins})
	if err != nil {
		c.Abort() // Accept has responded
		return
	}
	defer ws.CloseNow() //nolint:errcheck // a no-op after a proper close
	ws.SetReadLimit(4 << 10)

	ctx := c.Request.Context()
	conn, end := s.authenticateLive(ctx, ws)
	if conn != nil {
		defer s.live.remove(conn) // after the goodbye below: shutdown waits for it
		if end, err = s.serveLive(ctx, ws, conn); err != nil {
			s.log.Error("live notifications", "err", err)
			end = liveClose{websocket.StatusInternalError, "internal error"}
		}
	}
	if end.code != 0 {
		_ = ws.Close(end.code, end.reason)
	}
}

var liveUnauthorized = liveClose{closeUnauthorized, "invalid or expired token"}

// authenticateLive reads the token, the client's first message, and registers the connection.
// A nil connection is to be closed as told.
func (s *Server) authenticateLive(ctx context.Context, ws *websocket.Conn) (*liveConn, liveClose) {
	ctx, cancel := context.WithTimeout(ctx, liveAuthTimeout)
	defer cancel()
	var first liveAuth
	if err := wsjson.Read(ctx, ws, &first); err != nil {
		return nil, liveClose{websocket.StatusPolicyViolation, "expected a token"}
	}
	claims, err := s.tokens.Parse(first.Token)
	if err != nil {
		return nil, liveUnauthorized
	}
	conn := &liveConn{
		userID: claims.Subject, sessionID: claims.SessionID,
		events: make(chan store.LiveEvent, liveQueue), closed: make(chan liveClose, 1),
	}
	if !s.live.add(conn) {
		return nil, liveClose{websocket.StatusGoingAway, "server restarting"}
	}
	return conn, liveClose{}
}

// serveLive passes changes on until either side ends the connection. A zero code means the client is gone.
// conn is registered before anything is read from the database, so no change falls in between.
func (s *Server) serveLive(ctx context.Context, ws *websocket.Conn, conn *liveConn) (liveClose, error) {
	// The client has nothing more to say: this answers its pings and ends ctx when it disconnects.
	ctx = ws.CloseRead(ctx)
	conn.push(store.LiveEvent{})
	ping := time.NewTicker(livePingInterval)
	defer ping.Stop()

	for active := false; ; {
		var msg liveMessage
		var err error
		select {
		case <-ctx.Done():
			return liveClose{}, nil
		case end := <-conn.closed:
			return end, nil
		case e := <-conn.events:
			if !active {
				if active, err = s.store.SessionActive(ctx, conn.sessionID, conn.userID); err != nil {
					break
				}
				if !active {
					return liveUnauthorized, nil
				}
			}
			msg, err = s.liveUpdate(ctx, conn.userID, e)
		case <-ping.C:
			// Sessions also end without an announcement: they expire, or the account is deleted.
			if active, err = s.store.SessionActive(ctx, conn.sessionID, conn.userID); err != nil {
				break
			}
			if !active {
				return liveUnauthorized, nil
			}
			msg = liveMessage{Type: "ping"}
		}
		if err == nil {
			writeCtx, cancel := context.WithTimeout(ctx, liveWriteTimeout)
			err = wsjson.Write(writeCtx, ws, msg)
			if err == nil && msg.Type == "ping" {
				err = ws.Ping(writeCtx) // the pong shows that the client is still there
			}
			cancel()
			if err != nil {
				return liveClose{}, nil //nolint:nilerr // the client is gone
			}
			continue
		}
		if ctx.Err() != nil {
			return liveClose{}, nil
		}
		return liveClose{}, err
	}
}

// liveUpdate describes a change with the state of the database now, so late messages are never stale.
func (s *Server) liveUpdate(ctx context.Context, userID string, e store.LiveEvent) (liveMessage, error) {
	msg := liveMessage{Type: "unread"}
	switch {
	case e.UserID == "":
		msg.Type = "ready"
	case e.NotificationID != "":
		n, err := s.store.NotificationByID(ctx, userID, e.NotificationID)
		if err == nil {
			msg.Type, msg.Notification = "notification", &n
		} else if !errors.Is(err, store.ErrNotFound) { // not found: already taken back
			return msg, err
		}
	}
	unread, err := s.store.UnreadNotifications(ctx, userID)
	msg.Unread = &unread
	return msg, err
}
