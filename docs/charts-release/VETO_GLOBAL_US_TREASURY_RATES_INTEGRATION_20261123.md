# VETO GLOBAL / U.S. Treasury rates · isolated integration receipt

Date: 2026-11-23. Branch: `feat/veto-global-treasury-rates-20261123`.
Target: stacked on World Macro Draft #932, exact parent `7545edf4bd098f2cb7f0ced0dc9aa097ec3f2900`; #932 stacks on Public USD spot #927 and Global Research #925.

## Why this feature
Multi-asset platform should not treat global markets as only crypto. Rates and sovereign yields are important cross-market evidence; the US Treasury publishes a no-key daily par yield curve. This adds a distinct bonds/rates observation workspace, not a second trading engine. Scope is **U.S. government constant-maturity par yields**, NOT all worldwide government bonds or exchange-traded Treasury futures.

Official technical reference: https://home.treasury.gov/treasury-daily-interest-rate-xml-feed
Official observations: https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve
Official yearly CSV path: `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve&field_tdr_date_value={year}&_format=csv`.

## Delivered
- `src/domain/veto-us-treasury-rates.ts` — strict parsed historical daily yield observations and source-aligned rate spreads; tenors 1M/3M/6M/1Y/2Y/3Y/5Y/7Y/10Y/20Y/30Y.
- `src/lib/veto-us-treasury-rates.server.ts` — read-only bounded server CSV fetch (HTTPS, no redirects, 10s timeout, size limit, source-specific cache, safe error codes, no key).
- `src/routes/api.charts-us-treasury-rates.ts` — GET /api/charts-us-treasury-rates?year=2026, validated calendar year, no trade or account mutation.
- `src/routes/_shell.treasury-rates.tsx` — rates desk with dates, observed yield curve, historical tenor picker, 2Y-10Y and 3M-10Y spreads, EN/RU and sourcing; not a live quote.
- `src/components/markets/veto-us-treasury-rates.css` — route-scoped Obsidian neutral/burgundy-compatible responsive design.
- Link to Rates Desk from `src/routes/_shell.world-macro.tsx` and tiny responsive style in `src/components/markets/veto-world-macro.css`.
- `tests/veto-us-treasury-rates.test.mjs` — strict date/rate/source fixtures and read-only route contract.

## Parallel ownership and collision audit
- #925 Research, Invest, Portfolio, IPO baseline: additive feature; no changes to its named files other than inherited parent #932 changes.
- #927 Markets official Kraken/Coinbase USD spots: no changes to spot discovery, quote symbol/venue identity, OHLC, or its test files. One overlapping *component filename* (`src/components/markets/veto-multi-asset-research.tsx`) is expected because this PR stacks on #932/#927; this change only adds a link to Treasury rates in the existing research nav.
- #932 World Macro: only additive rates navigation and style in two inherited parent paths. World Bank source and WDI logic unchanged.
- #926 Scalp: no changes to its `_shell.markets`, orderflow, exchange-adapter, WebSocket, source normalization or package scripts.
- #910 EYE: no changes to EYE, official BLS, event, correlation or macro service.
- #913: exchange capability, LIVE flags and market admission unchanged.
- #915: HELIX private changes are merged on their release branch; none of its execution, auth, payment, ledger or account files modified here.
- #923: proprietary AI model lab, benchmark and training unchanged.

## Claims / release gate
- **Code committed:** yes. Pure domain smoke assertions executed in connector-side JS using translated TS domain source: accepted valid 6-day samples and correct 2Y/10Y = 50bp, 3M/10Y = 70bp; rejected duplicate dates, invalid dates, schema drift and insufficient sample.
- **Not executed:** full Node test suite, TS typecheck, Nitro SSR, real Treasury HTTP response, browser 320–1440 screenshots, Fold 5 physical tests or Render QA. These are outstanding, and CI startup_failure is NOT passing evidence.
- Production remains on its separately verified Render LABS release; no payment, billing, Supabase, direct trading, new LIVE execution authorizations or domain changes.
- Do not claim real-time Treasury yields, executable bond prices, futures, international sovereign coverage, or any market-wide bond quote without distinct source and instrument metadata.
