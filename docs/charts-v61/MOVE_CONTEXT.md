# VETO Charts V61 — MOVE CONTEXT, actual closed-candle inspection

Date: 2026-11-07. Stacked after V60 display presets.

## Purpose
The existing Candle X-Ray already shows OHLCV, RVOL20, wick percentages,
close location and time-stamped structure evidence. Don't invent more AI
signals or duplicate those features. Add the *missing historical context*:

1. **Selected candle range ÷ median range of 20 previous CLOSED candles**,
   with quiet descriptive buckets: >=1.50× expanded, <=0.70× compressed,
   otherwise typical. No pretend predicted volatility.
2. **Close relative to the previous 20 candle highs/lows**. Above the
   observed previous high, below the observed previous low or within the
   preceding range. Explicitly **not** a breakout confirmation or entry.
3. Mobile-readable rail showing historical low/high and the selected close
   location; cursor marker clamped visually while numeric measurement is not.
4. **Source/provenance footer:** actual candle plus strictly 20 earlier bars,
   same interval; no future data, order-flow delta, filled trades, funding,
   execution or price forecast. Historical Replay must be labeled.

## Safety and compatibility
- Exact existing Hyperliquid OHLCV & selected `closeTime`; selected candle
  must be READY and present in the current slice.
- Exactly 21 contiguous source bars (selected + 20 preceding) with a valid
  interval and prices. Reject incomplete history, timestamp discontinuity,
  negative volume, malformed or contradictory OHLCV.
- In the degenerate median-zero case, ratio and marker are WITHHELD (never
  Infinity or a fabricated score).
- Appending future candles after the selected time cannot affect results.
- UI only renders **inside the existing expanded Candle X-Ray**. Neither
  first-fold heights nor SVG OHLCV geometry nor chart mode or Watch state
  should change. Current V60 Clean/Smart/Pro persists separately.
- The existing X-Ray RVOL20 and A/B comparisons are unchanged.

## Test gates
- `npm run test:charts-candle-context-v61`: pure domain positive/negative
  and no-lookahead tests.
- `npm run test:charts-candle-context-browser-v61`: Chromium 390px and
  1440px; real fixture candle click; expanded X-Ray; readout matches exact
  candle; no hidden overlays on plot; geometry and first fold unchanged.
- All pre-V61 QA and existing Market Remembers quarantine preserved.

Review release is static UI only; Sentinel daemon not activated. Not a
production launch or trading automation.
