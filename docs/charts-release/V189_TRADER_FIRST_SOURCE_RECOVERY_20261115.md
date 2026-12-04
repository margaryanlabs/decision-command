# V189 — Trader-first evidence UX and derivatives source recovery

Date: 2026-11-15. Base SHA: `255ae6f0dc62939cceafe49879cf67cd7c004307`.
Scope: Charts consumer UI + read-only derivatives collector; no production deploy or database changes.

## Actual changes

1. Derivatives collector now makes **one capped retry** on HTTP 502/503/504 (200 ms delay). 429 is **not** retried to respect exchange limits. Parser still validates exact symbol, source, exchange timestamps, freshness and schema; never substitutes prices from other venues.
2. User can immediately restart an unsuccessful derivatives request; existing 30 s refresh, server-first path, public Hyperliquid fallback and stale/offline invalidation stay in place.
3. Derivatives results prioritize connected venues, mark price, open interest and funding. Exchange coverage limitations and raw source IDs remain inspectable in closed details, not first-screen error banners. No fake 3-of-3 coverage.
4. V72 now presents observed market context instead of an alarming unconnected-engine placeholder. Technical scope and **absence of order execution authority** are explicitly disclosed in opt-in details. The append-only tab-local observation journal is collapsed by default. The V72 `decisionEngine: NOT_CONNECTED` domain authority gate is **unchanged**.
5. V69 shows resolved holdout sample counts until the benchmark minimum of 30 is reached, rather than emphasizing 0.0% as if it were validated. The historical, non-lookahead computation and all matched controls remain unchanged.
6. Carbon-black / VETO muted-red panel styling updated. RU/EN readouts are aligned.
7. Existing source tests and browser tests updated for source retries, source-details disclosure, collapsed observation journal and benchmark sample readout.
8. The chart Paper Dock now gives the owner a clear first-run Paper Lab entry, instead of a missing-resource message. Owner-scoped Supabase verification and the actual Paper control RPC are unchanged.
9. Dedicated `test:charts-v189-trader` contract is part of the integrated QA command.

## What this patch does NOT claim

- **Not** universal exchange coverage. The server configuration `VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED` stays disabled unless the operator obtains needed commercial-data/redistribution approval and validates the specific Binance / Bybit endpoints. Public Hyperliquid coverage remains the default.
- **Not** a connected decision/order engine. V72 is an observational snapshot and does not grant trade authority.
- **Not** increased or validated alpha / success / PnL. Benchmark percentages remain available only once denominators are adequate, and are still NOT trading profitability.
- **Not** a production deployment or proof of fully green React / Nitro / authenticated browser / PostgreSQL / payment E2E.

## QA commands — must run on this branch before release

```sh
npm ci --no-audit --no-fund
node --experimental-strip-types --test tests/veto-charts-v67-derivatives.test.mjs tests/veto-charts-v69-level-benchmark.test.mjs tests/veto-charts-v72-decision-passport.test.mjs
npm run typecheck:charts
npm run typecheck
npm run build
# Run the existing V67/V69/V72 Playwright scripts with the repository's preview build
npm run qa:charts-v177-integrated
```

## Operator source checklist

- Verify commercial source rights and pricing; enable cross-venue only after explicit approval and tests on a separate QA environment.
- Inspect Hyperliquid OI/funding live, 503/retry, 429 handling, mobile offline/reconnect, and 2-minute stale data retirement.
- Validate all visible 0/30, 8/30, 30/30 holdout readouts against the numerical source counts.
- Confirm user still sees clear market risk/limitations where material; merely hiding a missing source must not become an implied trading guarantee.
- Re-run independent Charts tenant A/B, Supabase Paper RPC gates, and NOWPayments sandbox lifecycle before broader production.

No writes to production Supabase, institutional database, merchant switches, DNS, or Render.
