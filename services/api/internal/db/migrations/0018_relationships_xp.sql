-- Experience: finished quests give it, and nothing else does. Every 1000 raise the user's level by one.
-- What a user has is counted from quest_progress at every request, so only the reward is stored.
ALTER TABLE quests ADD COLUMN xp integer NOT NULL DEFAULT 500 CHECK (xp BETWEEN 0 AND 100000);

UPDATE quests SET xp = 500 WHERE section = 'nutrition';
UPDATE quests SET xp = 1000 WHERE training;
UPDATE quests SET xp = 1500 WHERE section = 'business';

-- The fourth quest belongs to a new section of the menu, the relationships. Should an admin have added quests after the
-- third, they move one further.
UPDATE quests SET position = position + 1000 WHERE position > 3;

INSERT INTO quests (position, title, description, target, section, xp) VALUES
    (4, 'Отношения',
     'Познакомься с 10 девушками: подойди, представься, скажи, чем она тебя зацепила, и начни разговор. Понравились друг другу — позови на свидание. Если она не настроена общаться — улыбнись, вежливо попрощайся и иди дальше. Как начать разговор, провести свидание и строить отношения — в разделе «Отношения». Каждое знакомство — отметка в квесте.',
     10, 'relationships', 2000);

UPDATE quests SET position = position - 999 WHERE position > 1000;
