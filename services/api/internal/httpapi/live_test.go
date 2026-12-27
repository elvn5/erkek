package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"erkek/api/internal/store"
)

type liveHarness struct {
	*apiHarness
	url  string
	stop context.CancelFunc
	done chan struct{}
}

func (h *apiHarness) goLive() *liveHarness {
	h.t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	l := &liveHarness{apiHarness: h, stop: cancel, done: make(chan struct{})}
	go func() {
		defer close(l.done)
		h.server.RunLive(ctx)
	}()
	web := httptest.NewServer(h.router)
	h.t.Cleanup(func() {
		cancel()
		<-l.done
		web.Close()
	})
	l.url = web.URL + "/api/v1/notifications/live"
	return l
}

func (h *apiHarness) signUp(name string) authResponse {
	h.t.Helper()
	var r authResponse
	h.call("POST", "/api/v1/auth/register", "",
		map[string]string{"email": name + "@example.com", "password": "password123", "name": name}, http.StatusCreated, &r)
	h.call("PATCH", "/api/v1/me", r.AccessToken, map[string]string{"username": name}, http.StatusOK, nil)
	return r
}

type liveClient struct {
	t  *testing.T
	ws *websocket.Conn
}

func (l *liveHarness) dial(token string) *liveClient {
	l.t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	ws, _, err := websocket.Dial(ctx, l.url, nil)
	if err != nil {
		l.t.Fatalf("dial: %v", err)
	}
	l.t.Cleanup(func() { _ = ws.CloseNow() })
	if err := wsjson.Write(ctx, ws, map[string]string{"token": token}); err != nil {
		l.t.Fatalf("send token: %v", err)
	}
	return &liveClient{l.t, ws}
}

func (c *liveClient) read() (liveMessage, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var m liveMessage
	err := wsjson.Read(ctx, c.ws, &m)
	return m, err
}

// expect reads messages until one of the wanted type with the wanted count; others may come before it.
func (c *liveClient) expect(kind string, unread int64) liveMessage {
	c.t.Helper()
	for {
		m, err := c.read()
		if err != nil {
			c.t.Fatalf("waiting for %s, unread %d: %v", kind, unread, err)
		}
		if m.Type == kind && m.Unread != nil && *m.Unread == unread {
			return m
		}
	}
}

func (c *liveClient) expectClose(code websocket.StatusCode) {
	c.t.Helper()
	for {
		if _, err := c.read(); err != nil {
			if got := websocket.CloseStatus(err); got != code {
				c.t.Fatalf("closed with %d, want %d (%v)", got, code, err)
			}
			return
		}
	}
}

func TestLiveNotifications(t *testing.T) {
	l := newHarness(t).goLive()
	alice, bob := l.signUp("alice"), l.signUp("bob")
	phone, laptop, other := l.dial(alice.AccessToken), l.dial(alice.AccessToken), l.dial(bob.AccessToken)
	phone.expect("ready", 0)
	laptop.expect("ready", 0)
	other.expect("ready", 0)

	// A new notification reaches every device of its recipient.
	l.call("PUT", "/api/v1/users/alice/follow", bob.AccessToken, nil, http.StatusOK, nil)
	for _, c := range []*liveClient{phone, laptop} {
		m := c.expect("notification", 1)
		if m.Notification == nil || m.Notification.Kind != "follow" || m.Notification.Actor.Username != "bob" || m.Notification.Read {
			t.Fatalf("follow: %+v", m.Notification)
		}
	}
	var post store.Post
	l.call("POST", "/api/v1/posts", alice.AccessToken, map[string]any{"body": "Hello"}, http.StatusCreated, &post)
	l.call("PUT", "/api/v1/posts/"+post.ID+"/like", bob.AccessToken, nil, http.StatusOK, nil)
	if m := phone.expect("notification", 2); m.Notification.Post == nil || m.Notification.Post.ID != post.ID {
		t.Fatalf("like: %+v", m.Notification)
	}

	// Taking it back, and reading on one device, update the count on all of them.
	l.call("DELETE", "/api/v1/posts/"+post.ID+"/like", bob.AccessToken, nil, http.StatusOK, nil)
	phone.expect("unread", 1)
	l.call("POST", "/api/v1/notifications/read", alice.AccessToken, nil, http.StatusNoContent, nil)
	phone.expect("unread", 0)
	laptop.expect("unread", 0)

	// Bob got nothing of this: his first news is about himself.
	l.call("PUT", "/api/v1/users/bob/follow", alice.AccessToken, nil, http.StatusOK, nil)
	if m, err := other.read(); err != nil || m.Type != "notification" || m.Notification.Actor.Username != "alice" {
		t.Fatalf("bob: %+v, %v", m, err)
	}
}

// Two instances of the API share the database: a change made through one reaches sockets of the other.
func TestLiveAcrossInstances(t *testing.T) {
	first := newHarness(t)
	second := &apiHarness{t: t, store: first.store}
	second.server = New(Deps{Config: first.server.cfg, Store: first.store, Admin: first.server.admin,
		Tokens: first.server.tokens, Mailer: first.server.mailer, Log: first.server.log})
	second.router = second.server.Router()
	l := second.goLive()

	alice, bob := first.signUp("alice"), first.signUp("bob")
	c := l.dial(alice.AccessToken)
	c.expect("ready", 0)
	first.call("PUT", "/api/v1/users/alice/follow", bob.AccessToken, nil, http.StatusOK, nil)
	c.expect("notification", 1)
}

func TestLiveCatchesUp(t *testing.T) {
	l := newHarness(t).goLive()
	alice, bob := l.signUp("alice"), l.signUp("bob")
	c := l.dial(alice.AccessToken)
	c.expect("ready", 0)
	_ = c.ws.Close(websocket.StatusNormalClosure, "")
	l.call("PUT", "/api/v1/users/alice/follow", bob.AccessToken, nil, http.StatusOK, nil)
	c = l.dial(alice.AccessToken)
	c.expect("ready", 1)

	// When the listening connection is lost, clients are told to start over.
	if n, err := l.killListener(); err != nil || n != 1 {
		t.Fatalf("killed %d listeners: %v", n, err)
	}
	c.expect("ready", 1)
}

// killListener ends the database connection that LISTENs.
func (l *liveHarness) killListener() (int64, error) {
	tag, err := l.pool.Exec(context.Background(), `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
		WHERE datname = current_database() AND query = 'LISTEN live' AND pid <> pg_backend_pid()`)
	return tag.RowsAffected(), err
}

func TestLiveRequiresSession(t *testing.T) {
	l := newHarness(t).goLive()
	l.dial("garbage").expectClose(closeUnauthorized)

	// Signing out closes the sockets of that session only.
	alice := l.signUp("alice")
	var second authResponse
	l.call("POST", "/api/v1/auth/login", "", map[string]string{"email": "alice@example.com", "password": "password123"}, http.StatusOK, &second)
	out, stays := l.dial(alice.AccessToken), l.dial(second.AccessToken)
	out.expect("ready", 0)
	stays.expect("ready", 0)
	l.call("POST", "/api/v1/auth/logout", alice.AccessToken, nil, http.StatusNoContent, nil)
	out.expectClose(closeUnauthorized)
	l.dial(alice.AccessToken).expectClose(closeUnauthorized)

	// A restart says goodbye, and lets nobody in any more.
	l.stop()
	stays.expectClose(websocket.StatusGoingAway)
	<-l.done
	l.dial(second.AccessToken).expectClose(websocket.StatusGoingAway)
}

func TestLiveOrigin(t *testing.T) {
	web := httptest.NewServer(testServer()) // allows http://localhost:4200
	defer web.Close()
	for origin, allowed := range map[string]bool{
		"":                       true, // native apps
		web.URL:                  true,
		"http://localhost:4200":  true,
		"https://localhost:4200": false,
		"https://evil.example":   false,
		"null":                   false,
	} {
		header := http.Header{}
		if origin != "" {
			header.Set("Origin", origin)
		}
		ws, resp, err := websocket.Dial(context.Background(), web.URL+"/api/v1/notifications/live", &websocket.DialOptions{HTTPHeader: header})
		if allowed {
			if err != nil {
				t.Errorf("origin %q: %v", origin, err)
				continue
			}
			_ = ws.CloseNow()
		} else if err == nil || resp == nil || resp.StatusCode != http.StatusForbidden {
			t.Errorf("origin %q must be refused with 403, got %v", origin, err)
		}
	}

	// A token in the URL is not looked at: only the first message counts.
	ws, resp, err := websocket.Dial(context.Background(), web.URL+"/api/v1/notifications/live?token=x", nil)
	if err != nil {
		t.Fatal(err, resp)
	}
	_ = ws.Write(context.Background(), websocket.MessageText, []byte("not json"))
	(&liveClient{t, ws}).expectClose(websocket.StatusInvalidFramePayloadData)
	if w := do(testServer(), http.MethodGet, "/api/v1/notifications/live", nil); w.Code != http.StatusUpgradeRequired {
		t.Errorf("plain GET: status %d", w.Code)
	}
}
