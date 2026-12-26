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
	// The migration seeds quest 1 (target 30); add a short second one.
	if _, err := pool.Exec(ctx, `INSERT INTO quests (position, title, description, target) VALUES (2, 'Second', 'secret', 2)`); err != nil {
		t.Fatal(err)
	}
	u := newUser(t, st, "quester@example.com")
	other := newUser(t, st, "other@example.com")

	path, err := st.QuestPath(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current == nil || path.Current.Position != 1 || path.Current.Progress != 0 || path.Current.Target != 30 ||
		path.Current.Card == nil || *path.Current.Card != "bmi" {
		t.Fatalf("fresh path: %+v %+v", path, path.Current)
	}

	for i := 1; i <= 29; i++ {
		if path, err = st.AdvanceQuest(ctx, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	if path.Current.Position != 1 || path.Current.Progress != 29 || path.Current.StartedAt == nil {
		t.Fatalf("after 29 steps: %+v", path.Current)
	}

	// The 30th step finishes quest 1 and opens quest 2 — only now is it visible.
	if path, err = st.AdvanceQuest(ctx, u.ID); err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 1 || path.Completed[0].Position != 1 || path.Current == nil ||
		path.Current.Position != 2 || path.Current.Progress != 0 || path.Current.Description != "secret" || path.Current.Card != nil {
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

// Whoever finished a quest that has left the path keeps it, and still gets the quest that replaced it.
func TestRetiredQuest(t *testing.T) {
	pool := testdb.New(t)
	st := store.New(pool)
	finished := newUser(t, st, "finished@example.com")
	started := newUser(t, st, "started@example.com")
	for id, progress := range map[string]int{finished.ID: 10, started.ID: 4} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO quest_progress (user_id, quest_id, progress, completed_at)
			SELECT $1, id, $2, CASE WHEN target = $2 THEN now() END FROM quests WHERE position IS NULL`, id, progress); err != nil {
			t.Fatal(err)
		}
	}

	path, err := st.QuestPath(ctx, finished.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 1 || path.Completed[0].Position != 1 || path.Completed[0].Target != 10 ||
		path.Current == nil || path.Current.Position != 2 || path.Current.Progress != 0 || path.Current.Target != 30 {
		t.Fatalf("finished: %+v %+v", path, path.Current)
	}
	if path, err = st.AdvanceQuest(ctx, started.ID); err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current.Position != 1 || path.Current.Progress != 1 || path.Current.Target != 30 {
		t.Fatalf("started: %+v %+v", path, path.Current)
	}
	// The panel lists it only for those who had started it.
	quests, err := st.UserQuests(ctx, started.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(quests) != 2 || quests[0].Position != 1 || quests[1].Position != 0 || quests[1].Progress != 4 {
		t.Fatalf("panel: %+v", quests)
	}
}
