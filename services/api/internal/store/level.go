package store

import "context"

// PushUpsPerLevel is how many push-ups raise the level by one.
const PushUpsPerLevel = 100

// MaxPushUpsInSet is the most one set may hold, as in the push_up_sets table.
const MaxPushUpsInSet = 1000

// Level is the user's level and what it is made of: it starts at 1 and grows by one with
// every finished quest and every PushUpsPerLevel push-ups.
type Level struct {
	Level           int `bun:"-" json:"level"`
	QuestsCompleted int `bun:"quests_completed" json:"questsCompleted"`
	PushUps         int `bun:"push_ups" json:"pushUps"`
	PushUpsPerLevel int `bun:"-" json:"pushUpsPerLevel"`
}

func (s *Store) Level(ctx context.Context, userID string) (Level, error) {
	var l Level
	err := s.db.NewRaw(`
		SELECT (SELECT count(*) FROM quest_progress WHERE user_id = ?0 AND completed_at IS NOT NULL) AS quests_completed,
		       (SELECT coalesce(sum(count), 0) FROM push_up_sets WHERE user_id = ?0)                 AS push_ups`,
		userID).Scan(ctx, &l)
	if err != nil {
		return l, mapErr(err)
	}
	l.PushUpsPerLevel = PushUpsPerLevel
	l.Level = 1 + l.QuestsCompleted + l.PushUps/PushUpsPerLevel
	return l, nil
}

// AddPushUps records a set of push-ups. A set that is already there is left as it is.
func (s *Store) AddPushUps(ctx context.Context, userID, setID string, count int) (Level, error) {
	if count < 1 || count > MaxPushUpsInSet {
		return Level{}, ValidationError{Msg: "a set is 1–1000 push-ups"}
	}
	_, err := s.db.NewRaw(`
		INSERT INTO push_up_sets (user_id, id, count) VALUES (?, ?, ?)
		ON CONFLICT DO NOTHING`, userID, setID, count).Exec(ctx)
	if err != nil {
		return Level{}, mapErr(err)
	}
	return s.Level(ctx, userID)
}
