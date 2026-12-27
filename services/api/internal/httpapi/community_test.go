package httpapi

import (
	"net/http"
	"strings"
	"testing"

	"erkek/api/internal/store"
)

const (
	msg1 = "11111111-1111-4111-8111-111111111111"
	msg2 = "22222222-2222-4222-8222-222222222222"
	msg3 = "33333333-3333-4333-8333-333333333333"
)

// finishQuests makes the user finish quests as the admin panel does, until they have done n.
func (h *apiHarness) finishQuests(userID string, n int) {
	h.t.Helper()
	quests, err := h.store.UserQuests(h.t.Context(), userID)
	if err != nil {
		h.t.Fatal(err)
	}
	for _, q := range quests[:n] {
		if err := h.store.SetQuestProgress(h.t.Context(), userID, q.QuestID, q.Target); err != nil {
			h.t.Fatal(err)
		}
	}
}

func TestCommunityOpensAfterThreeQuests(t *testing.T) {
	h := newHarness(t)
	alice := h.register("alice@example.com", "alice")
	bob := h.register("bob@example.com", "bob")
	h.finishQuests(alice.User.ID, 2)
	h.finishQuests(bob.User.ID, 3)

	var c store.Community
	h.call("GET", "/api/v1/me/community", alice.AccessToken, nil, http.StatusOK, &c)
	if c.Unlocked || c.QuestsCompleted != 2 || c.QuestsRequired != 3 {
		t.Fatalf("after two quests: %+v", c)
	}
	for _, r := range [][2]string{
		{"GET", "people"}, {"GET", "friends"}, {"PUT", "friends/bob"}, {"DELETE", "friends/bob"}, {"GET", "blocks"},
		{"PUT", "blocks/bob"}, {"DELETE", "blocks/bob"}, {"GET", "chats/bob/messages"},
		{"PUT", "chats/bob/messages/" + msg1}, {"POST", "chats/bob/read"},
	} {
		h.call(r[0], "/api/v1/community/"+r[1], alice.AccessToken, map[string]string{"body": "hi"}, http.StatusForbidden, nil)
		h.call(r[0], "/api/v1/community/"+r[1], "", nil, http.StatusUnauthorized, nil)
	}

	// Nor can a member see or befriend someone who has not finished three.
	var people store.PersonPage
	h.call("GET", "/api/v1/community/people", bob.AccessToken, nil, http.StatusOK, &people)
	if len(people.Items) != 0 {
		t.Fatalf("bob sees %+v", people.Items)
	}
	h.call("PUT", "/api/v1/community/friends/alice", bob.AccessToken, nil, http.StatusNotFound, nil)

	h.finishQuests(alice.User.ID, 3)
	h.call("GET", "/api/v1/me/community", alice.AccessToken, nil, http.StatusOK, &c)
	if !c.Unlocked {
		t.Fatalf("after three quests: %+v", c)
	}
	h.call("GET", "/api/v1/community/people?q=@AL", bob.AccessToken, nil, http.StatusOK, &people)
	if len(people.Items) != 1 || people.Items[0].Username != "alice" || people.Items[0].Friendship != "none" {
		t.Fatalf("bob sees %+v", people.Items)
	}
}

func TestCommunityFriendsAndChat(t *testing.T) {
	h := newHarness(t)
	alice := h.register("alice@example.com", "alice")
	bob := h.register("bob@example.com", "bob")
	carol := h.register("carol@example.com", "carol")
	for _, u := range []authResponse{alice, bob, carol} {
		h.finishQuests(u.User.ID, 3)
	}
	const api = "/api/v1/community/"
	text := func(s string) map[string]string { return map[string]string{"body": s} }

	// A request is not a friendship yet; asking twice does not accept it.
	var p store.Person
	h.call("PUT", api+"friends/bob", alice.AccessToken, nil, http.StatusOK, &p)
	h.call("PUT", api+"friends/bob", alice.AccessToken, nil, http.StatusOK, &p)
	if p.Friendship != "outgoing" {
		t.Fatalf("after asking: %+v", p)
	}
	h.call("PUT", api+"friends/alice", alice.AccessToken, nil, http.StatusNotFound, nil)
	h.call("PUT", api+"chats/bob/messages/"+msg1, alice.AccessToken, text("hi"), http.StatusForbidden, nil)
	var c store.Community
	h.call("GET", "/api/v1/me/community", bob.AccessToken, nil, http.StatusOK, &c)
	if c.Requests != 1 {
		t.Fatalf("bob: %+v", c)
	}
	var f store.Friends
	h.call("GET", api+"friends", bob.AccessToken, nil, http.StatusOK, &f)
	if len(f.Incoming) != 1 || f.Incoming[0].Username != "alice" || len(f.Friends)+len(f.Outgoing) != 0 {
		t.Fatalf("bob: %+v", f)
	}

	h.call("PUT", api+"friends/alice", bob.AccessToken, nil, http.StatusOK, &p)
	if p.Friendship != "friends" {
		t.Fatalf("after accepting: %+v", p)
	}

	// Messages: validation, the same id once, order, unread and read.
	h.call("PUT", api+"chats/bob/messages/"+msg1, alice.AccessToken, text("  "), http.StatusBadRequest, nil)
	h.call("PUT", api+"chats/bob/messages/"+msg1, alice.AccessToken, text(strings.Repeat("я", 2001)), http.StatusBadRequest, nil)
	h.call("PUT", api+"chats/bob/messages/nonsense", alice.AccessToken, text("hi"), http.StatusNotFound, nil)
	var m store.Message
	h.call("PUT", api+"chats/bob/messages/"+msg1, alice.AccessToken, text(" hi "), http.StatusOK, &m)
	h.call("PUT", api+"chats/bob/messages/"+msg1, alice.AccessToken, text("again"), http.StatusOK, &m)
	if m.Body != "hi" || !m.Mine || m.Read {
		t.Fatalf("sent: %+v", m)
	}
	h.call("PUT", api+"chats/alice/messages/"+msg1, bob.AccessToken, text("stolen id"), http.StatusConflict, nil)
	h.call("PUT", api+"chats/bob/messages/"+msg2, alice.AccessToken, text("second"), http.StatusOK, nil)
	h.call("GET", api+"friends", bob.AccessToken, nil, http.StatusOK, &f)
	if len(f.Friends) != 1 || f.Friends[0].Unread != 2 || f.Friends[0].LastMessage == nil || f.Friends[0].LastMessage.Body != "second" || f.Friends[0].LastMessage.Mine {
		t.Fatalf("bob: %+v", f)
	}
	var page store.MessagePage
	h.call("GET", api+"chats/alice/messages?limit=1", bob.AccessToken, nil, http.StatusOK, &page)
	if len(page.Items) != 1 || page.Items[0].ID != msg2 || page.NextCursor == nil {
		t.Fatalf("page 1: %+v", page)
	}
	next := *page.NextCursor
	page = store.MessagePage{}
	h.call("GET", api+"chats/alice/messages?limit=1&cursor="+next, bob.AccessToken, nil, http.StatusOK, &page)
	if len(page.Items) != 1 || page.Items[0].ID != msg1 || page.NextCursor != nil {
		t.Fatalf("page 2: %+v", page)
	}
	h.call("POST", api+"chats/alice/read", bob.AccessToken, nil, http.StatusNoContent, nil)
	h.call("GET", "/api/v1/me/community", bob.AccessToken, nil, http.StatusOK, &c)
	if c.Unread != 0 || c.Requests != 0 {
		t.Fatalf("bob after reading: %+v", c)
	}
	h.call("GET", api+"chats/bob/messages", alice.AccessToken, nil, http.StatusOK, &page)
	if !page.Items[0].Read {
		t.Fatalf("alice does not see it was read: %+v", page)
	}

	// Nobody else reads the chat.
	h.call("GET", api+"chats/alice/messages", carol.AccessToken, nil, http.StatusForbidden, nil)

	// A block ends the friendship and hides both ways, until it is lifted.
	h.call("PUT", api+"blocks/bob", bob.AccessToken, nil, http.StatusBadRequest, nil)
	h.call("PUT", api+"blocks/alice", bob.AccessToken, nil, http.StatusNoContent, nil)
	h.call("PUT", api+"chats/bob/messages/"+msg3, alice.AccessToken, text("hey"), http.StatusForbidden, nil)
	h.call("PUT", api+"friends/bob", alice.AccessToken, nil, http.StatusNotFound, nil)
	var people store.PersonPage
	h.call("GET", api+"people", bob.AccessToken, nil, http.StatusOK, &people)
	if len(people.Items) != 1 || people.Items[0].Username != "carol" {
		t.Fatalf("bob sees %+v", people.Items)
	}
	var blocked []store.UserRef
	h.call("GET", api+"blocks", bob.AccessToken, nil, http.StatusOK, &blocked)
	if len(blocked) != 1 || blocked[0].Username != "alice" {
		t.Fatalf("blocked: %+v", blocked)
	}
	h.call("DELETE", api+"blocks/alice", bob.AccessToken, nil, http.StatusNoContent, nil)
	h.call("PUT", api+"friends/bob", alice.AccessToken, nil, http.StatusOK, &p)

	// Declined.
	h.call("DELETE", api+"friends/alice", bob.AccessToken, nil, http.StatusNoContent, nil)
	h.call("GET", api+"friends", alice.AccessToken, nil, http.StatusOK, &f)
	if len(f.Friends)+len(f.Incoming)+len(f.Outgoing) != 0 {
		t.Fatalf("alice after the decline: %+v", f)
	}
}

func TestCommunityLimitsWrites(t *testing.T) {
	h := newHarness(t)
	alice := h.register("alice@example.com", "alice")
	h.finishQuests(alice.User.ID, 3)
	for range 60 {
		h.call("PUT", "/api/v1/community/friends/nobody", alice.AccessToken, nil, http.StatusNotFound, nil)
	}
	h.call("PUT", "/api/v1/community/friends/nobody", alice.AccessToken, nil, http.StatusTooManyRequests, nil)
}
