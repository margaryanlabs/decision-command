# VETO Charts V58 — Clarity First (2026-11-07)

## User problem from actual Android screenshot
ETH 4H market canvas displays S/R dashed levels, A/B anchors, BOS/SHIFT?,
future conditional price rail and a separate Hyperliquid MID. Without an
in-context explanation it is easy to mistake a source-dated candle close for
the current exchange midpoint, or a conditional boundary for an order target.

## Changes
- **Enhances existing VETO NOW**: the original source-backed summary and
  Overview action are preserved. No duplicate AI overview is introduced.
- A narrow, collapsible **S/R + help strip** between VETO NOW and the canvas:
  nearest support at or below last verified closed price, nearest resistance
  at or above it; each links to the original immutable evidence object and
  opens the existing VETO LENS. Missing proof means no active button.
- **Explicit legend** for support/resistance, MID versus last closed candle,
  candle comparison A/B versus user drawing anchors, BOS versus SHIFT?
  candidates, and dashed conditional markers. Explanation is available on tap;
  help content is collapsed by default.
- Optional condition only from the existing exact-slice Scenario Watch
  projection with two FUTURE CLOSED CANDLE confirmations, never a price target.
- Candle chart geometry stays untouched. Prioritize the last **visible CLOSED
  candle price badge** when distributing collision-aware S/R labels; never
  move any real price/line, and omit/shift text rather than overlap.
- Screen-reader labels on evidence include true observed price and guidance.
- Keep existing touch pan, pinch zoom, Replay, tabs, VETO MID, Lens and
  server-only Sentinel semantics intact.

## Source and safety
- S/R is derived only from source-verified Hyperliquid candleSnapshot
  objects matching exact symbol, timeframe and last-close revision.
  Require known anchor confirmation before the current available slice.
- No fictitious BID/ASK, no trade signals, predicted price targets,
  price-performance estimates or fabricated liquidity.
- MID from a separate live endpoint is never used as an OHLCV close or a
  structural confirmation. Historic replay is labeled as such.
- The V57 server monitor remains separate and its current production
  availability is **not** proven by this UI.

## Gates
- `npm run test:charts-clarity-v58` pure domain provenance and UI contracts.
- `npm run test:charts-clarity-browser-v58` interactive Playwright on
  Android 390px + desktop 1440px with pinned recorded Hyperliquid data.
- Existing V46–V57 checks remain mandatory. Full Render preview is not
  certified until exact SHA passes all configured QA steps.

### Next (separate PR)
Additional structure labels only after verified backtest of confusion and
mobile frame rate. No blanket heatmap or order-flow overlays on initial chart.
