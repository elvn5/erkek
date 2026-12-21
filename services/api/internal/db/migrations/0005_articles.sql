-- Articles: top-level posts become long-form, Medium-style stories with a title, an optional
-- subtitle and cover image, and a formatted body. For an article, body keeps a plain-text excerpt
-- (shown by clients that don't render articles yet); content_text holds the full text for search
-- and hashtags. Replies and older short posts leave the new columns empty.
ALTER TABLE posts
    ADD COLUMN title           text        NOT NULL DEFAULT '' CHECK (char_length(title) <= 150),
    ADD COLUMN subtitle        text        NOT NULL DEFAULT '' CHECK (char_length(subtitle) <= 200),
    ADD COLUMN cover_url       text        NOT NULL DEFAULT '',
    ADD COLUMN content_html    text        NOT NULL DEFAULT '',
    ADD COLUMN content_text    text        NOT NULL DEFAULT '',
    ADD COLUMN reading_minutes integer     NOT NULL DEFAULT 0,
    ADD COLUMN updated_at      timestamptz;
