-- Push-ups from the body training, one row per set. Together with finished quests they make the level.
CREATE TABLE push_up_sets (
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Chosen by the app, so that sending the same set again does not count it twice.
    id         uuid        NOT NULL,
    count      integer     NOT NULL CHECK (count BETWEEN 1 AND 1000),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, id)
);
