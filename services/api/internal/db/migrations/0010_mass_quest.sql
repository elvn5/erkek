-- The first quest is now about gaining mass. The old one leaves the path but stays in the table: whoever finished it
-- keeps it, with its level, and everyone gets the new quest from zero.

-- NULL: no longer on the path.
ALTER TABLE quests ALTER COLUMN position DROP NOT NULL;
-- The card attached to the quest, by the name the clients know it under; NULL when there is none.
ALTER TABLE quests ADD COLUMN card text;

UPDATE quests SET position = NULL WHERE position = 1;

INSERT INTO quests (position, title, description, target, card) VALUES
    (1, 'Набор массы',
     '30 дней ешь на 300–500 ккал больше, чем тратишь, добирай белок (около 1,6 г на килограмм веса), высыпайся и тренируйся 3–4 раза в неделю. Сначала рассчитай индекс массы тела: если он 25 или больше, лишние калории не нужны — ешь как обычно. Каждый такой день — отметка в квесте.',
     30, 'bmi');
