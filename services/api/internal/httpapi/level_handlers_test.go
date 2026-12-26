package httpapi

import (
	"testing"
	"time"
)

func TestTrainingDay(t *testing.T) {
	now := time.Date(2026, 12, 26, 20, 0, 0, 0, time.UTC)
	for sent, want := range map[string]string{
		"2026-12-26": "2026-12-26",
		"2026-12-27": "2026-12-27", // already tomorrow in Bishkek
		"2026-12-25": "2026-12-26", // over everywhere
		"2030-01-01": "2026-12-26",
		"":           "2026-12-26",
	} {
		if got := trainingDay(sent, now); got != want {
			t.Errorf("trainingDay(%q) = %s, want %s", sent, got, want)
		}
	}
}
