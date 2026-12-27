-- The niches the user calculated. All money is in the user's own currency, a month is the period of the plan.
CREATE TABLE niches (
    id            uuid PRIMARY KEY,
    user_id       uuid          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name          text          NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
    price         numeric(12,2) NOT NULL CHECK (price >= 0),
    unit_cost     numeric(12,2) NOT NULL CHECK (unit_cost >= 0),
    customer_cost numeric(12,2) NOT NULL CHECK (customer_cost >= 0),
    sales         integer       NOT NULL CHECK (sales >= 0),
    fixed_costs   numeric(12,2) NOT NULL CHECK (fixed_costs >= 0),
    startup       numeric(12,2) NOT NULL CHECK (startup >= 0),
    -- What the user has put on the niche; 0 while it is only a calculation.
    stake         numeric(12,2) NOT NULL CHECK (stake >= 0),
    created_at    timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX niches_user_idx ON niches (user_id, created_at);

-- What really happened in a niche on a day.
CREATE TABLE niche_records (
    niche_id uuid          NOT NULL REFERENCES niches (id) ON DELETE CASCADE,
    day      date          NOT NULL,
    revenue  numeric(12,2) NOT NULL CHECK (revenue >= 0),
    -- Without the advertising.
    expenses numeric(12,2) NOT NULL CHECK (expenses >= 0),
    ads      numeric(12,2) NOT NULL CHECK (ads >= 0),
    leads    integer       NOT NULL CHECK (leads >= 0),
    sales    integer       NOT NULL CHECK (sales >= 0),
    PRIMARY KEY (niche_id, day)
);

-- The section no longer has ten steps to read: the quest is about its tools now. It keeps its target and everybody's progress.
UPDATE quests SET
    description = 'Рассчитай несколько ниш в разделе «Бизнес» и сделай ставку на лучшие. Потом 10 дней веди учёт: записывай выручку, расходы, заявки и продажи. Каждый день с записью — отметка в квесте.'
WHERE section = 'business';
