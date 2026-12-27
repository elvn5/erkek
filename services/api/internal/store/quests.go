package store

import (
	"context"
	"time"

	"github.com/uptrace/bun"
)

// XPPerLevel is how much experience raises the user's level by one.
const XPPerLevel = 1000

// CompletedQuest is a quest the user has already finished; Position counts them in the order they were finished. Its description is left out:
// the path only needs a title for the milestone.
type CompletedQuest struct {
	Position    int       `bun:"position" json:"position"`
	Title       string    `bun:"title" json:"title"`
	Target      int       `bun:"target" json:"target"`
	XP          int       `bun:"xp" json:"xp"`
	CompletedAt time.Time `bun:"completed_at" json:"completedAt"`
}

// CurrentQuest is the one quest the user is working on now.
type CurrentQuest struct {
	ID          string `bun:"id" json:"-"`
	Position    int    `bun:"position" json:"position"`
	Title       string `bun:"title" json:"title"`
	Description string `bun:"description" json:"description"`
	Target      int    `bun:"target" json:"target"`
	Progress    int    `bun:"progress" json:"progress"`
	// The experience it gives when it is finished.
	XP        int        `bun:"xp" json:"xp"`
	StartedAt *time.Time `bun:"started_at" json:"startedAt"`
	// The card attached to the quest, such as "bmi"; nil when there is none.
	Card *string `bun:"card" json:"card"`
	// The section to read for the quest, such as "nutrition"; nil when there is none.
	Section *string `bun:"section" json:"section"`
	// Counted by the sets of the body training, a day at a time, and not by hand.
	Training bool `bun:"training" json:"training"`
	// Done as soon as the measured body mass index is above this, and not by hand; nil for the other quests.
	BMIAbove *float64 `bun:"bmi_above" json:"bmiAbove"`
}

// QuestPath is what a user may see of the path: what they finished and the current quest.
// Quests after the current one are never returned, not even how many there are.
type QuestPath struct {
	Completed []CompletedQuest `json:"completed"`
	// Nil when every quest available so far is done.
	Current *CurrentQuest `json:"current"`
	// The user's level: it starts at 1 and grows with every XPPerLevel of experience. Only finished quests give experience,
	// so this is not the Level of the body training.
	Level      int `json:"level"`
	XP         int `json:"xp"`
	XPPerLevel int `json:"xpPerLevel"`
	// The section "relationships" opens once no quest of the business is left to finish.
	RelationshipsUnlocked bool `json:"relationshipsUnlocked"`
}

// A quest without a position has left the path: it is never current, but stays among the finished ones of whoever did
// it. So quests are numbered by the user's own path.
const currentQuestSQL = `
SELECT q.id, q.title, q.description, q.target, q.xp, q.card, q.section, q.training, q.bmi_above::float8 AS bmi_above,
       (SELECT count(*) + 1 FROM quest_progress WHERE user_id = ?0 AND completed_at IS NOT NULL) AS position,
       coalesce(p.progress, 0) AS progress, p.started_at
FROM quests q
LEFT JOIN quest_progress p ON p.quest_id = q.id AND p.user_id = ?0
WHERE p.completed_at IS NULL AND q.position IS NOT NULL
ORDER BY q.position
LIMIT 1`

func (s *Store) QuestPath(ctx context.Context, userID string) (QuestPath, error) {
	path := QuestPath{Completed: []CompletedQuest{}, XPPerLevel: XPPerLevel}
	err := s.db.NewRaw(`
		SELECT row_number() OVER (ORDER BY p.completed_at, q.position) AS position, q.title, q.target, q.xp, p.completed_at
		FROM quest_progress p JOIN quests q ON q.id = p.quest_id
		WHERE p.user_id = ?0 AND p.completed_at IS NOT NULL
		ORDER BY 1`, userID).Scan(ctx, &path.Completed)
	if err != nil {
		return path, mapErr(err)
	}

	for _, q := range path.Completed {
		path.XP += q.XP
	}
	path.Level = 1 + path.XP/XPPerLevel

	var cur []CurrentQuest
	if err := s.db.NewRaw(currentQuestSQL, userID).Scan(ctx, &cur); err != nil {
		return path, mapErr(err)
	}
	if len(cur) > 0 {
		path.Current = &cur[0]
	}

	err = s.db.NewRaw(`
		SELECT NOT EXISTS (
			SELECT 1 FROM quests q
			WHERE q.section = 'business' AND q.position IS NOT NULL AND NOT EXISTS (
				SELECT 1 FROM quest_progress p WHERE p.quest_id = q.id AND p.user_id = ? AND p.completed_at IS NOT NULL))`,
		userID).Scan(ctx, &path.RelationshipsUnlocked)
	return path, mapErr(err)
}

// AdvanceQuest records one more completed action on the current quest and finishes the
// quest when it reaches its target; the next quest then becomes current.
// It returns ValidationError when there is no current quest, or when it is not done by hand.
func (s *Store) AdvanceQuest(ctx context.Context, userID string) (QuestPath, error) {
	counted, err := advanceQuest(ctx, s.db, userID, nil)
	if err != nil {
		return QuestPath{}, err
	}
	path, err := s.QuestPath(ctx, userID)
	if err != nil {
		return QuestPath{}, err
	}
	if !counted {
		if path.Current != nil {
			if path.Current.BMIAbove != nil {
				return QuestPath{}, ValidationError{Msg: "the body mass index completes this quest"}
			}
			return QuestPath{}, ValidationError{Msg: "training counts this quest"}
		}
		return QuestPath{}, ValidationError{Msg: "there is no active quest"}
	}
	return path, nil
}

// advanceQuest adds one to the current quest: a training of the given day to a quest that training counts, once a
// day, or an action done by hand, without a day, to any other. It tells whether that counted.
func advanceQuest(ctx context.Context, db bun.IDB, userID string, day *string) (bool, error) {
	res, err := db.NewRaw(`
		INSERT INTO quest_progress AS p (user_id, quest_id, progress, completed_at, trained_on)
		SELECT ?0, c.id, 1, CASE WHEN c.target <= 1 THEN now() END, ?1::date
		FROM (`+currentQuestSQL+`) c
		WHERE c.training = (?1::date IS NOT NULL) AND c.bmi_above IS NULL
		ON CONFLICT (user_id, quest_id) DO UPDATE
		SET progress     = p.progress + 1,
		    completed_at = CASE WHEN p.progress + 1 >= (SELECT target FROM quests WHERE id = p.quest_id)
		                        THEN now() END,
		    trained_on   = excluded.trained_on
		WHERE p.completed_at IS NULL
		  AND (excluded.trained_on IS NULL OR p.trained_on IS NULL OR p.trained_on < excluded.trained_on)`, userID, day).Exec(ctx)
	if err != nil {
		return false, mapErr(err)
	}
	n, _ := res.RowsAffected()
	return n > 0, nil
}
