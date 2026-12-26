-- The first three quests each belong to a section of the menu: the diet, the body training and the business.
-- The mass quest is now about the diet and is marked by hand; the trainings it counted become a quest of their own, the
-- second one, which keeps everybody's progress.

-- The section to read for the quest, by the name the clients know it under; NULL when there is none.
ALTER TABLE quests ADD COLUMN section text;

-- Out of the way first: positions are unique at every moment.
UPDATE quests SET position = position + 1000 WHERE position IS NOT NULL;

UPDATE quests SET
    position    = 2,
    title       = 'Прокачка тела',
    card        = NULL,
    description = 'Проведи 12 тренировок в разделе «Прокачка тела», по 3 в неделю: день с любым сохранённым подходом засчитается сам. Не забывай про новый рацион и высыпайся: мышцы растут, пока ты отдыхаешь.'
WHERE training AND card = 'bmi';

INSERT INTO quests (position, title, description, target, card, section) VALUES
    (1, 'Набор массы',
     'Измени свой рацион: 14 дней ешь на 300–500 ккал больше, чем тратишь, и добирай белок — около 1,6 г на килограмм веса. Сначала рассчитай индекс массы тела: если он 25 или больше, лишние калории не нужны, следи только за белком и качеством еды. Что и сколько есть — в разделе «Рацион». Каждый такой день — отметка в квесте.',
     14, 'bmi', 'nutrition'),
    (3, 'Свой бизнес',
     'Пройди 10 шагов из раздела «Бизнес»: 5 — чтобы начать, и 5 — чтобы о тебе узнали. Сделал шаг на деле, а не в голове, — отметь его в квесте.',
     10, NULL, 'business');

-- Whatever else was on the path follows in its old order.
UPDATE quests SET position = position - 998 WHERE position > 1000;
