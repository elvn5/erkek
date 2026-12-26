package store

import (
	"context"
	"math"

	"github.com/uptrace/bun"
)

// Measurement is the user's body mass index and weight in kilograms, both to one decimal.
type Measurement struct {
	BMI    float64 `bun:"bmi" json:"bmi"`
	Weight float64 `bun:"weight" json:"weight"`
}

// LatestMeasurement returns nil when the user has not measured anything yet.
func (s *Store) LatestMeasurement(ctx context.Context, userID string) (*Measurement, error) {
	var rows []Measurement
	err := s.db.NewRaw(`
		SELECT bmi::float8 AS bmi, weight::float8 AS weight FROM measurements
		WHERE user_id = ? ORDER BY id DESC LIMIT 1`, userID).Scan(ctx, &rows)
	if err != nil || len(rows) == 0 {
		return nil, mapErr(err)
	}
	return &rows[0], nil
}

// AddMeasurement records a measurement and finishes the current quest if it only waits for such a body mass index.
func (s *Store) AddMeasurement(ctx context.Context, userID string, m Measurement) (Measurement, QuestPath, error) {
	m.BMI, m.Weight = math.Round(m.BMI*10)/10, math.Round(m.Weight*10)/10
	// Written so that NaN fails too.
	if !(m.BMI >= 10 && m.BMI <= 80) {
		return m, QuestPath{}, ValidationError{Msg: "the body mass index is 10–80"}
	}
	if !(m.Weight >= 20 && m.Weight <= 400) {
		return m, QuestPath{}, ValidationError{Msg: "the weight is 20–400 kg"}
	}
	err := s.db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error {
		if _, err := tx.NewRaw(`INSERT INTO measurements (user_id, bmi, weight) VALUES (?, ?, ?)`,
			userID, m.BMI, m.Weight).Exec(ctx); err != nil {
			return err
		}
		_, err := tx.NewRaw(`
			INSERT INTO quest_progress (user_id, quest_id, progress, completed_at)
			SELECT ?0, c.id, c.target, now() FROM (`+currentQuestSQL+`) c WHERE c.bmi_above < ?1
			ON CONFLICT (user_id, quest_id) DO UPDATE
			SET progress = excluded.progress, completed_at = excluded.completed_at`, userID, m.BMI).Exec(ctx)
		return err
	})
	if err != nil {
		return m, QuestPath{}, mapErr(err)
	}
	path, err := s.QuestPath(ctx, userID)
	return m, path, err
}
