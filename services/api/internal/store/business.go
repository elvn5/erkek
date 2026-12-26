package store

import (
	"context"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	maxNiches = 50
	maxMoney  = 1_000_000_000
	maxCount  = 1_000_000
)

// Niche is a business idea with the plan of an average month. Money is in the user's own currency, to two decimals.
type Niche struct {
	ID           string  `bun:"id" json:"id"`
	Name         string  `bun:"name" json:"name"`
	Price        float64 `bun:"price" json:"price"`
	UnitCost     float64 `bun:"unit_cost" json:"unitCost"`
	CustomerCost float64 `bun:"customer_cost" json:"customerCost"`
	Sales        int     `bun:"sales" json:"sales"`
	FixedCosts   float64 `bun:"fixed_costs" json:"fixedCosts"`
	Startup      float64 `bun:"startup" json:"startup"`
	// What the user has put on the niche; 0 while it is only a calculation.
	Stake float64 `bun:"stake" json:"stake"`
}

// NicheRecord is what happened in a niche on a day. Expenses are without the advertising.
type NicheRecord struct {
	NicheID  string  `bun:"niche_id" json:"nicheId"`
	Day      string  `bun:"day" json:"day"`
	Revenue  float64 `bun:"revenue" json:"revenue"`
	Expenses float64 `bun:"expenses" json:"expenses"`
	Ads      float64 `bun:"ads" json:"ads"`
	Leads    int     `bun:"leads" json:"leads"`
	Sales    int     `bun:"sales" json:"sales"`
}

// Business is everything in the user's section: niches, the oldest first, and records by day.
type Business struct {
	Niches  []Niche       `json:"niches"`
	Records []NicheRecord `json:"records"`
}

func (s *Store) Business(ctx context.Context, userID string) (Business, error) {
	b := Business{Niches: []Niche{}, Records: []NicheRecord{}}
	if err := s.db.NewRaw(`
		SELECT id, name, price::float8 AS price, unit_cost::float8 AS unit_cost, customer_cost::float8 AS customer_cost,
		       sales, fixed_costs::float8 AS fixed_costs, startup::float8 AS startup, stake::float8 AS stake
		FROM niches WHERE user_id = ? ORDER BY created_at, id`, userID).Scan(ctx, &b.Niches); err != nil {
		return b, mapErr(err)
	}
	err := s.db.NewRaw(`
		SELECT r.niche_id, to_char(r.day, 'YYYY-MM-DD') AS day, r.revenue::float8 AS revenue,
		       r.expenses::float8 AS expenses, r.ads::float8 AS ads, r.leads, r.sales
		FROM niche_records r JOIN niches n ON n.id = r.niche_id
		WHERE n.user_id = ? ORDER BY r.day, n.created_at, n.id`, userID).Scan(ctx, &b.Records)
	return b, mapErr(err)
}

// PutNiche creates the niche or replaces it. The id comes from the client, so a repeated request changes nothing.
func (s *Store) PutNiche(ctx context.Context, userID string, n Niche) (Niche, error) {
	n.Name = strings.TrimSpace(n.Name)
	if l := utf8.RuneCountInString(n.Name); l < 1 || l > 60 {
		return n, ValidationError{Msg: "the name of the niche is 1–60 characters"}
	}
	if err := checkMoney(&n.Price, &n.UnitCost, &n.CustomerCost, &n.FixedCosts, &n.Startup, &n.Stake); err != nil {
		return n, err
	}
	if err := checkCounts(n.Sales); err != nil {
		return n, err
	}
	var others int
	if err := s.db.NewRaw(`SELECT count(*) FROM niches WHERE user_id = ? AND id <> ?`, userID, n.ID).Scan(ctx, &others); err != nil {
		return n, mapErr(err)
	}
	if others >= maxNiches {
		return n, ValidationError{Msg: fmt.Sprintf("you can keep up to %d niches", maxNiches)}
	}
	res, err := s.db.NewRaw(`
		INSERT INTO niches AS n (id, user_id, name, price, unit_cost, customer_cost, sales, fixed_costs, startup, stake)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE
		SET name = excluded.name, price = excluded.price, unit_cost = excluded.unit_cost,
		    customer_cost = excluded.customer_cost, sales = excluded.sales, fixed_costs = excluded.fixed_costs,
		    startup = excluded.startup, stake = excluded.stake
		WHERE n.user_id = excluded.user_id`,
		n.ID, userID, n.Name, n.Price, n.UnitCost, n.CustomerCost, n.Sales, n.FixedCosts, n.Startup, n.Stake).Exec(ctx)
	if err != nil {
		return n, mapErr(err)
	}
	// Somebody else's niche has this id.
	if rows, _ := res.RowsAffected(); rows == 0 {
		return n, ErrNotFound
	}
	return n, nil
}

// DeleteNiche removes the niche with its records.
func (s *Store) DeleteNiche(ctx context.Context, userID, id string) error {
	res, err := s.db.NewRaw(`DELETE FROM niches WHERE id = ? AND user_id = ?`, id, userID).Exec(ctx)
	if err != nil {
		return mapErr(err)
	}
	if rows, _ := res.RowsAffected(); rows == 0 {
		return ErrNotFound
	}
	return nil
}

// PutNicheRecord writes down a day of the user's niche, over what was there for that day.
func (s *Store) PutNicheRecord(ctx context.Context, userID string, r NicheRecord) (NicheRecord, error) {
	day, err := time.Parse(time.DateOnly, r.Day)
	// Somewhere it is tomorrow already.
	if err != nil || day.Year() < 2000 || day.After(time.Now().UTC().Add(14*time.Hour)) {
		return r, ValidationError{Msg: "the day is wrong or has not come yet"}
	}
	if err := checkMoney(&r.Revenue, &r.Expenses, &r.Ads); err != nil {
		return r, err
	}
	if err := checkCounts(r.Leads, r.Sales); err != nil {
		return r, err
	}
	res, err := s.db.NewRaw(`
		INSERT INTO niche_records (niche_id, day, revenue, expenses, ads, leads, sales)
		SELECT id, ?::date, ?::numeric, ?::numeric, ?::numeric, ?::int, ?::int FROM niches WHERE id = ? AND user_id = ?
		ON CONFLICT (niche_id, day) DO UPDATE
		SET revenue = excluded.revenue, expenses = excluded.expenses, ads = excluded.ads,
		    leads = excluded.leads, sales = excluded.sales`,
		r.Day, r.Revenue, r.Expenses, r.Ads, r.Leads, r.Sales, r.NicheID, userID).Exec(ctx)
	if err != nil {
		return r, mapErr(err)
	}
	if rows, _ := res.RowsAffected(); rows == 0 {
		return r, ErrNotFound
	}
	return r, nil
}

func (s *Store) DeleteNicheRecord(ctx context.Context, userID, nicheID, day string) error {
	if _, err := time.Parse(time.DateOnly, day); err != nil {
		return ErrNotFound
	}
	res, err := s.db.NewRaw(`
		DELETE FROM niche_records r USING niches n
		WHERE n.id = r.niche_id AND n.id = ? AND n.user_id = ? AND r.day = ?::date`, nicheID, userID, day).Exec(ctx)
	if err != nil {
		return mapErr(err)
	}
	if rows, _ := res.RowsAffected(); rows == 0 {
		return ErrNotFound
	}
	return nil
}

// checkMoney rounds the amounts to two decimals.
func checkMoney(amounts ...*float64) error {
	for _, a := range amounts {
		*a = math.Round(*a*100) / 100
		// Written so that NaN fails too.
		if !(*a >= 0 && *a <= maxMoney) {
			return ValidationError{Msg: "an amount is from 0 to 1,000,000,000"}
		}
	}
	return nil
}

func checkCounts(counts ...int) error {
	for _, n := range counts {
		if n < 0 || n > maxCount {
			return ValidationError{Msg: "a count is from 0 to 1,000,000"}
		}
	}
	return nil
}
