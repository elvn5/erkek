package httpapi

import (
	"maps"
	"net/http"
	"testing"
	"time"

	"erkek/api/internal/store"
)

func TestBusinessEndpoints(t *testing.T) {
	h := newHarness(t)
	owner := h.register("owner@example.com", "owner").AccessToken
	other := h.register("rival@example.com", "rival").AccessToken
	const (
		path  = "/api/v1/me/business"
		niche = path + "/niches/11111111-1111-4111-8111-111111111111"
	)
	load := func(token string) (b store.Business) {
		t.Helper()
		h.call("GET", path, token, nil, http.StatusOK, &b)
		return b
	}
	h.call("GET", path, "", nil, http.StatusUnauthorized, nil)
	if b := load(owner); b.Niches == nil || b.Records == nil || len(b.Niches)+len(b.Records) != 0 {
		t.Fatalf("fresh: %+v", b)
	}

	plan := map[string]any{"name": " Coffee ", "price": 200.005, "unitCost": 80, "customerCost": 20, "sales": 900, "fixedCosts": 60000, "startup": 300000, "stake": 0}
	with := func(base map[string]any, key string, value any) map[string]any {
		m := maps.Clone(base)
		m[key] = value
		return m
	}
	for _, bad := range []map[string]any{
		with(plan, "name", "  "), with(plan, "price", -1), with(plan, "stake", 1e10), with(plan, "sales", 1.5), with(plan, "price", "200"),
	} {
		h.call("PUT", niche, owner, bad, http.StatusBadRequest, nil)
	}
	h.call("PUT", path+"/niches/not-an-id", owner, plan, http.StatusNotFound, nil)
	h.call("PUT", niche, owner, plan, http.StatusOK, nil)
	h.call("PUT", niche, owner, with(plan, "stake", 150000), http.StatusOK, nil)
	b := load(owner)
	if len(b.Niches) != 1 || b.Niches[0].Name != "Coffee" || b.Niches[0].Price != 200.01 || b.Niches[0].Stake != 150000 {
		t.Fatalf("after the stake: %+v", b)
	}

	day := map[string]any{"revenue": 9000, "expenses": 5000, "ads": 500.5, "leads": 60, "sales": 45}
	h.call("PUT", niche+"/records/2026-02-30", owner, day, http.StatusBadRequest, nil)
	h.call("PUT", niche+"/records/"+time.Now().AddDate(0, 0, 3).Format(time.DateOnly), owner, day, http.StatusBadRequest, nil)
	h.call("PUT", niche+"/records/2026-01-02", owner, with(day, "ads", -1), http.StatusBadRequest, nil)
	h.call("PUT", niche+"/records/2026-01-02", owner, day, http.StatusOK, nil)
	h.call("PUT", niche+"/records/2026-01-01", owner, day, http.StatusOK, nil)
	h.call("PUT", niche+"/records/2026-01-02", owner, with(day, "sales", 50), http.StatusOK, nil)
	b = load(owner)
	if len(b.Records) != 2 || b.Records[0].Day != "2026-01-01" || b.Records[1].Sales != 50 || b.Records[1].Ads != 500.5 || b.Records[1].NicheID != b.Niches[0].ID {
		t.Fatalf("records: %+v", b.Records)
	}

	// Nobody else can see or touch it.
	if b := load(other); len(b.Niches)+len(b.Records) != 0 {
		t.Fatalf("the other sees %+v", b)
	}
	h.call("PUT", niche, other, plan, http.StatusNotFound, nil)
	h.call("DELETE", niche, other, nil, http.StatusNotFound, nil)
	h.call("PUT", niche+"/records/2026-01-03", other, day, http.StatusNotFound, nil)
	h.call("DELETE", niche+"/records/2026-01-01", other, nil, http.StatusNotFound, nil)
	if now := load(owner); len(now.Records) != 2 || now.Niches[0].Stake != 150000 {
		t.Fatalf("after the other: %+v", now)
	}

	h.call("DELETE", niche+"/records/2026-01-01", owner, nil, http.StatusNoContent, nil)
	h.call("DELETE", niche+"/records/2026-01-01", owner, nil, http.StatusNotFound, nil)
	h.call("DELETE", niche, owner, nil, http.StatusNoContent, nil)
	if b := load(owner); len(b.Niches)+len(b.Records) != 0 {
		t.Fatalf("after the end: %+v", b)
	}
}
