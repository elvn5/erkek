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
	l, err = st.AddPushUps(ctx, u.ID, first, 99)
	check("99", l, err, 1, 99)
	l, err = st.AddPushUps(ctx, u.ID, first, 99)
	check("the same set again", l, err, 1, 99)
	l, err = st.AddPushUps(ctx, u.ID, "22222222-2222-4222-8222-222222222222", 1)
	check("100", l, err, 2, 100)

	// Finished quests add to it.
	for range 10 {
		if _, err := st.AdvanceQuest(ctx, u.ID); err != nil {
			t.Fatal(err)
		}
	}
	l, err = st.Level(ctx, u.ID)
	check("quest", l, err, 3, 100)

	// Sets are per user, even with the same id.
	l, err = st.AddPushUps(ctx, other.ID, first, 5)
	check("other user", l, err, 1, 5)

	for _, bad := range []int{-1, 0, 1001} {
		var ve store.ValidationError
		if _, err := st.AddPushUps(ctx, u.ID, "33333333-3333-4333-8333-333333333333", bad); !errors.As(err, &ve) {
			t.Fatalf("count %d: %v", bad, err)
		}
	}
	if _, err := st.AddPushUps(ctx, u.ID, "not-a-uuid", 5); err == nil {
		t.Fatal("a bad id must fail")
	}
}
