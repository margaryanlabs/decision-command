# VETO Charts V153 — Binance Futures Market Context
Date: 2026-11-13
Base: feat/charts-v152-binance-spot-usdm-20261113
Status: CODED, NOT QA-CERTIFIED, NOT DEPLOYED

## Why this exists
A Binance USDⓈ-M BTCUSDT chart is not a Hyperliquid BTC perpetual. The correct research context for Binance futures needs its own mark/index, funding, OI and order book source; it cannot display Hyperliquid numbers under a Binance contract.

## Scope
- Read-only, one Binance USDⓈ-M symbol at a time, only when the confirmed instrument is `BINANCE:USDM:<EXCHANGE_SYMBOL>`.
- Source-specific endpoints:
  - `GET https://fapi.binance.com/fapi/v1/premiumIndex?symbol=<SYMBOL>` — mark price, index price, Binance `lastFundingRate` (displayed rate), next funding time and observed source time
  - `GET https://fapi.binance.com/fapi/v1/openInterest?symbol=<SYMBOL>` — open interest in exchange-reported units, not USD notional
  - `GET https://fapi.binance.com/fapi/v1/depth?symbol=<SYMBOL>&limit=20` — 20-level limited snapshot, quote-denominated notional approximation, spread and imbalance; not an independently maintained live L2 stream
- Three independent receipts, each requiring source freshness (90s), numeric sanity and exact identity where Binance returns the identity. Depth is requested with an exact symbol but does not return the symbol; never share the result across keys or merge it with another venue.
- A failed or stale source is UNAVAILABLE. A partial result may display other surviving source observations without promoting the aggregate to a synchronous LIVE signal.
- On-demand only: network requests begin when the user expands the section. Bounded 45s polling, no hidden-tab refresh; abort after 10s, abort on unmount, no zombie retries.
- Reuses existing VETO graphite UI variables; no red/burgundy background or new global theme.

## Explicit limits
- No Paper Bot, orders, trading signals, strategy validation, source substitution, artificial fill estimation or OI trend inference.
- A REST order book snapshot does not include all orders, may miss RPI and may become stale; price * qty is a limited visible-depth approximation.
- `lastFundingRate` is a displayed rate on `premiumIndex`, not evidence of paid funding or a future guaranteed rate.
- OI raw value is **not** USD notional; normalization for differing contract types needs exchange rules and separate QA.
- Spot, HIP-3, and native Hyperliquid source and UX are unchanged.
- Still subject to `VITE_VETO_BINANCE_MARKET_DATA_APPROVED=false` default from V152. No public data redisplay until commercial rights approved.

## Source validation contract
- `premiumIndex` must return same symbol, positive finite mark/index, finite signed displayed rate, future next funding timestamp and a fresh exchange time.
- `openInterest` must return the same symbol, finite nonnegative open interest and a fresh exchange time.
- `depth` must return positive ordered bids/asks, an uncrossed book, a valid update ID and fresh transaction time. No zero-quantity or duplicated levels promoted.
- Provenance is separate for each field; local fetch completion is not substitute for exchange source time.
- No browser network request unless user opted into the panel and market-data gate is enabled.
- Do not label any state as LIVE from these three REST requests.

## QA before merge
1. `npm run test:charts-binance-context-v153`
2. `npm run test:charts-binance-v152`
3. `npm run test:charts-multiasset-v151`
4. `npm run typecheck:charts` and `npm run typecheck`
5. Existing Charts charts-source, freshness, replay, paper-owner-boundary and renderer tests.
6. On an authorized isolated preview only: browser test Binance USDⓈ-M BTCUSDT against real API, then switch to Spot BTCUSDT (panel must disappear) and to Hyperliquid BTC (unchanged).
7. Simulate 403, 451, 429, 5xx, offline, missing source time, >90s latency, stale source, wrong symbol, malformed book, browser focus storms, route/tab change during fetch, abort at 10s then successful next poll.
8. Visually review mobile 320/390/829px and desktop 1440px, both themes, accessible expand/collapse, keyboard focus, status and tooltip clarity.
9. Confirm no analytics or Paper flow can use V153 data as a validated strategy feature.
10. Check display, redistribution and attribution rights for the commercial website before setting the approval gate.

## Source docs
- https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data
