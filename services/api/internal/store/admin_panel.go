package store

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/uptrace/bun"
)

// Queries behind the admin panel: dashboard, users with their quest progress, and posts.
// The raw table browser (admin.go) stays available for scripts, but it skips the rules kept here.

// ---- dashboard ----

type Dashboard struct {
	Totals DashboardTotals  `json:"totals"`
	Daily  []DashboardDay   `json:"daily"`
	Quests []DashboardQuest `json:"quests"`
}

type DashboardTotals struct {
	Users            int64 `bun:"users" json:"users"`
	VerifiedUsers    int64 `bun:"verified_users" json:"verifiedUsers"`
	NewUsers7Days    int64 `bun:"new_users_7_days" json:"newUsers7Days"`
	ActiveUsers7Days int64 `bun:"active_users_7_days" json:"activeUsers7Days"`
	Stories          int64 `bun:"stories" json:"stories"`
	ShortPosts       int64 `bun:"short_posts" json:"shortPosts"`
	Replies          int64 `bun:"replies" json:"replies"`
	NewPosts7Days    int64 `bun:"new_posts_7_days" json:"newPosts7Days"`
	Likes            int64 `bun:"likes" json:"likes"`
	QuestsCompleted  int64 `bun:"quests_completed" json:"questsCompleted"`
}

// DashboardDay counts what was created on one UTC day.
type DashboardDay struct {
	Date  string `bun:"date" json:"date"`
	Users int64  `bun:"users" json:"users"`
	Posts int64  `bun:"posts" json:"posts"`
}

// DashboardQuest shows how many users started and finished a quest.
type DashboardQuest struct {
	ID        string `bun:"id" json:"id"`
	Position  int    `bun:"position" json:"position"`
	Title     string `bun:"title" json:"title"`
	Started   int64  `bun:"started" json:"started"`
	Completed int64  `bun:"completed" json:"completed"`
}

// DashboardDays is the length of the daily series, today included.
const DashboardDays = 14

func (s *Store) Dashboard(ctx context.Context) (Dashboard, error) {
	d := Dashboard{Daily: []DashboardDay{}, Quests: []DashboardQuest{}}
	err := s.db.NewRaw(`SELECT
		(SELECT count(*) FROM users)                                                       AS users,
		(SELECT count(*) FROM users WHERE email_verified_at IS NOT NULL)                   AS verified_users,
		(SELECT count(*) FROM users WHERE created_at > now() - interval '7 days')          AS new_users_7_days,
		(SELECT count(DISTINCT user_id) FROM sessions
		  WHERE last_used_at > now() - interval '7 days')                                  AS active_users_7_days,
		(SELECT count(*) FROM posts WHERE title <> '')                                     AS stories,
		(SELECT count(*) FROM posts WHERE title = '' AND reply_to_id IS NULL)              AS short_posts,
		(SELECT count(*) FROM posts WHERE title = '' AND reply_to_id IS NOT NULL)          AS replies,
		(SELECT count(*) FROM posts WHERE created_at > now() - interval '7 days')          AS new_posts_7_days,
		(SELECT count(*) FROM likes)                                                       AS likes,
		(SELECT count(*) FROM quest_progress WHERE completed_at IS NOT NULL)               AS quests_completed`).
		Scan(ctx, &d.Totals)
	if err != nil {
		return d, mapErr(err)
	}
	err = s.db.NewRaw(`
		WITH days AS (
			SELECT ((now() AT TIME ZONE 'UTC')::date - n) AS day FROM generate_series(0, ?0 - 1) n
		), u AS (
			SELECT (created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS n FROM users
			WHERE created_at > now() - make_interval(days => ?0 + 1) GROUP BY 1
		), p AS (
			SELECT (created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS n FROM posts
			WHERE created_at > now() - make_interval(days => ?0 + 1) GROUP BY 1
		)
		SELECT to_char(days.day, 'YYYY-MM-DD') AS date, coalesce(u.n, 0) AS users, coalesce(p.n, 0) AS posts
		FROM days LEFT JOIN u USING (day) LEFT JOIN p USING (day)
		ORDER BY days.day`, DashboardDays).Scan(ctx, &d.Daily)
	if err != nil {
		return d, mapErr(err)
	}
	err = s.db.NewRaw(`
		SELECT q.id, q.position, q.title, count(p.user_id) AS started, count(p.completed_at) AS completed
		FROM quests q LEFT JOIN quest_progress p ON p.quest_id = q.id
		WHERE q.position IS NOT NULL
		GROUP BY q.id ORDER BY q.position`).Scan(ctx, &d.Quests)
	return d, mapErr(err)
}

// ---- users ----

// AdminUser is a user as the admin panel shows it.
type AdminUser struct {
	User
	PostsCount      int64      `bun:"posts_count" json:"postsCount"`
	QuestsCompleted int64      `bun:"quests_completed" json:"questsCompleted"`
	LastActiveAt    *time.Time `bun:"last_active_at" json:"lastActiveAt"`
}

const adminUserColumns = `u.*,
	(SELECT count(*) FROM posts p WHERE p.author_id = u.id) AS posts_count,
	(SELECT count(*) FROM quest_progress q WHERE q.user_id = u.id AND q.completed_at IS NOT NULL) AS quests_completed,
	(SELECT max(s.last_used_at) FROM sessions s WHERE s.user_id = u.id) AS last_active_at`

// AdminUsers returns one page of users, newest first, and how many match in total.
func (s *Store) AdminUsers(ctx context.Context, search string, limit, offset int) ([]AdminUser, int64, error) {
	pattern := likePattern(strings.TrimPrefix(strings.TrimSpace(search), "@"))
	const where = ` FROM users u WHERE (u.email ILIKE ?0 OR u.name ILIKE ?0 OR u.username ILIKE ?0 OR u.telegram_username ILIKE ?0)`
	var total int64
	if err := s.db.NewRaw(`SELECT count(*)`+where, pattern).Scan(ctx, &total); err != nil {
		return nil, 0, mapErr(err)
	}
	users := []AdminUser{}
	err := s.db.NewRaw(`SELECT `+adminUserColumns+where+` ORDER BY u.created_at DESC, u.id DESC LIMIT ?1 OFFSET ?2`,
		pattern, limit, offset).Scan(ctx, &users)
	return users, total, mapErr(err)
}

func (s *Store) AdminUser(ctx context.Context, id string) (AdminUser, error) {
	var u AdminUser
	err := s.db.NewRaw(`SELECT `+adminUserColumns+` FROM users u WHERE u.id = ?`, id).Scan(ctx, &u)
	return u, mapErr(err)
}

// AdminUserPatch holds the fields an admin may change; nil means "leave unchanged".
type AdminUserPatch struct {
	ProfilePatch
	Email         *string
	Role          *string
	EmailVerified *bool
	PasswordHash  *string
}

// AdminUpdateUser applies the patch in one transaction. A new password signs the user out
// everywhere except keepSession; a new email voids links already mailed to the old address.
func (s *Store) AdminUpdateUser(ctx context.Context, id string, p AdminUserPatch, keepSession string) error {
	return s.db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error {
		var cur User
		if err := tx.NewSelect().Model(&cur).Where("id = ?", id).For("UPDATE").Scan(ctx); err != nil {
			return mapErr(err)
		}
		q := tx.NewUpdate().Model((*User)(nil)).Where("id = ?", id)
		changed := false
		set := func(col string, v *string) {
			if v != nil {
				q = q.Set("? = ?", bun.Ident(col), strings.TrimSpace(*v))
				changed = true
			}
		}
		if p.Username != nil {
			// Only a new handle is checked: older accounts may hold one reserved since.
			if name := strings.TrimSpace(*p.Username); name != cur.Username {
				if err := ValidateUsername(name); err != nil {
					return err
				}
			}
		}
		set("name", p.Name)
		set("username", p.Username)
		set("bio", p.Bio)
		set("location", p.Location)
		set("website", p.Website)
		set("role", p.Role)
		set("password_hash", p.PasswordHash)
		if p.Email != nil {
			email := NormalizeEmail(*p.Email)
			set("email", &email)
			if email != NormalizeEmail(cur.Email) {
				if _, err := tx.NewDelete().Model((*EmailToken)(nil)).Where("user_id = ? AND used_at IS NULL", id).Exec(ctx); err != nil {
					return mapErr(err)
				}
			}
		}
		if p.EmailVerified != nil {
			changed = true
			if *p.EmailVerified {
				q = q.Set("email_verified_at = coalesce(email_verified_at, now())")
			} else {
				q = q.Set("email_verified_at = NULL")
			}
		}
		if !changed {
			return nil
		}
		if _, err := q.Exec(ctx); err != nil {
			return mapErr(err)
		}
		if p.PasswordHash != nil {
			_, err := tx.NewRaw(`UPDATE sessions SET revoked_at = now() WHERE user_id = ? AND revoked_at IS NULL AND id::text <> ?`,
				id, keepSession).Exec(ctx)
			return mapErr(err)
		}
		return nil
	})
}

// DeleteUser removes the account with everything it owns (posts, sessions, progress...).
func (s *Store) DeleteUser(ctx context.Context, id string) error {
	return mustAffect(s.db.NewDelete().Model((*User)(nil)).Where("id = ?", id).Exec(ctx))
}

// ---- quest progress ----

// UserQuest is a quest with one user's progress on it. Started is false when there is none.
type UserQuest struct {
	QuestID     string     `bun:"quest_id" json:"questId"`
	Position    int        `bun:"position" json:"position"`
	Title       string     `bun:"title" json:"title"`
	Target      int        `bun:"target" json:"target"`
	Started     bool       `bun:"started" json:"started"`
	Progress    int        `bun:"progress" json:"progress"`
	StartedAt   *time.Time `bun:"started_at" json:"startedAt"`
	CompletedAt *time.Time `bun:"completed_at" json:"completedAt"`
}

// UserQuests lists every quest in path order with the user's progress, then those that left the path, with position 0,
// if the user had started them.
func (s *Store) UserQuests(ctx context.Context, userID string) ([]UserQuest, error) {
	if _, err := s.UserByID(ctx, userID); err != nil {
		return nil, err
	}
	out := []UserQuest{}
	err := s.db.NewRaw(`
		SELECT q.id AS quest_id, coalesce(q.position, 0) AS position, q.title, q.target, p.user_id IS NOT NULL AS started,
		       coalesce(p.progress, 0) AS progress, p.started_at, p.completed_at
		FROM quests q LEFT JOIN quest_progress p ON p.quest_id = q.id AND p.user_id = ?
		WHERE q.position IS NOT NULL OR p.user_id IS NOT NULL
		ORDER BY q.position NULLS LAST`, userID).Scan(ctx, &out)
	return out, mapErr(err)
}

// SetQuestProgress creates or replaces the user's progress on a quest. Whether the quest is
// finished follows from its target, as in AdvanceQuest; the first finish time is kept.
func (s *Store) SetQuestProgress(ctx context.Context, userID, questID string, progress int) error {
	var target int
	if err := s.db.NewRaw(`SELECT target FROM quests WHERE id = ?`, questID).Scan(ctx, &target); err != nil {
		return mapErr(err)
	}
	if progress < 0 || progress > target {
		return ValidationError{Msg: fmt.Sprintf("progress must be 0–%d", target)}
	}
	_, err := s.db.NewRaw(`
		INSERT INTO quest_progress AS p (user_id, quest_id, progress, completed_at)
		VALUES (?0, ?1, ?2, CASE WHEN ?3 THEN now() END)
		ON CONFLICT (user_id, quest_id) DO UPDATE
		SET progress     = excluded.progress,
		    completed_at = CASE WHEN ?3 THEN coalesce(p.completed_at, now()) END`,
		userID, questID, progress, progress >= target).Exec(ctx)
	return mapErr(err)
}

// DeleteQuestProgress forgets the user's progress: the quest is not started again.
func (s *Store) DeleteQuestProgress(ctx context.Context, userID, questID string) error {
	return mustAffect(s.db.NewRaw(`DELETE FROM quest_progress WHERE user_id = ? AND quest_id = ?`, userID, questID).Exec(ctx))
}

// ---- posts ----

var postKinds = map[string]string{
	"all":   "TRUE",
	"story": "p.title <> ''",
	"short": "p.title = '' AND p.reply_to_id IS NULL",
	"reply": "p.title = '' AND p.reply_to_id IS NOT NULL",
}

// AdminPosts returns one page of posts of a kind (all, story, short or reply), newest first,
// and how many match in total.
func (s *Store) AdminPosts(ctx context.Context, viewer, kind, search string, limit, offset int) ([]Post, int64, error) {
	cond, ok := postKinds[kind]
	if !ok {
		return nil, 0, ValidationError{Msg: "kind must be all, story, short or reply"}
	}
	pattern := likePattern(search)
	handle := likePattern(strings.TrimPrefix(strings.TrimSpace(search), "@"))
	where := ` FROM posts p JOIN users u ON u.id = p.author_id WHERE ` + cond + `
		AND (p.title ILIKE ?0 OR p.subtitle ILIKE ?0 OR p.body ILIKE ?0 OR p.content_text ILIKE ?0 OR u.name ILIKE ?0 OR u.username ILIKE ?1)`
	var total int64
	if err := s.db.NewRaw(`SELECT count(*)`+where, pattern, handle).Scan(ctx, &total); err != nil {
		return nil, 0, mapErr(err)
	}
	var ids []string
	err := s.db.NewRaw(`SELECT p.id`+where+` ORDER BY p.created_at DESC, p.id DESC LIMIT ?2 OFFSET ?3`,
		pattern, handle, limit, offset).Scan(ctx, &ids)
	if err != nil {
		return nil, 0, mapErr(err)
	}
	byID, err := s.postsByID(ctx, viewer, ids)
	if err != nil {
		return nil, 0, err
	}
	posts := make([]Post, 0, len(ids))
	for _, id := range ids {
		if p, ok := byID[id]; ok {
			posts = append(posts, p)
		}
	}
	return posts, total, nil
}

// AdminPost is a single post with the HTML of a story.
func (s *Store) AdminPost(ctx context.Context, viewer, id string) (Post, error) {
	return s.articleByID(ctx, viewer, id)
}

// AdminUpdatePost edits anyone's post. A story stays a story and a short post stays short.
func (s *Store) AdminUpdatePost(ctx context.Context, viewer, id string, in ArticleInput, body string) (Post, error) {
	var cur postModel
	if err := s.db.NewSelect().Model(&cur).Column("title").Where("id = ?", id).Scan(ctx); err != nil {
		return Post{}, mapErr(err)
	}
	if cur.Title != "" {
		if body != "" {
			return Post{}, ValidationError{Msg: "a story has contentHtml, not body"}
		}
		return s.saveArticle(ctx, viewer, id, in)
	}
	if in != (ArticleInput{}) {
		return Post{}, ValidationError{Msg: "a short post has only body"}
	}
	body, err := cleanBody(body)
	if err != nil {
		return Post{}, err
	}
	if err := mustAffect(s.db.NewUpdate().Model((*postModel)(nil)).
		Set("body = ?, updated_at = now()", body).Where("id = ?", id).Exec(ctx)); err != nil {
		return Post{}, err
	}
	return s.postByID(ctx, viewer, id)
}

func (s *Store) AdminDeletePost(ctx context.Context, id string) error {
	return mustAffect(s.db.NewDelete().Model((*postModel)(nil)).Where("id = ?", id).Exec(ctx))
}

// cleanBody trims the text of a short post and checks its length.
func cleanBody(body string) (string, error) {
	body = strings.TrimSpace(body)
	if n := utf8.RuneCountInString(body); n == 0 || n > MaxPostLength {
		return "", ValidationError{Msg: fmt.Sprintf("post must be 1–%d characters", MaxPostLength)}
	}
	return body, nil
}
