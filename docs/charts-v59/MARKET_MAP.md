# VETO Charts V59 — Market Map: structure with proof, conditions without orders

Date: 2026-11-07. Stacked above V58 Clarity First. Review-only.

## UI contract
V58's compact 23px first-fold S/R rail remains unchanged. Open **Пояснения**
to read the V59 Market Map, built exclusively from the already analyzed
closed-bar snapshot. No extra permanent section, heatmap, background worker or
chart overlay. The map shows:
- Most recent *confirmed* swing high and low (HH, LH, HL, LL, EH, EL),
  including their true source prices, not interpreted trend promises.
- Latest source-backed BOS or the explicitly nonfinal SHIFT? candidate, with
  a direct VETO LENS proof action.
- **Two separate CONDITIONAL price cases** if and only if the existing engine
  has source-backed boundaries for both: two future completed candles **above
  resistance** versus **below support**. Unavailable cases stay disabled.
  No made-up target, stop loss, probability, order or P&L.
- A clear statement that a level touch is *not* a confirmed event.

## Provenance and causality gates
- Data source: Hyperliquid candleSnapshot for exact symbol + timeframe and
  as-of candle revision; never Hyperliquid live MID as OHLCV.
- Market Map rejects stale/missing/insufficient snapshots.
- Swing labels need three actual closed confirmation bars after pivot.
- BOS/SHIFT? requires an actual dated source event *and* matching intelligence
  registry entry; SHIFT? remains a candidate only.
- Scenario must have exact current `chartSliceKey`, same zone object,
  two future closed-bar confirmation rule and exact trigger price. Invalid
  cross-symbol, wrong-direction and stale hypotheses are withheld.
- Replay is labeled HISTORICAL_RECONSTRUCTION, not retroactive live signals.

## Release gates
- `npm run test:charts-market-map-v59` pure domain negative/positive tests.
- `npm run test:charts-market-map-browser-v59` Chromium 390px + 1440px.
  Guide hidden by default; proof/scenario actions; chart candle identity
  unchanged; last-close price unaffected; mobile chart first fold <350px.
- All older V46–V58 tests, market-explorer, and isolated Market Remembers
  review safeguards remain in the shared Render pipeline.
- Do not claim a working production Sentinel daemon or trade authorization
  from the existence of static user interface.
