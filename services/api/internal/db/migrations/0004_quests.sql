-- Quest path: an ordered chain of quests. A user sees only the quests they finished and the
-- current one; what lies ahead stays hidden until they get there.

CREATE TABLE quests (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    position    integer     NOT NULL UNIQUE CHECK (position > 0),
    title       text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    description text        NOT NULL DEFAULT '',
    -- How many times the action must be done to finish the quest.
    target      integer     NOT NULL DEFAULT 1 CHECK (target BETWEEN 1 AND 1000),
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- One row per quest the user has started. The current quest is the first one by position
-- without completed_at.
CREATE TABLE quest_progress (
    user_id      uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    quest_id     uuid        NOT NULL REFERENCES quests (id) ON DELETE CASCADE,
    progress     integer     NOT NULL DEFAULT 0 CHECK (progress >= 0),
    started_at   timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    PRIMARY KEY (user_id, quest_id)
);

INSERT INTO quests (position, title, description, target) VALUES
    (1, 'Первые шаги',
     'Подойди к 10 девушкам и познакомься: представься, скажи, чем она тебя зацепила, и начни разговор. Если она не настроена общаться — улыбнись, вежливо попрощайся и иди дальше. Каждый подход — отметка в квесте.',
     10);
