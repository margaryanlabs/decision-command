# VETO AutoCharts — Web + Telegram plan

Status: PROPOSAL for cross-client integration, NOT an implemented API.
The existing first-pass analyzer is src/domain/auto-chart-analysis.ts.
The first web client is src/routes/_shell.charts.tsx.

## Product thesis

Build an explainable decision companion, not simply a wall of indicators.
Observed technical structure is NOT trade admission or reliable forecasting.

## One engine for both clients

- Inputs: provider, symbol, timeframe, complete OHLCV, source candle timestamps, fetch timestamp.
- Validate completed venue bars; do not invent gaps, future candles, confidence scores or market history.
- Output: evidence-backed price levels with pivot timestamps, trend, RSI, EMA, ATR, Fibonacci anchors and source staleness.
- Keep engine version and analysis time in every response. Use the same calculation contract on mobile and web.
- Move analysis behind a cacheable read-only server endpoint before user-scale Telegram release; do NOT duplicate the algorithm independently across clients.
- Future work: multi-timeframe consensus, volume/flow fusion, chart-pattern calibration, point-in-time replay, Regime Engine contradiction analysis.
- No chart result can directly authorize orders or bypass VETO Risk Gate.

## Proposed HTTP contract (NOT implemented)

GET /api/charts/analysis?symbol=BTC&interval=1h

Response fields: engineVersion, symbol, interval, source, observedAt,
calculatedAt, status READY/STALE/INSUFFICIENT/SOURCE_UNAVAILABLE,
levels (support/resistance, price, pivot timestamps and count),
indicators, source provenance, and permissionToTrade=false.

The endpoint must validate parameters, implement usage limits, coalesce
provider requests, and never expose secrets or privileged user data.

## Telegram product

1. Quick Lens: select BTC/ETH/SOL; chart + the nearest levels + data time.
2. Tap Why: show exact source pivots and confirmation counts, not just labels.
3. Scenario Cards: conditional breakout, rejection, WAIT and invalidation.
4. Share research: explicit user action to share a signed analysis snapshot
   into a chat or group with its source timestamp and a deep link.
5. Level Watch: alerts for confirmed CLOSED-bar reactions with spam limits.
6. Replay: move the information horizon without leaking future data.
7. Optional Paper Sandbox: simulated position with fees and risk assumptions.

Use supported Telegram Mini App fullscreen/viewport/share APIs. Respect
permissions and never assume read/write access to chats. Design for
small screens and accessibility, with conservative load on low-end devices.

## Monetization and scaling

Free: bounded charts and explainers. Paid: watchlists, verified alerts,
historical replay and multi-asset analyses. Digital services bought inside
Telegram Mini Apps must follow Telegram Stars policies.

Client-side provider polling works for a first UI, NOT for thousands of users.
Server-side cache, ingestion, source quality and subscription economics
are necessary before a production-scale rollout.

## What is NOT delivered in this PR

A shared server API, Telegram integration, Elliott-wave classifier, advanced
drawing tools, streaming provider ingestion and VETO trade admission
integration are subsequent work and should not be marketed as ready.
