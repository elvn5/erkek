-- The community: friends and private messages, open to those who have finished three quests.
-- Who has is counted from quest_progress at every request, so nothing about it is stored here.

-- One row per pair, whoever asked first: two people asking each other at once can't make two rows.
CREATE TABLE friendships (
    user_low     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    user_high    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    requested_by uuid        NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    -- NULL while the request waits for an answer.
    accepted_at  timestamptz,
    PRIMARY KEY (user_low, user_high),
    CHECK (user_low < user_high),
    CHECK (requested_by IN (user_low, user_high))
);
CREATE INDEX friendships_high_idx ON friendships (user_high);

CREATE TABLE user_blocks (
    blocker_id uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    blocked_id uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_idx ON user_blocks (blocked_id);

CREATE TABLE direct_messages (
    -- Chosen by the client, so that sending again after a lost answer does not repeat the message.
    id           uuid PRIMARY KEY,
    sender_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    recipient_id uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    body         text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
    created_at   timestamptz NOT NULL DEFAULT now(),
    read_at      timestamptz,
    CHECK (sender_id <> recipient_id)
);
CREATE INDEX direct_messages_chat_idx ON direct_messages
    (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at DESC, id DESC);
CREATE INDEX direct_messages_sender_idx ON direct_messages (sender_id);
CREATE INDEX direct_messages_unread_idx ON direct_messages (recipient_id, sender_id) WHERE read_at IS NULL;
