-- What the user measured: the body mass index and the weight in kilograms. The latest one counts.
CREATE TABLE measurements (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    uuid         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    bmi        numeric(4,1) NOT NULL CHECK (bmi BETWEEN 10 AND 80),
    weight     numeric(4,1) NOT NULL CHECK (weight BETWEEN 20 AND 400),
    created_at timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX measurements_user_idx ON measurements (user_id, id DESC);

-- A quest that is done as soon as the user's body mass index is above this, and not by hand; NULL for the others.
ALTER TABLE quests ADD COLUMN bmi_above numeric(4,1);

UPDATE quests SET
    bmi_above   = 20,
    target      = 1,
    description = 'Измени свой рацион и подними индекс массы тела выше 20: ешь на 300–500 ккал больше, чем тратишь, и добирай белок — около 1,6 г на килограмм веса. Продукты на день — в разделе «Рацион». Там же раз в неделю записывай свой индекс и вес: как только индекс станет больше 20, квест выполнится сам. Если он 25 или больше, лишние калории не нужны.'
WHERE section = 'nutrition' AND card = 'bmi';

-- The days marked so far no longer count towards it.
UPDATE quest_progress p SET progress = 0
FROM quests q
WHERE q.id = p.quest_id AND q.bmi_above IS NOT NULL AND p.completed_at IS NULL;
