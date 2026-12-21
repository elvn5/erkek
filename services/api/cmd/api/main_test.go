package main

import (
	"io"
	"log/slog"
	"testing"

	"erkek/api/internal/auth"
	"erkek/api/internal/store"
	"erkek/api/internal/testdb"
)

func TestMain(m *testing.M) { testdb.Main(m) }

func TestSyncAdminPassword(t *testing.T) {
	ctx := t.Context()
	st := store.New(testdb.New(t))
	log := slog.New(slog.NewTextHandler(io.Discard, nil))

	oldHash, _ := auth.HashPassword("old-password")
	if _, err := st.EnsureAdmin(ctx, "admin@example.com", oldHash); err != nil {
		t.Fatal(err)
	}

	newHash, _ := auth.HashPassword("new-password")
	if err := syncAdminPassword(ctx, log, st, "admin@example.com", "new-password", newHash); err != nil {
		t.Fatal(err)
	}
	u, err := st.UserByEmail(ctx, "admin@example.com")
	if err != nil {
		t.Fatal(err)
	}
	if !auth.CheckPassword(u.PasswordHash, "new-password") {
		t.Fatal("admin password was not updated from ADMIN_PASSWORD")
	}

	// Same password again: nothing to change. Unknown email: not an error.
	if err := syncAdminPassword(ctx, log, st, "admin@example.com", "new-password", newHash); err != nil {
		t.Fatal(err)
	}
	if err := syncAdminPassword(ctx, log, st, "nobody@example.com", "x", newHash); err != nil {
		t.Fatal(err)
	}
}
