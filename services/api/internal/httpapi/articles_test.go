package httpapi

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"erkek/api/internal/store"
)

// A 1x1 PNG.
var tinyPNG = []byte{
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
	0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
	0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
	0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
	0x42, 0x60, 0x82,
}

func (h *apiHarness) upload(token, filename string, data []byte, wantStatus int) string {
	h.t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	fw, _ := mw.CreateFormFile("file", filename)
	_, _ = fw.Write(data)
	_ = mw.Close()
	req := httptest.NewRequest(http.MethodPost, "/api/v1/uploads", &buf)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	h.router.ServeHTTP(w, req)
	if w.Code != wantStatus {
		h.t.Fatalf("upload %s: status %d, want %d; body: %s", filename, w.Code, wantStatus, w.Body.String())
	}
	var out struct{ URL string }
	_ = json.Unmarshal(w.Body.Bytes(), &out)
	return out.URL
}

func TestArticles(t *testing.T) {
	h := newHarness(t)
	alice := h.register("alice@example.com", "alice")
	bob := h.register("bob@example.com", "bob")

	// Images: sniffed from the bytes, served publicly with a fixed type.
	cover := h.upload(alice.AccessToken, "cover.png", tinyPNG, http.StatusCreated)
	if !strings.HasPrefix(cover, "/api/v1/uploads/") || !strings.HasSuffix(cover, ".png") {
		t.Fatalf("upload url = %q", cover)
	}
	h.upload(alice.AccessToken, "evil.png", []byte("<script>alert(1)</script>"), http.StatusUnsupportedMediaType)
	h.upload(alice.AccessToken, "big.png", append(append([]byte{}, tinyPNG...), make([]byte, 6<<20)...), http.StatusRequestEntityTooLarge)
	req := httptest.NewRequest(http.MethodGet, cover, nil)
	w := httptest.NewRecorder()
	h.router.ServeHTTP(w, req)
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "image/png" || !bytes.Equal(w.Body.Bytes(), tinyPNG) {
		t.Fatalf("serve upload: %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	h.call("GET", "/api/v1/uploads/..%2f..%2fetc%2fpasswd", "", nil, http.StatusNotFound, nil)
	h.call("GET", "/api/v1/uploads/0123456789abcdef0123456789abcdef.png", "", nil, http.StatusNotFound, nil)

	// Publishing: HTML is cleaned, body keeps a plain-text excerpt, mentions notify.
	html := `<h2>Part one</h2><p>Lifting at the #gym with @bob<script>alert(1)</script></p>` +
		`<p><img src="` + cover + `"><img src="https://tracker.example/p.gif"></p><p>` + strings.Repeat("word ", 450) + `</p>`
	var story store.Post
	h.call("POST", "/api/v1/posts", alice.AccessToken, map[string]any{
		"title": "  My first story ", "subtitle": "How it went", "coverUrl": cover, "contentHtml": html,
	}, http.StatusCreated, &story)
	if story.Title != "My first story" || story.Subtitle != "How it went" || story.CoverURL != cover || story.ReadingMinutes != 3 {
		t.Fatalf("story: %+v", story)
	}
	if strings.Contains(story.ContentHTML, "script") || strings.Contains(story.ContentHTML, "tracker") || !strings.Contains(story.ContentHTML, `<img src="`+cover+`"`) {
		t.Fatalf("contentHtml not cleaned: %s", story.ContentHTML)
	}
	if !strings.HasPrefix(story.Body, "Part one Lifting at the #gym with @bob") || len([]rune(story.Body)) > 280 {
		t.Fatalf("excerpt body = %q", story.Body)
	}

	// Validation.
	h.call("POST", "/api/v1/posts", alice.AccessToken, map[string]any{"title": "", "contentHtml": "<p>x</p>"}, http.StatusBadRequest, nil)
	h.call("POST", "/api/v1/posts", alice.AccessToken, map[string]any{"title": "T", "contentHtml": "<p> </p><script>x</script>"}, http.StatusBadRequest, nil)
	h.call("POST", "/api/v1/posts", alice.AccessToken, map[string]any{"title": "T", "contentHtml": "<p>x</p>", "coverUrl": "https://evil.example/a.png"}, http.StatusBadRequest, nil)
	h.call("POST", "/api/v1/posts", alice.AccessToken, map[string]any{"title": "T", "contentHtml": "<p>x</p>", "replyToId": story.ID}, http.StatusBadRequest, nil)

	// Lists carry no HTML; the single post does.
	var feed store.FeedPage
	h.call("GET", "/api/v1/feed?tab=for_you", bob.AccessToken, nil, http.StatusOK, &feed)
	if len(feed.Items) != 1 || feed.Items[0].Post.Title != "My first story" || feed.Items[0].Post.ContentHTML != "" {
		t.Fatalf("feed: %+v", feed.Items)
	}
	var detail store.PostDetail
	h.call("GET", "/api/v1/posts/"+story.ID, bob.AccessToken, nil, http.StatusOK, &detail)
	if !strings.Contains(detail.Post.ContentHTML, "<h2>Part one</h2>") {
		t.Fatalf("detail html: %s", detail.Post.ContentHTML)
	}

	// Search covers the whole text; trends count hashtags inside stories.
	h.call("GET", "/api/v1/search/posts?q=first+story", bob.AccessToken, nil, http.StatusOK, &feed)
	if len(feed.Items) != 1 {
		t.Fatalf("search title: %+v", feed.Items)
	}
	var notes store.NotificationPage
	h.call("GET", "/api/v1/notifications", bob.AccessToken, nil, http.StatusOK, &notes)
	if len(notes.Items) != 1 || notes.Items[0].Kind != "mention" {
		t.Fatalf("mention notification: %+v", notes.Items)
	}

	// Replies stay short posts.
	var reply store.Post
	h.call("POST", "/api/v1/posts", bob.AccessToken, map[string]any{"body": "Great read", "replyToId": story.ID}, http.StatusCreated, &reply)
	if reply.Title != "" {
		t.Fatalf("reply: %+v", reply)
	}

	// Editing: author only, stories only.
	var edited store.Post
	h.call("PATCH", "/api/v1/posts/"+story.ID, alice.AccessToken, map[string]any{"title": "Edited", "contentHtml": "<p>Short now</p>"}, http.StatusOK, &edited)
	if edited.Title != "Edited" || edited.UpdatedAt == nil || edited.CoverURL != "" || edited.ContentHTML != "<p>Short now</p>" || edited.Body != "Short now" || edited.ReadingMinutes != 1 {
		t.Fatalf("edited: %+v", edited)
	}
	h.call("PATCH", "/api/v1/posts/"+story.ID, bob.AccessToken, map[string]any{"title": "Mine", "contentHtml": "<p>x</p>"}, http.StatusForbidden, nil)
	h.call("PATCH", "/api/v1/posts/"+reply.ID, bob.AccessToken, map[string]any{"title": "Mine", "contentHtml": "<p>x</p>"}, http.StatusBadRequest, nil)
}
