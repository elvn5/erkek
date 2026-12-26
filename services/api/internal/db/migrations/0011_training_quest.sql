-- The mass quest is done by training: a day with any set of the body training counts by itself, not by hand.
ALTER TABLE quests ADD COLUMN training boolean NOT NULL DEFAULT false;
-- The user's own date of the last training counted, so that a day counts once.
ALTER TABLE quest_progress ADD COLUMN trained_on date;

UPDATE quests SET
    training    = true,
    target      = 12,
    description = 'Проведи 12 тренировок в «Прокачке», по 3 в неделю: день с любым сохранённым подходом засчитается сам. Всё это время ешь на 300–500 ккал больше, чем тратишь, добирай белок (около 1,6 г на килограмм веса) и высыпайся. Сначала рассчитай индекс массы тела: если он 25 или больше, лишние калории не нужны — ешь как обычно.'
WHERE position = 1 AND card = 'bmi';
