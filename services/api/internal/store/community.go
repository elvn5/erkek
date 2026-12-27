package store

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/uptrace/bun"
)

const (
	// CommunityQuests is how many finished quests open the community.
	CommunityQuests  = 3
	MaxMessageLength = 2000
)

// Community tells whether the community is open to the user and what waits for them there.
type Community struct {
	QuestsCompleted int  `bun:"quests_completed" json:"questsCompleted"`
	QuestsRequired  int  `bun:"-" json:"questsRequired"`
	Unlocked        bool `bun:"-" json:"unlocked"`
	// Friend requests to answer and messages to read; 0 while the community is closed.
	Requests int `bun:"requests" json:"requests"`
	Unread   int `bun:"unread" json:"unread"`
}

// Person is a member of the community as the user sees them. How far they are with the quests stays private.
type Person struct {
	ID       string `bun:"id" json:"id"`
	Username string `bun:"username" json:"username"`
	Name     string `bun:"name" json:"name"`
	Bio      string `bun:"bio" json:"bio"`
	// none, outgoing (the user asked), incoming (they asked) or friends.
	Friendship string `bun:"friendship" json:"friendship"`
}

type PersonPage struct {
	Items      []Person `json:"items"`
	NextCursor *string  `json:"nextCursor"`
}

type Message struct {
	ID        string    `bun:"id" json:"id"`
	Body      string    `bun:"body" json:"body"`
	Mine      bool      `bun:"mine" json:"mine"`
	Read      bool      `bun:"read" json:"read"`
	CreatedAt time.Time `bun:"created_at" json:"createdAt"`
}

// MessagePage is a page of a chat, newest first.
type MessagePage struct {
	Items      []Message `json:"items"`
	NextCursor *string   `json:"nextCursor"`
}

// Friend is a friend together with the state of the chat with them.
type Friend struct {
	UserRef
	// Nil while nobody has written.
	LastMessage *Message `json:"lastMessage"`
	Unread      int      `json:"unread"`
}

// Friends is everyone the user is connected with: friends by the latest message, and requests both ways.
type Friends struct {
	Friends  []Friend  `json:"friends"`
	Incoming []UserRef `json:"incoming"`
	Outgoing []UserRef `json:"outgoing"`
}

func (s *Store) Community(ctx context.Context, userID string) (Community, error) {
	var c Community
	err := s.db.NewRaw(`
		SELECT (SELECT count(*) FROM quest_progress WHERE user_id = ?0 AND completed_at IS NOT NULL) AS quests_completed,
		       (SELECT count(*) FROM friendships
		        WHERE ?0 IN (user_low, user_high) AND requested_by <> ?0 AND accepted_at IS NULL) AS requests,
		       (SELECT count(*) FROM direct_messages m
		        JOIN friendships f ON f.user_low = least(m.sender_id, m.recipient_id)
		                          AND f.user_high = greatest(m.sender_id, m.recipient_id)
		        WHERE m.recipient_id = ?0 AND m.read_at IS NULL AND f.accepted_at IS NOT NULL) AS unread`,
		userID).Scan(ctx, &c)
	if err != nil {
		return c, mapErr(err)
	}
	c.QuestsRequired = CommunityQuests
	c.Unlocked = c.QuestsCompleted >= CommunityQuests
	if !c.Unlocked {
		c.Requests, c.Unread = 0, 0
	}
	return c, nil
}

// InCommunity tells whether the user has finished enough quests.
func (s *Store) InCommunity(ctx context.Context, userID string) (bool, error) {
	var in bool
	err := s.db.NewRaw(`SELECT count(*) >= ? FROM quest_progress WHERE user_id = ? AND completed_at IS NOT NULL`,
		CommunityQuests, userID).Scan(ctx, &in)
	return in, mapErr(err)
}

// peopleSQL yields the members ?0 may see: not themselves, nor anyone on either side of a block.
const peopleSQL = `
SELECT u.id, u.username, u.name, u.bio, u.created_at,
       CASE WHEN f.user_low IS NULL THEN 'none'
            WHEN f.accepted_at IS NOT NULL THEN 'friends'
            WHEN f.requested_by = ?0 THEN 'outgoing'
            ELSE 'incoming' END AS friendship
FROM users u
LEFT JOIN friendships f ON f.user_low = least(u.id, ?0::uuid) AND f.user_high = greatest(u.id, ?0::uuid)
WHERE u.id <> ?0
  AND (SELECT count(*) FROM quest_progress p WHERE p.user_id = u.id AND p.completed_at IS NOT NULL) >= ?1
  AND NOT EXISTS (SELECT 1 FROM user_blocks b
                  WHERE (b.blocker_id = ?0 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ?0))`

// People lists the members of the community, newest accounts first; text narrows them by username or name.
func (s *Store) People(ctx context.Context, userID, text string, cur Cursor, limit int) (PersonPage, error) {
	var rows []struct {
		Person
		CreatedAt time.Time `bun:"created_at"`
	}
	text = strings.TrimPrefix(strings.TrimSpace(text), "@")
	err := s.db.NewRaw(peopleSQL+`
		  AND (u.username ILIKE ?2 OR u.name ILIKE ?2)
		  AND (u.created_at, u.id) < (?3::timestamptz, ?4::uuid)
		ORDER BY u.created_at DESC, u.id DESC LIMIT ?5`,
		userID, CommunityQuests, likePattern(text), cur.At, cur.ID, limit+1).Scan(ctx, &rows)
	if err != nil {
		return PersonPage{}, mapErr(err)
	}
	page := PersonPage{Items: []Person{}}
	if len(rows) > limit {
		rows = rows[:limit]
		page.NextCursor = encodeCursor(rows[limit-1].CreatedAt, rows[limit-1].ID)
	}
	for _, r := range rows {
		page.Items = append(page.Items, r.Person)
	}
	return page, nil
}

// person returns ErrNotFound for anyone the user may not see in the community.
func (s *Store) person(ctx context.Context, userID, username string) (Person, error) {
	var row struct {
		Person
		CreatedAt time.Time `bun:"created_at"`
	}
	err := s.db.NewRaw(peopleSQL+` AND lower(u.username) = lower(?2)`, userID, CommunityQuests, username).Scan(ctx, &row)
	return row.Person, mapErr(err)
}

// Befriend asks a member to be friends, or accepts if they have asked already.
func (s *Store) Befriend(ctx context.Context, userID, username string) (Person, error) {
	p, err := s.person(ctx, userID, username)
	if err != nil {
		return Person{}, err
	}
	_, err = s.db.NewRaw(`
		INSERT INTO friendships AS f (user_low, user_high, requested_by)
		VALUES (least(?0::uuid, ?1::uuid), greatest(?0::uuid, ?1::uuid), ?0)
		ON CONFLICT (user_low, user_high) DO UPDATE SET accepted_at = now()
		WHERE f.accepted_at IS NULL AND f.requested_by <> ?0`, userID, p.ID).Exec(ctx)
	if err != nil {
		return Person{}, mapErr(err)
	}
	return s.person(ctx, userID, username)
}

// Unfriend ends a friendship, declines a request or takes one back. The messages stay, out of reach until the two
// are friends again.
func (s *Store) Unfriend(ctx context.Context, userID, username string) error {
	u, err := s.UserByUsername(ctx, username)
	if err != nil {
		return err
	}
	return unfriend(ctx, s.db, userID, u.ID)
}

func unfriend(ctx context.Context, db bun.IDB, userID, otherID string) error {
	_, err := db.NewRaw(`DELETE FROM friendships
		WHERE user_low = least(?0::uuid, ?1::uuid) AND user_high = greatest(?0::uuid, ?1::uuid)`, userID, otherID).Exec(ctx)
	return mapErr(err)
}

// Block hides two people from each other in the community and ends their friendship.
func (s *Store) Block(ctx context.Context, userID, username string) error {
	u, err := s.UserByUsername(ctx, username)
	if err != nil {
		return err
	}
	if u.ID == userID {
		return ValidationError{Msg: "you cannot block yourself"}
	}
	return s.db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error {
		if _, err := tx.NewRaw(`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?) ON CONFLICT DO NOTHING`,
			userID, u.ID).Exec(ctx); err != nil {
			return mapErr(err)
		}
		return unfriend(ctx, tx, userID, u.ID)
	})
}

func (s *Store) Unblock(ctx context.Context, userID, username string) error {
	u, err := s.UserByUsername(ctx, username)
	if err != nil {
		return err
	}
	_, err = s.db.NewRaw(`DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?`, userID, u.ID).Exec(ctx)
	return mapErr(err)
}

// Blocked lists whom the user has blocked, latest first.
func (s *Store) Blocked(ctx context.Context, userID string) ([]UserRef, error) {
	out := []UserRef{}
	err := s.db.NewRaw(`SELECT u.id, u.username, u.name FROM user_blocks b JOIN users u ON u.id = b.blocked_id
		WHERE b.blocker_id = ? ORDER BY b.created_at DESC, u.id`, userID).Scan(ctx, &out)
	return out, mapErr(err)
}

func (s *Store) Friends(ctx context.Context, userID string) (Friends, error) {
	out := Friends{Friends: []Friend{}, Incoming: []UserRef{}, Outgoing: []UserRef{}}
	var rows []struct {
		UserRef
		Accepted  bool       `bun:"accepted"`
		Asked     bool       `bun:"asked"`
		Unread    int        `bun:"unread"`
		MessageID *string    `bun:"message_id"`
		Body      *string    `bun:"body"`
		Mine      bool       `bun:"mine"`
		Read      bool       `bun:"read"`
		SentAt    *time.Time `bun:"sent_at"`
	}
	err := s.db.NewRaw(`
		SELECT u.id, u.username, u.name, f.accepted_at IS NOT NULL AS accepted, f.requested_by = ?0 AS asked,
		       (SELECT count(*) FROM direct_messages
		        WHERE recipient_id = ?0 AND sender_id = u.id AND read_at IS NULL) AS unread,
		       m.id AS message_id, m.body, coalesce(m.sender_id = ?0, false) AS mine,
		       m.read_at IS NOT NULL AS read, m.created_at AS sent_at
		FROM friendships f
		JOIN users u ON u.id = CASE WHEN f.user_low = ?0 THEN f.user_high ELSE f.user_low END
		LEFT JOIN LATERAL (
			SELECT * FROM direct_messages d
			WHERE least(d.sender_id, d.recipient_id) = f.user_low AND greatest(d.sender_id, d.recipient_id) = f.user_high
			ORDER BY d.created_at DESC, d.id DESC LIMIT 1
		) m ON f.accepted_at IS NOT NULL
		WHERE ?0 IN (f.user_low, f.user_high)
		ORDER BY coalesce(m.created_at, f.accepted_at, f.created_at) DESC, u.id`, userID).Scan(ctx, &rows)
	if err != nil {
		return out, mapErr(err)
	}
	for _, r := range rows {
		switch {
		case r.Accepted:
			f := Friend{UserRef: r.UserRef, Unread: r.Unread}
			if r.MessageID != nil {
				f.LastMessage = &Message{ID: *r.MessageID, Body: deref(r.Body), Mine: r.Mine, Read: r.Read, CreatedAt: *r.SentAt}
			}
			out.Friends = append(out.Friends, f)
		case r.Asked:
			out.Outgoing = append(out.Outgoing, r.UserRef)
		default:
			out.Incoming = append(out.Incoming, r.UserRef)
		}
	}
	return out, nil
}

// ---- messages: only between friends ----

// friendID returns ErrForbidden unless the two are friends.
func (s *Store) friendID(ctx context.Context, userID, username string) (string, error) {
	u, err := s.UserByUsername(ctx, username)
	if err != nil {
		return "", err
	}
	var friends bool
	err = s.db.NewRaw(`SELECT EXISTS (SELECT 1 FROM friendships
		WHERE user_low = least(?0::uuid, ?1::uuid) AND user_high = greatest(?0::uuid, ?1::uuid)
		  AND accepted_at IS NOT NULL)`, userID, u.ID).Scan(ctx, &friends)
	if err != nil {
		return "", mapErr(err)
	}
	if !friends {
		return "", ErrForbidden
	}
	return u.ID, nil
}

func (s *Store) Messages(ctx context.Context, userID, username string, cur Cursor, limit int) (MessagePage, error) {
	page := MessagePage{Items: []Message{}}
	friend, err := s.friendID(ctx, userID, username)
	if err != nil {
		return page, err
	}
	err = s.db.NewRaw(`
		SELECT id, body, sender_id = ?0 AS mine, read_at IS NOT NULL AS read, created_at FROM direct_messages
		WHERE least(sender_id, recipient_id) = least(?0::uuid, ?1::uuid)
		  AND greatest(sender_id, recipient_id) = greatest(?0::uuid, ?1::uuid)
		  AND (created_at, id) < (?2::timestamptz, ?3::uuid)
		ORDER BY created_at DESC, id DESC LIMIT ?4`, userID, friend, cur.At, cur.ID, limit+1).Scan(ctx, &page.Items)
	if err != nil {
		return page, mapErr(err)
	}
	if len(page.Items) > limit {
		page.Items = page.Items[:limit]
		page.NextCursor = encodeCursor(page.Items[limit-1].CreatedAt, page.Items[limit-1].ID)
	}
	return page, nil
}

// SendMessage writes to a friend. Sending the same id again returns the message as it was stored the first time.
func (s *Store) SendMessage(ctx context.Context, userID, username, id, body string) (Message, error) {
	body = strings.TrimSpace(body)
	if n := utf8.RuneCountInString(body); n == 0 || n > MaxMessageLength || strings.ContainsRune(body, 0) {
		return Message{}, ValidationError{Msg: fmt.Sprintf("a message is 1–%d characters", MaxMessageLength)}
	}
	friend, err := s.friendID(ctx, userID, username)
	if err != nil {
		return Message{}, err
	}
	if _, err := s.db.NewRaw(`INSERT INTO direct_messages (id, sender_id, recipient_id, body) VALUES (?, ?, ?, ?)
		ON CONFLICT (id) DO NOTHING`, id, userID, friend, body).Exec(ctx); err != nil {
		return Message{}, mapErr(err)
	}
	var out []Message
	err = s.db.NewRaw(`SELECT id, body, true AS mine, read_at IS NOT NULL AS read, created_at FROM direct_messages
		WHERE id = ? AND sender_id = ? AND recipient_id = ?`, id, userID, friend).Scan(ctx, &out)
	if err != nil {
		return Message{}, mapErr(err)
	}
	if len(out) == 0 { // the id belongs to a message in another chat
		return Message{}, ErrConflict
	}
	return out[0], nil
}

// ReadMessages marks everything a friend has written to the user as read.
func (s *Store) ReadMessages(ctx context.Context, userID, username string) error {
	friend, err := s.friendID(ctx, userID, username)
	if err != nil {
		return err
	}
	_, err = s.db.NewRaw(`UPDATE direct_messages SET read_at = now()
		WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL`, userID, friend).Exec(ctx)
	return mapErr(err)
}
