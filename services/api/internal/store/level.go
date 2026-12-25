package store

import (
	"context"

	"github.com/uptrace/bun"
)

// How many repetitions of each exercise raise the level by one.
const (
	PushUpsPerLevel = 100
	SquatsPerLevel  = 100
)

// MaxRepsInSet is the most one set may hold, as in the tables of the sets.
const MaxRepsInSet = 1000

// Exercise is an exercise of the body training; its value is the table with its sets.
type Exercise string

const (
	PushUps Exercise = "push_up_sets"
	Squats  Exercise = "squat_sets"
)

// Level is the user's level and what it is made of: it starts at 1 and grows by one with
// every finished quest, every PushUpsPerLevel push-ups and every SquatsPerLevel squats.
type Level struct {
	Level           int `bun:"-" json:"level"`
	QuestsCompleted int `bun:"quests_completed" json:"questsCompleted"`
	PushUps         int `bun:"push_ups" json:"pushUps"`
	PushUpsPerLevel int `bun:"-" json:"pushUpsPerLevel"`
	Squats          int `bun:"squats" json:"squats"`
	SquatsPerLevel  int `bun:"-" json:"squatsPerLevel"`
}

func (s *Store) Level(ctx context.Context, userID string) (Level, error) {
	var l Level
	err := s.db.NewRaw(`
		SELECT (SELECT count(*) FROM quest_progress WHERE user_id = ?0 AND completed_at IS NOT NULL) AS quests_completed,
		       (SELECT coalesce(sum(count), 0) FROM push_up_sets WHERE user_id = ?0)                 AS push_ups,
		       (SELECT coalesce(sum(count), 0) FROM squat_sets WHERE user_id = ?0)                   AS squats`,
		userID).Scan(ctx, &l)
	if err != nil {
		return l, mapErr(err)
	}
	l.PushUpsPerLevel, l.SquatsPerLevel = PushUpsPerLevel, SquatsPerLevel
	l.Level = 1 + l.QuestsCompleted + l.PushUps/PushUpsPerLevel + l.Squats/SquatsPerLevel
	return l, nil
}

// AddSet records a set of an exercise. A set that is already there is left as it is.
func (s *Store) AddSet(ctx context.Context, exercise Exercise, userID, setID string, count int) (Level, error) {
	if count < 1 || count > MaxRepsInSet {
		return Level{}, ValidationError{Msg: "a set is 1–1000 repetitions"}
	}
	_, err := s.db.NewRaw(`
		INSERT INTO ? (user_id, id, count) VALUES (?, ?, ?)
		ON CONFLICT DO NOTHING`, bun.Ident(string(exercise)), userID, setID, count).Exec(ctx)
	if err != nil {
		return Level{}, mapErr(err)
	}
	return s.Level(ctx, userID)
}
