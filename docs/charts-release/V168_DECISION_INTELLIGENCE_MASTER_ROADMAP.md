# VETO Charts — Decision Intelligence build plan (V168)
Date: 2026-11-14. Base: V155 unified Charts RC at `86b99f0640ee2104e4d5d55d5a77e5c9c004a94e`.
**Status: ISOLATED DRAFT — NOT LIVE — NO PRODUCTION SIGNOFF.**

## Mission and first user
Professional independent intraday/swing crypto trader. One coherent journey:
**market/data freshness → personalized context → regime → falsifiable hypothesis →
challenge → risk preview → explicit paper-only proposal → owner-scoped forward
observation → separately measured outcome → decision memory.**
The tool may say NO TRADE. Neither AI nor positive backtests imply alpha or guarantee PnL.

## Critical isolation contract
- This work extends **consumer Charts**. Do not modify institutional Decision Command,
  its Supabase project, models, migrations, Memory schemas, or credentials.
- No changes to public domain, DNS, active Render, payments, entitlement or auth.
- Existing Work and release manager may be changing V155+ branches simultaneously.
  **No direct merge to main, V155, production, or the other agent's branch.**
  Rebase/cherry-pick only after comparing file-by-file and testing; do not rewrite
  already-published history.
- Preserve owner-scoped RPC/RLS and separate Charts Supabase. Do not broaden grants.
- HIP-3 and Binance observational data are **not order-authorized**. Rights to
  redistribute/stream third-party market data require legal/provider approval.
- Keep all paper results separate from synthetic illustrations, historical backtests,
  and live fills. No invented PnL or simulated revenue.
- Never reuse a research candidate as an order API payload.

## What is newly implemented in this isolated branch
1. `src/domain/veto-charts-v168-strategy-research.ts`
   - Deterministic, pure, no-I/O research-only candidates for
     `ADAPTIVE_TREND` and `CONFIRMED_BREAKOUT`, version `V168_RESEARCH_1`.
   - Same-venue/instrument receipt check, bounded staleness, UTC-aligned contiguous
     201+ daily and 60+ 4h **closed** bars. No look-ahead.
   - Conservative daily SMA200/SMA50 bullish regime gate; research trend recovery
     above EMA20 or 20-bar closed-candle breakout with ATR and volume confirmation.
   - 4h ATR14 cost-aware, hypothetical position **preview** with a 25% equity
     exposure ceiling and <=2% user risk input, excluding gaps/actual execution.
   - Fails closed with readable reason codes. Output explicitly has
     `authorizesPaperOrder:false`, `authorizesLiveOrder:false`,
     `independentEdgeValidated:false`, `modeledPnlUsd:null`.
2. `src/components/charts/veto-charts-v168-strategy-research.tsx` + scoped CSS:
   - RU/EN premium *opt-in research panel* in black/graphite with muted VETO red
     and green/amber statuses; no purple, no global theme rewrite.
   - Shows timestamps, instrument, reason, regime, observation and assumptions;
     never orders, profit claims or scores.
   - **Not yet mounted**: requires verified multi-timeframe source adapter and
     source/rights approval. No fictional live readouts.
3. `tests/veto-charts-v168-strategy-research.test.mjs`: deterministic
   future-bar, gap, stale, foreign instrument, insufficient-history, cost,
   candidate and NO_TRADE scenarios.

### Known research limitations
- `source.verifiedClosedBars` is an **upstream assertion**, not cryptographic proof:
  fetcher and server must independently authenticate payload, sequence, provenance,
  venue and commercial rights. This function alone must not be called a verified feed.
- Daily bar starts at UTC midnight; exchange-specific calendar rules need explicit
  adapters. Current scope BTC/ETH; perpetual research is observational only.
- ATR stop is a *model reference*, not an executable protective order. Preview
  does not account for funding, liquidation, spread dynamics, outages or gaps.
- EMA/SMA/ATR/Donchian numbers are preregisterable hypotheses, **not tested edge**.
- No persistent Strategy Registry, backtest, forward PnL or live signal in this PR.

## Program phases and release gates

### P0 — Inventory & verified foundation (ship gate, release manager)
- Compare latest independent Work branches/PRs and V155 exact head.
- Audit mobile/desktop scroll, source-selector routing, market timestamps,
  provider errors (403/429/451), market identity, auth/RLS and billing regressions.
- Fix source failover honesty, candle freshness, source attribution and
  no-phantom-data behavior. Do not claim a failure is HEALTHY.
- Produce immutable test receipt with SHA and real browser/Render checks.
**Acceptance:** no stale/source-conflicted candle can create a decision or paper fill;
all critical tests pass on the *same candidate SHA*. No access leakage across owners.

### P1 — Decision intelligence core (this branch's first slice)
- Implement source-bound, read-only multi-TF adapter to this research module.
  Exact canonical market IDs; never use Binance metrics on HIP-3 or vice versa.
- Introduce versioned Strategy Registry and switch between Research,
  Historical Backtest, OOS, Forward Paper, Independently Validated,
  and *separately* Live Eligible.
- Freeze per-candidate `decision_id`, strategy digest, input timestamps,
  parameters, fees, source receipt and all rejected hypotheses before outcomes.
- Attach existing V125/137 on-chart Decision Surface and V138 Risk Lens only
  after reconciling their scenario definitions with the new strategy receipts.
**Acceptance:** stable replay of identical closed input yields identical result;
future-bar, clock shift, gapped history, market switch and negative source tests pass.

### P2 — Trusted context / Morning Intelligence (no global feed spam)
- Verified events ingestion: economic calendar, official announcements,
  corporate events, crypto deriv context; timestamps, revisions and provenance.
- Separate observed fact, uncertain hypothesis and user-specific exposure.
- Source-bound `WHAT CHANGED SINCE LAST VISIT` for watchlist and positions.
- Rank by relevance to user's risk, not sensational headline count.
**Acceptance:** no fabricated sources, no unsupported impact claims, clear
`UNAVAILABLE` and `STALE`, source licensing and publication rights approved.

### P3 — Strategy proof & realistic Paper
- Independently reproduce baseline SMA200, Donchian 55/20, buy-and-hold and
  a *no-trade* benchmark on licensed time-series with transparent costs.
- Time-split walk-forward/OOS across BTC/ETH and regimes; preregister each
  candidate before forward deployment; parameter changes increment version.
- Risk Engine: instrument-specific slippage/spread/funding/margin,
  position concentration and stress; conservative halt-on-invalid-data.
- Add only selected qualified research protocols to server-side **PAPER**
  after independent source and security review. Preserve virtual fill provenance.
- Owner-bound Decision ID → Paper Run → Execution → Outcome ledger.
**Acceptance:** traceable real server paper observations, no historical
fabrication, no cross-user reads, no "validated" badges without signed proof.

### P4 — Decision Memory & Strategy Arena
- Realized/unrealized PnL, matched observation windows, fee/funding expenses,
  drawdown, exposure, profit factor and uncertainty as separate measures.
- Backtest, OOS, paper-forward and real PnL NEVER share a common misleading chart.
- Explain why a strategy was blocked and outcome of preregistered shadow
  no-trade benchmarks, without claiming hypothetical savings as money earned.
**Acceptance:** figures reconcile to durable owner-scoped ledger; empty/low-N
  intervals show `INSUFFICIENT EVIDENCE`, never fake zero or green profitability.

### P5 — User pilot and commercial launch gate
- 20–30 qualified independent traders in a controlled pilot:
  measure prep time, ignored risk warnings, actual data quality, 30-day retention,
  paid conversion and whether trade decisions follow their own protocol.
- Blind comparisons with their existing TradingView/CoinGlass/journal workflow.
- Review subscriptions economics, exchange-data rights, privacy and legal
  disclosures before public claims. Conduct focused mobile Fold/390/768/1440 QA.
**Acceptance:** measured improvement over baseline plus willingness to pay;
product launch and Live execution remain separately approved.

## Visual system / non-negotiable
- Black base #090a0b, graphite surfaces, subtle glass on panels only;
  preserve candle plot legibility and chart pan/zoom.
- VETO red (#da655b) as restrained brand accent; **no purple/violet skin**.
- Green ONLY for observed positive/eligible states, amber for WAIT, crimson for
  danger or stop. Don't use green to imply profit or validation.
- Localized RU/EN compact, real typography hierarchy, 44px touch targets on
  active buttons, overflow/scroll at mobile width, keyboard focus and reduced motion.
- Preserve existing V155 layout. No global landing/chart redesign.

## Operational handoff
1. Run: `node --experimental-strip-types --test tests/veto-charts-v168-strategy-research.test.mjs`
   and `npm run typecheck:charts && npm run typecheck` after checking out this branch.
2. Verify frontend renders with source-backed **real** 1D+4H payloads in isolated
   QA, with API failures and mobile viewport. Don't mount before this exists.
3. Compare with other Work branches; merge only approved disjoint slices.
4. Require independent review for data provenance, cross-account auth/RLS,
   fee assumptions, model bias and full browser tests.
5. Release manager controls branch cutover; keep active production unchanged.

**Do not label this as a completed AI trading system, profitable strategy,
production deploy, or verified live execution.**
