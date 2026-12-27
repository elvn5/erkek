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
	u := newUser(t, st, "quester@example.com")
	other := newUser(t, st, "other@example.com")

	path, err := st.QuestPath(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current == nil || path.Current.Position != 1 || path.Current.Progress != 0 || path.Current.Target != 1 ||
		path.Current.Card == nil || *path.Current.Card != "bmi" || path.Current.Section == nil || *path.Current.Section != "nutrition" {
		t.Fatalf("fresh path: %+v %+v", path, path.Current)
	}
	level := func(step string, level, xp int) {
		t.Helper()
		if path.Level != level || path.XP != xp || path.XPPerLevel != 1000 {
			t.Fatalf("%s: level %d with %d of %d", step, path.Level, path.XP, path.XPPerLevel)
		}
	}
	level("fresh", 1, 0)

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
	byHand := func(times int) {
		t.Helper()
		for range times {
			if path, err = st.AdvanceQuest(ctx, u.ID); err != nil {
				t.Fatal(err)
			}
		}
	}

	// Quest 1, the diet, waits for a body mass index above 20; neither training nor hands move it.
	var notByHand store.ValidationError
	train(1)
	if _, err := st.AdvanceQuest(ctx, u.ID); !errors.As(err, &notByHand) {
		t.Fatalf("the diet by hand: %v", err)
	}
	measure := func(bmi, weight float64) {
		t.Helper()
		if _, path, err = st.AddMeasurement(ctx, u.ID, store.Measurement{BMI: bmi, Weight: weight}); err != nil {
			t.Fatal(err)
		}
	}
	if m, err := st.LatestMeasurement(ctx, u.ID); m != nil || err != nil {
		t.Fatalf("nothing measured yet: %+v %v", m, err)
	}
	for _, bad := range []store.Measurement{{BMI: 9.9, Weight: 70}, {BMI: 81, Weight: 70}, {BMI: 22, Weight: 0}, {BMI: 22, Weight: 401}} {
		if _, _, err := st.AddMeasurement(ctx, u.ID, bad); !errors.As(err, &notByHand) {
			t.Fatalf("%+v: %v", bad, err)
		}
	}
	measure(20.04, 63.2)
	if len(path.Completed) != 0 || path.Current.Position != 1 || path.Current.Progress != 0 ||
		path.Current.BMIAbove == nil || *path.Current.BMIAbove != 20 {
		t.Fatalf("at 20: %+v %+v", path, path.Current)
	}
	measure(20.1, 63.66)
	if m, err := st.LatestMeasurement(ctx, u.ID); err != nil || *m != (store.Measurement{BMI: 20.1, Weight: 63.7}) {
		t.Fatalf("latest: %+v %v", m, err)
	}
	if len(path.Completed) != 1 || path.Current.Position != 2 || path.Current.Progress != 0 || !path.Current.Training {
		t.Fatalf("after quest 1: %+v %+v", path, path.Current)
	}
	level("after quest 1", 1, 500)

	// Training counts quest 2, once a day, and nothing else does.
	measure(23, 72)
	if _, err := st.AdvanceQuest(ctx, u.ID); !errors.As(err, &notByHand) {
		t.Fatalf("advance by hand: %v", err)
	}
	for day := 1; day <= 11; day++ {
		train(day)
		train(day)
	}
	train(3)
	if path.Current.Position != 2 || path.Current.Progress != 11 || path.Current.StartedAt == nil {
		t.Fatalf("after 11 days: %+v", path.Current)
	}
	level("training alone", 1, 500)

	// The 12th day finishes quest 2 and opens quest 3, the business — only now is it visible.
	train(12)
	if len(path.Completed) != 2 || path.Completed[1].Position != 2 || path.Current == nil || path.Current.Position != 3 ||
		path.Current.Progress != 0 || path.Current.Card != nil || path.Current.Section == nil || *path.Current.Section != "business" {
		t.Fatalf("after quest 2: %+v %+v", path, path.Current)
	}
	level("after quest 2", 2, 1500)
	byHand(9)
	if path.RelationshipsUnlocked {
		t.Fatal("the relationships are open before the business is finished")
	}

	// Quest 4 belongs to the relationships.
	byHand(1)
	if len(path.Completed) != 3 || !path.RelationshipsUnlocked || path.Current == nil || path.Current.Position != 4 || path.Current.XP != 2000 ||
		path.Current.Section == nil || *path.Current.Section != "relationships" {
		t.Fatalf("after quest 3: %+v %+v", path, path.Current)
	}
	level("after quest 3", 4, 3000)

	byHand(10)
	if len(path.Completed) != 4 || path.Current != nil || !path.RelationshipsUnlocked {
		t.Fatalf("after all quests: %+v", path)
	}
	level("after all quests", 6, 5000)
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
			SELECT $1, id, $2, CASE WHEN target = $2 THEN now() END FROM quests WHERE title = 'Первые шаги'`, id, progress); err != nil {
			t.Fatal(err)
		}
	}

	path, err := st.QuestPath(ctx, finished.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 1 || path.Completed[0].Position != 1 || path.Completed[0].Target != 10 ||
		path.Current == nil || path.Current.Position != 2 || path.Current.Progress != 0 || path.Current.Target != 1 {
		t.Fatalf("finished: %+v %+v", path, path.Current)
	}
	if path, err = st.QuestPath(ctx, started.ID); err != nil {
		t.Fatal(err)
	}
	if len(path.Completed) != 0 || path.Current.Position != 1 || path.Current.Progress != 0 || path.Current.Target != 1 {
		t.Fatalf("started: %+v %+v", path, path.Current)
	}
	// The panel lists it only for those who had started it.
	quests, err := st.UserQuests(ctx, started.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(quests) != 5 || quests[0].Position != 1 || quests[4].Position != 0 || quests[4].Progress != 4 {
		t.Fatalf("panel: %+v", quests)
	}
}
