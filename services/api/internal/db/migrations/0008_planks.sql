-- Planks from the body training, stored like push_up_sets; count is the seconds one was held.
CREATE TABLE plank_sets (
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    id         uuid        NOT NULL,
    count      integer     NOT NULL CHECK (count BETWEEN 1 AND 3600),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, id)
);
