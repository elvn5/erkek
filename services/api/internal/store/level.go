package store

import (
	"context"

	"github.com/uptrace/bun"
)

// How much of each exercise raises the level by one: repetitions, and seconds of the plank.
const (
	PushUpsPerLevel          = 100
	SquatsPerLevel           = 100
	PlankSecondsPerLevel     = 300
	PikePushUpsPerLevel      = 50
	HandstandPushUpsPerLevel = 25
	SidePlankRaisesPerLevel  = 100
	NeckCurlsPerLevel        = 100
	NeckExtensionsPerLevel   = 100
)

// Exercise is an exercise of the body training; its value is the table with its sets.
type Exercise string

const (
	PushUps          Exercise = "push_up_sets"
	Squats           Exercise = "squat_sets"
	Plank            Exercise = "plank_sets"
	PikePushUps      Exercise = "pike_push_up_sets"
	HandstandPushUps Exercise = "handstand_push_up_sets"
	SidePlankRaises  Exercise = "side_plank_raise_sets"
	NeckCurls        Exercise = "neck_curl_sets"
	NeckExtensions   Exercise = "neck_extension_sets"
)

// check allows a set of up to 1000 repetitions or an hour of the plank, as the tables do.
func (e Exercise) check(count int) error {
	switch {
	case e == Plank && (count < 1 || count > 3600):
		return ValidationError{Msg: "a plank is 1–3600 seconds"}
	case e != Plank && (count < 1 || count > 1000):
		return ValidationError{Msg: "a set is 1–1000 repetitions"}
	}
	return nil
}

// Level is the level of the user's body and what it is made of: it starts at 1 and grows by one with
// every finished quest and every …PerLevel of each exercise. The user's own level is in QuestPath.
type Level struct {
	Level                    int `bun:"-" json:"level"`
	QuestsCompleted          int `bun:"quests_completed" json:"questsCompleted"`
	PushUps                  int `bun:"push_ups" json:"pushUps"`
	PushUpsPerLevel          int `bun:"-" json:"pushUpsPerLevel"`
	Squats                   int `bun:"squats" json:"squats"`
	SquatsPerLevel           int `bun:"-" json:"squatsPerLevel"`
	PlankSeconds             int `bun:"plank_seconds" json:"plankSeconds"`
	PlankSecondsPerLevel     int `bun:"-" json:"plankSecondsPerLevel"`
	PikePushUps              int `bun:"pike_push_ups" json:"pikePushUps"`
	PikePushUpsPerLevel      int `bun:"-" json:"pikePushUpsPerLevel"`
	HandstandPushUps         int `bun:"handstand_push_ups" json:"handstandPushUps"`
	HandstandPushUpsPerLevel int `bun:"-" json:"handstandPushUpsPerLevel"`
	SidePlankRaises          int `bun:"side_plank_raises" json:"sidePlankRaises"`
	SidePlankRaisesPerLevel  int `bun:"-" json:"sidePlankRaisesPerLevel"`
	NeckCurls                int `bun:"neck_curls" json:"neckCurls"`
	NeckCurlsPerLevel        int `bun:"-" json:"neckCurlsPerLevel"`
	NeckExtensions           int `bun:"neck_extensions" json:"neckExtensions"`
	NeckExtensionsPerLevel   int `bun:"-" json:"neckExtensionsPerLevel"`
}

func (s *Store) Level(ctx context.Context, userID string) (Level, error) {
	var l Level
	err := s.db.NewRaw(`
		SELECT (SELECT count(*) FROM quest_progress WHERE user_id = ?0 AND completed_at IS NOT NULL) AS quests_completed,
		       (SELECT coalesce(sum(count), 0) FROM push_up_sets WHERE user_id = ?0)                 AS push_ups,
		       (SELECT coalesce(sum(count), 0) FROM squat_sets WHERE user_id = ?0)                   AS squats,
		       (SELECT coalesce(sum(count), 0) FROM plank_sets WHERE user_id = ?0)                   AS plank_seconds,
		       (SELECT coalesce(sum(count), 0) FROM pike_push_up_sets WHERE user_id = ?0)            AS pike_push_ups,
		       (SELECT coalesce(sum(count), 0) FROM handstand_push_up_sets WHERE user_id = ?0)       AS handstand_push_ups,
		       (SELECT coalesce(sum(count), 0) FROM side_plank_raise_sets WHERE user_id = ?0)        AS side_plank_raises,
		       (SELECT coalesce(sum(count), 0) FROM neck_curl_sets WHERE user_id = ?0)               AS neck_curls,
		       (SELECT coalesce(sum(count), 0) FROM neck_extension_sets WHERE user_id = ?0)          AS neck_extensions`,
		userID).Scan(ctx, &l)
	if err != nil {
		return l, mapErr(err)
	}
	l.PushUpsPerLevel, l.SquatsPerLevel, l.PlankSecondsPerLevel = PushUpsPerLevel, SquatsPerLevel, PlankSecondsPerLevel
	l.PikePushUpsPerLevel, l.SidePlankRaisesPerLevel = PikePushUpsPerLevel, SidePlankRaisesPerLevel
	l.HandstandPushUpsPerLevel = HandstandPushUpsPerLevel
	l.NeckCurlsPerLevel, l.NeckExtensionsPerLevel = NeckCurlsPerLevel, NeckExtensionsPerLevel
	l.Level = 1 + l.QuestsCompleted + l.PushUps/PushUpsPerLevel + l.Squats/SquatsPerLevel + l.PlankSeconds/PlankSecondsPerLevel +
		l.PikePushUps/PikePushUpsPerLevel + l.HandstandPushUps/HandstandPushUpsPerLevel + l.SidePlankRaises/SidePlankRaisesPerLevel +
		l.NeckCurls/NeckCurlsPerLevel + l.NeckExtensions/NeckExtensionsPerLevel
	return l, nil
}

// AddSet records a set of an exercise: its repetitions, or the seconds of a plank. A set that is already there is left as it is.
// The day, "2006-01-02" where the user is, counts towards the current quest if training counts it.
func (s *Store) AddSet(ctx context.Context, exercise Exercise, userID, setID string, count int, day string) (Level, error) {
	if err := exercise.check(count); err != nil {
		return Level{}, err
	}
	err := s.db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error {
		res, err := tx.NewRaw(`
			INSERT INTO ? (user_id, id, count) VALUES (?, ?, ?)
			ON CONFLICT DO NOTHING`, bun.Ident(string(exercise)), userID, setID, count).Exec(ctx)
		if err != nil {
			return mapErr(err)
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return nil
		}
		_, err = advanceQuest(ctx, tx, userID, &day)
		return err
	})
	if err != nil {
		return Level{}, err
	}
	return s.Level(ctx, userID)
}
