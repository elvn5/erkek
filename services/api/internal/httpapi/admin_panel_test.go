package httpapi

import (
	"net/http"
	"strings"
	"testing"

	"erkek/api/internal/auth"
	"erkek/api/internal/store"
)

type adminPage[T any] struct {
	Items []T `json:"items"`
	Total int `json:"total"`
	Page  int `json:"page"`
	Limit int `json:"limit"`
}

// adminToken creates the ADMIN_EMAIL account and signs in to the panel.
func (h *apiHarness) adminToken() authResponse {
	h.t.Helper()
	hash, _ := auth.HashPassword("adminpass123")
	if _, err := h.store.EnsureAdmin(h.t.Context(), "admin@example.com", hash); err != nil {
		h.t.Fatal(err)
	}
	var r authResponse
	h.call("POST", "/api/v1/auth/admin-login", "", map[string]string{"password": "adminpass123"}, http.StatusOK, &r)
	return r
}

func TestAdminPanelRequiresAdmin(t *testing.T) {
	h := newHarness(t)
	u := h.register("u@example.com", "")
	for _, path := range []string{"dashboard", "users", "users/" + u.User.ID, "users/" + u.User.ID + "/progress", "posts"} {
		h.call("GET", "/api/v1/admin/"+path, "", nil, http.StatusUnauthorized, nil)
		h.call("GET", "/api/v1/admin/"+path, u.AccessToken, nil, http.StatusForbidden, nil)
	}
	h.call("DELETE", "/api/v1/admin/users/"+u.User.ID, u.AccessToken, nil, http.StatusForbidden, nil)
}

func TestAdminUsers(t *testing.T) {
	h := newHarness(t)
	admin := h.adminToken()
	tok := admin.AccessToken
	const users = "/api/v1/admin/users"

	// Create: validated like registration, plus admin-only fields.
	for _, bad := range []map[string]any{
		{"email": "x@example.com"},
		{"password": "password123"},
		{"email": "nope", "password": "password123"},
		{"email": "x@example.com", "password": "short"},
		{"email": "x@example.com", "password": "password123", "role": "root"},
		{"email": "x@example.com", "password": "password123", "username": "a b"},
		{"email": "x@example.com", "password": "password123", "website": "javascript://x"},
	} {
		h.call("POST", users, tok, bad, http.StatusBadRequest, nil)
	}
	var u store.AdminUser
	h.call("POST", users, tok, map[string]any{
		"email": "Dan@Example.com", "password": "password123", "username": "dan", "name": "Dan", "emailVerified": true, "website": "dan.dev",
	}, http.StatusCreated, &u)
	if u.ID == "" || u.Email != "dan@example.com" || u.Role != "user" || u.EmailVerifiedAt == nil || u.Website != "https://dan.dev" || u.LastActiveAt != nil {
		t.Fatalf("created: %+v", u)
	}
	h.call("POST", users, tok, map[string]any{"email": "dan@example.com", "password": "password123"}, http.StatusConflict, nil)
	h.call("POST", users, tok, map[string]any{"email": "dan2@example.com", "password": "password123", "username": "DAN"}, http.StatusBadRequest, nil)

	// List, search and pagination.
	h.register("eve@example.com", "eve")
	var page adminPage[store.AdminUser]
	h.call("GET", users+"?limit=2", tok, nil, http.StatusOK, &page)
	if page.Total != 3 || len(page.Items) != 2 || page.Items[0].Username != "eve" {
		t.Fatalf("page 1: %+v", page)
	}
	h.call("GET", users+"?limit=2&page=2", tok, nil, http.StatusOK, &page)
	if page.Page != 2 || len(page.Items) != 1 {
		t.Fatalf("page 2: %+v", page)
	}
	h.call("GET", users+"?q=@dan", tok, nil, http.StatusOK, &page)
	if page.Total != 1 || page.Items[0].ID != u.ID {
		t.Fatalf("search: %+v", page)
	}
	h.call("GET", users+"?q=%25", tok, nil, http.StatusOK, &page)
	if page.Total != 0 || page.Items == nil {
		t.Fatalf("%% must be literal and items never null: %+v", page)
	}

	// Update: absent fields stay; a new password signs the user out.
	var dan authResponse
	h.call("POST", "/api/v1/auth/login", "", map[string]string{"email": "dan@example.com", "password": "password123"}, http.StatusOK, &dan)
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"bio": "hello", "emailVerified": false}, http.StatusOK, &u)
	if u.Bio != "hello" || u.Name != "Dan" || u.EmailVerifiedAt != nil || u.LastActiveAt == nil {
		t.Fatalf("updated: %+v", u)
	}
	h.call("GET", "/api/v1/me", dan.AccessToken, nil, http.StatusOK, nil)
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"email": "eve@example.com"}, http.StatusConflict, nil)
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"email": ""}, http.StatusBadRequest, nil)
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"username": "admin"}, http.StatusBadRequest, nil)
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"password": "changed12345"}, http.StatusOK, nil)
	h.call("GET", "/api/v1/me", dan.AccessToken, nil, http.StatusUnauthorized, nil)
	h.call("POST", "/api/v1/auth/login", "", map[string]string{"email": "dan@example.com", "password": "changed12345"}, http.StatusOK, nil)

	// A new email voids links mailed to the old one.
	reset, hash, _ := auth.RandomToken(32)
	if err := h.store.CreateEmailToken(t.Context(), u.ID, "reset", hash, resetTokenTTL); err != nil {
		t.Fatal(err)
	}
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"email": "daniel@example.com"}, http.StatusOK, nil)
	h.call("POST", "/api/v1/auth/reset-password", "", map[string]string{"token": reset, "password": "stolen12345"}, http.StatusBadRequest, nil)

	// The panel's own account can't lose access, whoever asks.
	h.call("PATCH", users+"/"+u.ID, tok, map[string]any{"role": "admin"}, http.StatusOK, nil)
	h.call("POST", "/api/v1/auth/login", "", map[string]string{"email": "daniel@example.com", "password": "changed12345"}, http.StatusOK, &dan)
	for _, by := range []string{tok, dan.AccessToken} {
		h.call("DELETE", users+"/"+admin.User.ID, by, nil, http.StatusBadRequest, nil)
		h.call("PATCH", users+"/"+admin.User.ID, by, map[string]any{"role": "user"}, http.StatusBadRequest, nil)
		h.call("PATCH", users+"/"+admin.User.ID, by, map[string]any{"email": "other@example.com"}, http.StatusBadRequest, nil)
	}
	// Changing your own password keeps this session.
	h.call("PATCH", users+"/"+admin.User.ID, tok, map[string]any{"name": "Boss", "password": "adminpass456"}, http.StatusOK, nil)
	h.call("GET", "/api/v1/me", tok, nil, http.StatusOK, nil)

	h.call("DELETE", users+"/"+u.ID, tok, nil, http.StatusNoContent, nil)
	h.call("DELETE", users+"/"+u.ID, tok, nil, http.StatusNotFound, nil)
	h.call("GET", users+"/"+u.ID, tok, nil, http.StatusNotFound, nil)
	h.call("GET", users+"/not-a-uuid", tok, nil, http.StatusNotFound, nil)
}

func TestAdminProgress(t *testing.T) {
	h := newHarness(t)
	tok := h.adminToken().AccessToken
	u := h.register("quester@example.com", "quester")
	base := "/api/v1/admin/users/" + u.User.ID + "/progress"

	var quests []store.UserQuest
	h.call("GET", base, tok, nil, http.StatusOK, &quests)
	if len(quests) != 3 || quests[0].Started || quests[0].Target != 1 {
		t.Fatalf("fresh: %+v", quests)
	}
	// The first two are done, so the third one, done by hand, is current.
	h.call("PUT", base+"/"+quests[0].QuestID, tok, map[string]int{"progress": 1}, http.StatusOK, nil)
	h.call("PUT", base+"/"+quests[1].QuestID, tok, map[string]int{"progress": 12}, http.StatusOK, nil)
	one := base + "/" + quests[2].QuestID
	h.call("DELETE", one, tok, nil, http.StatusNotFound, nil)
	for _, bad := range []any{map[string]any{}, map[string]any{"progress": -1}, map[string]any{"progress": 11}, map[string]any{"progress": "x"}} {
		h.call("PUT", one, tok, bad, http.StatusBadRequest, nil)
	}
	h.call("PUT", one, tok, map[string]int{"progress": 0}, http.StatusOK, &quests)
	if !quests[2].Started || quests[2].Progress != 0 || quests[2].StartedAt == nil {
		t.Fatalf("created: %+v", quests)
	}

	// The user's own path sees the change, and reaching the target finishes the quest.
	h.call("PUT", one, tok, map[string]int{"progress": 9}, http.StatusOK, nil)
	var path store.QuestPath
	h.call("GET", "/api/v1/me/quests", u.AccessToken, nil, http.StatusOK, &path)
	if path.Current == nil || path.Current.Progress != 9 {
		t.Fatalf("path: %+v", path)
	}
	h.call("PUT", one, tok, map[string]int{"progress": 10}, http.StatusOK, &quests)
	if quests[2].CompletedAt == nil {
		t.Fatalf("completed: %+v", quests)
	}
	first := *quests[2].CompletedAt
	h.call("PUT", one, tok, map[string]int{"progress": 10}, http.StatusOK, &quests)
	if !quests[2].CompletedAt.Equal(first) {
		t.Fatal("the first completion time must be kept")
	}
	var dash store.Dashboard
	h.call("GET", "/api/v1/admin/dashboard", tok, nil, http.StatusOK, &dash)
	if dash.Totals.QuestsCompleted != 3 || dash.Quests[2].Started != 1 || dash.Quests[2].Completed != 1 {
		t.Fatalf("dashboard quests: %+v", dash)
	}
	h.call("PUT", one, tok, map[string]int{"progress": 3}, http.StatusOK, &quests)
	if quests[2].CompletedAt != nil {
		t.Fatalf("reopened: %+v", quests)
	}
	h.call("DELETE", one, tok, nil, http.StatusNoContent, nil)
	h.call("GET", base, tok, nil, http.StatusOK, &quests)
	if quests[2].Started {
		t.Fatalf("deleted: %+v", quests)
	}

	const nobody = "11111111-1111-1111-1111-111111111111"
	h.call("GET", "/api/v1/admin/users/"+nobody+"/progress", tok, nil, http.StatusNotFound, nil)
	h.call("PUT", "/api/v1/admin/users/"+nobody+"/progress/"+quests[0].QuestID, tok, map[string]int{"progress": 1}, http.StatusNotFound, nil)
	h.call("PUT", base+"/"+nobody, tok, map[string]int{"progress": 1}, http.StatusNotFound, nil)
}

func TestAdminPosts(t *testing.T) {
	h := newHarness(t)
	tok := h.adminToken().AccessToken
	alice := h.register("alice@example.com", "alice")
	bob := h.register("bob@example.com", "bob")
	const posts = "/api/v1/admin/posts"

	for _, bad := range []map[string]any{
		{"body": "no author"},
		{"authorId": "11111111-1111-1111-1111-111111111111", "body": "ghost"},
		{"authorId": alice.User.ID},
		{"authorId": alice.User.ID, "body": strings.Repeat("я", 281)},
		{"authorId": alice.User.ID, "title": "No text"},
		{"authorId": alice.User.ID, "title": "Both", "contentHtml": "<p>x</p>", "body": "y"},
	} {
		h.call("POST", posts, tok, bad, http.StatusBadRequest, nil)
	}

	var short, story store.Post
	h.call("POST", posts, tok, map[string]any{"authorId": alice.User.ID, "body": "hi @bob"}, http.StatusCreated, &short)
	if short.Author.Username != "alice" || short.Title != "" {
		t.Fatalf("short: %+v", short)
	}
	var unread struct{ Count int }
	h.call("GET", "/api/v1/notifications/unread-count", bob.AccessToken, nil, http.StatusOK, &unread)
	if unread.Count != 1 {
		t.Fatalf("mention must notify: %+v", unread)
	}
	h.call("POST", posts, tok, map[string]any{
		"authorId": bob.User.ID, "title": "Story", "contentHtml": `<p onclick="x()">Needle text</p><script>alert(1)</script>`,
	}, http.StatusCreated, &story)
	if story.ContentHTML != "<p>Needle text</p>" {
		t.Fatalf("html must be cleaned: %q", story.ContentHTML)
	}
	var reply store.Post
	h.call("POST", "/api/v1/posts", bob.AccessToken, map[string]any{"body": "answer", "replyToId": short.ID}, http.StatusCreated, &reply)

	// List: kinds, search, pagination.
	for query, want := range map[string][]string{
		"":                   {reply.ID, story.ID, short.ID},
		"?kind=story":        {story.ID},
		"?kind=short":        {short.ID},
		"?kind=reply":        {reply.ID},
		"?q=needle":          {story.ID},
		"?q=@alice":          {short.ID},
		"?q=bob&kind=reply":  {reply.ID},
		"?limit=1&page=2":    {story.ID},
		"?q=nothing-matches": {},
	} {
		var page adminPage[store.Post]
		h.call("GET", posts+query, tok, nil, http.StatusOK, &page)
		var got []string
		for _, p := range page.Items {
			got = append(got, p.ID)
		}
		if strings.Join(got, ",") != strings.Join(want, ",") || page.Items == nil {
			t.Errorf("list %q = %v, want %v", query, got, want)
		}
	}
	h.call("GET", posts+"?kind=nope", tok, nil, http.StatusBadRequest, nil)

	// Edit anyone's post; its kind stays, story HTML is cleaned again.
	h.call("PATCH", posts+"/"+story.ID, tok, map[string]any{"title": "Edited", "contentHtml": `<p>New</p><img src="https://evil.example/x.png">`}, http.StatusOK, &story)
	if story.Title != "Edited" || story.ContentHTML != "<p>New</p>" || story.UpdatedAt == nil || story.Author.Username != "bob" {
		t.Fatalf("edited story: %+v", story)
	}
	h.call("GET", posts+"/"+story.ID, tok, nil, http.StatusOK, &story)
	if story.ContentHTML != "<p>New</p>" {
		t.Fatalf("get story: %+v", story)
	}
	h.call("PATCH", posts+"/"+story.ID, tok, map[string]any{"body": "x"}, http.StatusBadRequest, nil)
	h.call("PATCH", posts+"/"+story.ID, tok, map[string]any{"title": "", "contentHtml": "<p>x</p>"}, http.StatusBadRequest, nil)
	h.call("PATCH", posts+"/"+short.ID, tok, map[string]any{"title": "T", "contentHtml": "<p>x</p>"}, http.StatusBadRequest, nil)
	h.call("PATCH", posts+"/"+short.ID, tok, map[string]any{"body": " "}, http.StatusBadRequest, nil)
	h.call("PATCH", posts+"/"+short.ID, tok, map[string]any{"body": " fixed "}, http.StatusOK, &short)
	if short.Body != "fixed" || short.UpdatedAt == nil {
		t.Fatalf("edited short: %+v", short)
	}

	var dash store.Dashboard
	h.call("GET", "/api/v1/admin/dashboard", tok, nil, http.StatusOK, &dash)
	tot, today := dash.Totals, dash.Daily[len(dash.Daily)-1]
	if tot.Users != 3 || tot.Stories != 1 || tot.ShortPosts != 1 || tot.Replies != 1 || tot.NewPosts7Days != 3 || tot.ActiveUsers7Days != 3 {
		t.Fatalf("totals: %+v", tot)
	}
	if len(dash.Daily) != store.DashboardDays || today.Users != 3 || today.Posts != 3 {
		t.Fatalf("daily: %+v", dash.Daily)
	}

	h.call("DELETE", posts+"/"+short.ID, tok, nil, http.StatusNoContent, nil)
	h.call("DELETE", posts+"/"+short.ID, tok, nil, http.StatusNotFound, nil)
	h.call("GET", posts+"/"+reply.ID, tok, nil, http.StatusOK, nil) // replies outlive the post
}
