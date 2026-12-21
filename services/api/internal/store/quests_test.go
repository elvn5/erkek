package store_test

import (
	"errors"
	"testing"

	"erkek/api/internal/store"
	"erkek/api/internal/testdb"
)

func TestQuestPath(t *testing.T) {
	pool := testdb.New(t)
	st := store.New(pool)
	// The migration seeds quest 1 (target 10); add a short second one.
	if _, err := pool.Exec(ctx, `INSERT INTO quests (position, title, description, target) VALUES (2, 'Second', 'secret', 2)`); err != nil {
		t.Fatal(err)
	}
	u := newUser(t, st, "quester@example.com")
	other := newUser(t, st, "other@example.com")

	path, err := st.QuestPath(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current == nil || path.Current.Position != 1 || path.Current.Progress != 0 || path.Current.Target != 10 {
		t.Fatalf("fresh path: %+v %+v", path, path.Current)
	}

	for i := 1; i <= 9; i++ {
		if path, err = st.AdvanceQuest(ctx, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	if path.Current.Position != 1 || path.Current.Progress != 9 || path.Current.StartedAt == nil {
		t.Fatalf("after 9 steps: %+v", path.Current)
	}

	// The 10th step finishes quest 1 and opens quest 2 — only now is it visible.
	if path, err = st.AdvanceQuest(ctx, u.ID); err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 1 || path.Completed[0].Position != 1 || path.Current == nil ||
		path.Current.Position != 2 || path.Current.Progress != 0 || path.Current.Description != "secret" {
		t.Fatalf("after quest 1: %+v %+v", path, path.Current)
	}

	for range 2 {
		if path, err = st.AdvanceQuest(ctx, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	if len(path.Completed) != 2 || path.Current != nil {
		t.Fatalf("after all quests: %+v", path)
	}
	var ve store.ValidationError
	if _, err := st.AdvanceQuest(ctx, u.ID); !errors.As(err, &ve) {
		t.Fatalf("advance with no quest left: %v", err)
	}

	// Progress is per user.
	if p, _ := st.QuestPath(ctx, other.ID); p.Current == nil || p.Current.Position != 1 || p.Current.Progress != 0 {
		t.Fatalf("other user: %+v", p.Current)
	}
}
