# VETO Charts V62 — EFFORT × RANGE (source-backed observation)

7 November 2026. Stacked on V61 Candle X-Ray.

## User value
RVOL20 alone says volume changed. The V61 range ratio alone says price range changed. V62 joins **two already source-verifiable observed ratios** for the *same selected closed bar* and exposes a plain-language readout of their combination. Traders can see when volume and range differed without pretending to know whether big players were accumulating or where the next candle will close.

### Read-only metrics
- **RVOL20**: selected base-unit OHLCV volume / arithmetic mean of the **20 preceding** closed candle volumes.
- **Range ratio**: selected `high-low` / median of **20 preceding** closed candle `high-low` ranges (V61 methodology).
- Descriptive 3×3 classes (volume HIGH ≥1.5 / NORMAL / LOW ≤0.7; range EXPANDED ≥1.5 / TYPICAL / COMPRESSED ≤0.7), including examples such as **high volume + narrow observed range**. Not an absorption claim, no algorithmic signal and no predicted breakout.
- When the source is insufficient or baselines are zero/nonfinite, return null and render WITHHELD instead of plausible invented numbers.

## Architecture
- Uses exact selected `closeTime`, original Hyperliquid validated `Candle` structure and the explicit chart interval.
- `readV61CandleContext` enforces **21 contiguous valid bars**: selected + 20 prior, no future leakage. V62 checks volume baselines again and never divides by zero.
- View only under **expanded Candle X-Ray**, after V61 historical range receipt. Not a chart overlay, new toolbar, background websocket, trade permission, market mutation or V57 Sentinel activation.
- RU + EN descriptions, responsive narrow layout, reduced-motion-safe. Preserves V60 Clean/Smart/Pro selection, A/B comparison, chart touch and replay.

## Release gate
- `npm run test:charts-effort-v62` validates the domain, thresholds, invalid missing data, refusal of misleading inference and appended future observations.
- `npm run test:charts-effort-browser-v62` uses actual Chromium at 390 and 1440px. It independently recomputes both numerical results from recorded Hyperliquid BTC/4h fixture rather than trusting the UI itself. Confirms source close timestamp, hidden-before-inspection state, preserved SVG close price, no first-fold shift and no horizontal overflow.
- All existing V46–V61 tests and Market Remembers V38 quarantine remain in place.
- Keep draft and isolated Render review until exact SHA is verified. No production merge.
