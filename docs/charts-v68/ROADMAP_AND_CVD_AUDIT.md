# VETO Charts V68 — Observed CVD / no Supabase

Parent: V67 PR #743; this change is stacked and intentionally independent of Supabase, authentication, payment, Sentinel storage and production.

## What is implemented in V68

- Strictly observational **signed executed quote-notional** (BUY prints minus SELL prints) from the existing Hyperliquid public `trades` WebSocket.
- The stream accepts only matching market, authenticated venue framing already present in V54, non-snapshot, timestamp-validated trades; observed IDs are de-duplicated before session counting.
- V68 adds an **uninterrupted-browser-session** accumulator, separate from the existing 60-second trade buckets. It resets on disconnect, hidden tab and offline transitions. It is not backfilled, historical or exchange-wide CVD.
- In the existing VETO LIVE Flow view, show signed CVD, observed buys, sells, trade count and receipt-time session length. Missing or stale data is withheld. The card stays below the chart.
- The pure `deriveObservedSessionCvd` function cannot grant trade authority or become historical Replay evidence. The Decision Engine, VETO Intelligence research records, Market Memory and price/scenario algorithms remain unchanged.
- No new external paid APIs, auth, database schema, server secret or host required.

## Detailed audit of the previously requested V67–V74 roadmap

| Earlier requested stage | Confirmed from GitHub as of 8 Nov 2026 | Status |
|---|---|---|
| V67 baseline, first screen, Android UX | V63–V65 mobile work and V66 separated preview/strict QA; PRs remain stacked draft | Implemented in code; final acceptance missing |
| V68 VETO Lens 2.0 | V63/V65 evidence explanation and mobile reader; not all product-copy and benchmark proof independently checked | Partial |
| V69 Decision Layer | VETO NOW, scenarios, read-only V56 pipeline chain present; not a complete decision-facing derivatives fusion layer | Partial |
| V70 Market Memory | Local context and server receipt code exists, but Supabase is paused; do not activate private writes | Blocked on infrastructure |
| V71 Time Machine | Closed-candle no-lookahead Replay exists; historical OI/funding and CVD recordings do not | Partial |
| V72 Liquidity & Watch | V54–V57 trade/L2/Sentinel and V67 OI/funding adapters; no verified full multi-venue history | Partial |
| V73 Evidence Benchmark | Core research/testing exists but fully reproducible comparative product evidence report not verified | Unfinished |
| V74 polish and release candidate | Preview may be READY; Chromium system dependencies and physical Android release gates not certified | Unfinished |

New actual PR numbering is separate from earlier roadmap naming: V68 in this branch addresses observed CVD, NOT completion of all milestones.

## Safety and production boundaries

- CVD counts market executions **received while the page is open**; a WebSocket gap invalidates continuity. It must not be used as a complete market CVD or a prediction accuracy claim.
- A large positive delta does not prove price will rise. Do not produce BUY/SELL or capital allocation instructions from this data alone.
- Trade classification is the public feed's reported aggressor side; it is not a full participant identity or a complete multi-venue record.
- Replay disables the live strip; no future/live session data is mixed with historical charts.
- The existing V67 Binance/Bybit API opt-in remains disabled pending license evaluation.
- No production deployment or migration authorized by this slice.
- No claim of full QA PASS until the exact branch SHA passes strict TypeScript, native Node and Playwright browser suites.

## Acceptance gates for Codex or CI

```sh
npm run test:charts-derivatives-v67
npm run test:charts-observed-cvd-v68
npm run typecheck:charts
npm run typecheck
npm run build:charts-render
# On Ubuntu runner with Chromium system dependencies installed:
npm run qa:charts:review-browser
npm run qa:charts:production
```

At 390px and 1440px: navigate VETO LIVE → Flow, inject duplicate non-snapshot and snapshot trades, verify exact signed quote delta, reset on offline and unchanged candle count. Validate physical Android touch separately.

## Next genuinely independent work

1. Pure-functional deterministic backtest harness for **closed-candle** S/R reaction vs baseline with walk-forward holdout and documented definitions; no Supabase or paid data needed.
2. UX consolidation: human-readable VETO Lens, clear invalidations and data-freshness affordances.
3. Optional read-only V68 CVD receipt in V56 Decision Evidence Chain (evidence, not risk/authority).
4. Live multi-venue OI only after written rights confirmation and tests; historic OI capture only after reliable storage is approved.
