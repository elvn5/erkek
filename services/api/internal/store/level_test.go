package store_test

import (
	"errors"
	"testing"

	"erkek/api/internal/store"
	"erkek/api/internal/testdb"
)

func TestLevel(t *testing.T) {
	st := store.New(testdb.New(t))
	u := newUser(t, st, "athlete@example.com")
	other := newUser(t, st, "other@example.com")

	check := func(step string, l store.Level, err error, level, pushUps int) {
		t.Helper()
		if err != nil || l.Level != level || l.PushUps != pushUps || l.PushUpsPerLevel != store.PushUpsPerLevel {
			t.Fatalf("%s: %+v %v", step, l, err)
		}
	}
	l, err := st.Level(ctx, u.ID)
	check("fresh", l, err, 1, 0)

	const first = "11111111-1111-4111-8111-111111111111"
	l, err = st.AddSet(ctx, store.PushUps, u.ID, first, 99, "2026-01-01")
	check("99", l, err, 1, 99)
	l, err = st.AddSet(ctx, store.PushUps, u.ID, first, 99, "2026-01-01")
	check("the same set again", l, err, 1, 99)
	l, err = st.AddSet(ctx, store.PushUps, u.ID, "22222222-2222-4222-8222-222222222222", 1, "2026-01-01")
	check("100", l, err, 2, 100)

	// Finished quests add to it.
	quests, err := st.UserQuests(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err := st.SetQuestProgress(ctx, u.ID, quests[0].QuestID, quests[0].Target); err != nil {
		t.Fatal(err)
	}
	l, err = st.Level(ctx, u.ID)
	check("quest", l, err, 3, 100)

	// Squats are counted apart from the push-ups: the same id is another set, and 99 do not add to the 100.
	l, err = st.AddSet(ctx, store.Squats, u.ID, first, 99, "2026-01-01")
	check("99 squats", l, err, 3, 100)
	l, err = st.AddSet(ctx, store.Squats, u.ID, "22222222-2222-4222-8222-222222222222", 101, "2026-01-01")
	check("200 squats", l, err, 5, 100)
	if l.Squats != 200 || l.SquatsPerLevel != store.SquatsPerLevel {
		t.Fatalf("squats: %+v", l)
	}

	// Five minutes of the plank are a level too, and one plank may be longer than 1000 seconds.
	l, err = st.AddSet(ctx, store.Plank, u.ID, first, 299, "2026-01-01")
	check("299 seconds", l, err, 5, 100)
	l, err = st.AddSet(ctx, store.Plank, u.ID, "22222222-2222-4222-8222-222222222222", 1201, "2026-01-01")
	check("1500 seconds", l, err, 10, 100)
	if l.PlankSeconds != 1500 || l.PlankSecondsPerLevel != store.PlankSecondsPerLevel {
		t.Fatalf("plank: %+v", l)
	}
	var tooLong store.ValidationError
	if _, err := st.AddSet(ctx, store.Plank, u.ID, "33333333-3333-4333-8333-333333333333", 3601, "2026-01-01"); !errors.As(err, &tooLong) {
		t.Fatalf("a plank of 3601 seconds: %v", err)
	}

	l, err = st.AddSet(ctx, store.PikePushUps, u.ID, first, 50, "2026-01-01")
	check("50 pike push-ups", l, err, 11, 100)
	l, err = st.AddSet(ctx, store.SidePlankRaises, u.ID, first, 199, "2026-01-01")
	check("199 side plank raises", l, err, 12, 100)
	if l.PikePushUpsPerLevel != store.PikePushUpsPerLevel || l.SidePlankRaisesPerLevel != store.SidePlankRaisesPerLevel {
		t.Fatalf("deltoids: %+v", l)
	}
	l, err = st.AddSet(ctx, store.NeckCurls, u.ID, first, 100, "2026-01-01")
	check("100 neck curls", l, err, 13, 100)
	l, err = st.AddSet(ctx, store.NeckExtensions, u.ID, first, 299, "2026-01-01")
	check("299 neck extensions", l, err, 15, 100)
	l, err = st.AddSet(ctx, store.HandstandPushUps, u.ID, first, 49, "2026-01-01")
	check("49 handstand push-ups", l, err, 16, 100)
	if l.HandstandPushUps != 49 || l.HandstandPushUpsPerLevel != store.HandstandPushUpsPerLevel {
		t.Fatalf("handstand push-ups: %+v", l)
	}
	if l.NeckCurlsPerLevel != store.NeckCurlsPerLevel || l.NeckExtensionsPerLevel != store.NeckExtensionsPerLevel {
		t.Fatalf("neck: %+v", l)
	}

	// Sets are per user, even with the same id.
	l, err = st.AddSet(ctx, store.PushUps, other.ID, first, 5, "2026-01-01")
	check("other user", l, err, 1, 5)

	for _, bad := range []int{-1, 0, 1001} {
		var ve store.ValidationError
		if _, err := st.AddSet(ctx, store.PushUps, u.ID, "33333333-3333-4333-8333-333333333333", bad, "2026-01-01"); !errors.As(err, &ve) {
			t.Fatalf("count %d: %v", bad, err)
		}
	}
	if _, err := st.AddSet(ctx, store.PushUps, u.ID, "not-a-uuid", 5, "2026-01-01"); err == nil {
		t.Fatal("a bad id must fail")
	}
}
