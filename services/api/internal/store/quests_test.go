package store_test

import (
	"errors"
	"fmt"
	"testing"

	"erkek/api/internal/store"
	"erkek/api/internal/testdb"
)

func TestQuestPath(t *testing.T) {
	pool := testdb.New(t)
	st := store.New(pool)
	// The migration seeds quest 1 (target 12); add a short second one.
	if _, err := pool.Exec(ctx, `INSERT INTO quests (position, title, description, target) VALUES (2, 'Second', 'secret', 2)`); err != nil {
		t.Fatal(err)
	}
	u := newUser(t, st, "quester@example.com")
	other := newUser(t, st, "other@example.com")

	path, err := st.QuestPath(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current == nil || path.Current.Position != 1 || path.Current.Progress != 0 || path.Current.Target != 12 ||
		path.Current.Card == nil || *path.Current.Card != "bmi" {
		t.Fatalf("fresh path: %+v %+v", path, path.Current)
	}

	// Training counts quest 1, once a day, and nothing else does.
	var byHand store.ValidationError
	if _, err := st.AdvanceQuest(ctx, u.ID); !errors.As(err, &byHand) {
		t.Fatalf("advance by hand: %v", err)
	}
	sets := 0
	train := func(day int) {
		t.Helper()
		sets++
		id := fmt.Sprintf("11111111-1111-4111-8111-%012d", sets)
		if _, err := st.AddSet(ctx, store.Squats, u.ID, id, 5, fmt.Sprintf("2026-01-%02d", day)); err != nil {
			t.Fatal(err)
		}
		if path, err = st.QuestPath(ctx, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	for day := 1; day <= 11; day++ {
		train(day)
		train(day)
	}
	train(3)
	if path.Current.Position != 1 || path.Current.Progress != 11 || path.Current.StartedAt == nil {
		t.Fatalf("after 11 days: %+v", path.Current)
	}

	// The 12th day finishes quest 1 and opens quest 2 — only now is it visible.
	train(12)
	if len(path.Completed) != 1 || path.Completed[0].Position != 1 || path.Current == nil ||
		path.Current.Position != 2 || path.Current.Progress != 0 || path.Current.Description != "secret" || path.Current.Card != nil {
		t.Fatalf("after quest 1: %+v %+v", path, path.Current)
	}
	// It is done by hand, so training leaves it alone.
	train(13)
	if path.Current.Progress != 0 {
		t.Fatalf("training moved quest 2: %+v", path.Current)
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
		path.Current == nil || path.Current.Position != 2 || path.Current.Progress != 0 || path.Current.Target != 12 {
		t.Fatalf("finished: %+v %+v", path, path.Current)
	}
	if _, err = st.AddSet(ctx, store.Plank, started.ID, "11111111-1111-4111-8111-111111111111", 30, "2026-01-01"); err != nil {
		t.Fatal(err)
	}
	if path, err = st.QuestPath(ctx, started.ID); err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current.Position != 1 || path.Current.Progress != 1 || path.Current.Target != 12 {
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
