# VETO Charts V60 — Clean / Smart / Pro display presets

**Source:** existing V59 audited chart shell; 7 November 2026.
**Purpose:** affordance and readability, not a new strategy or signal engine.

## UI and behavior
- The **original chart Layers icon** now opens an accessible compact mode picker.
  No extra first-fold row on a narrow Android screen.
- **Чистый / Clean:** the existing `clean` mode (only source candles,
  volumes, manual drawings and separate non-overlaid source receipts).
- **Smart (default):** existing `intelligence` mode with `levels` and
  `structure` enabled; V58 S/R clarity and V59 Market Map remain available
  on demand.
- **Pro:** existing `forensic` mode with verified chart overlays explicitly
  enabled: `levels, structure, trendlines, pivots, fibonacci, ema`. The
  underlying display objects are still verified against a closed candle
  snapshot; no new indicator data feeds or inferred futures are created.
- The advanced chart settings now show the same three choices, so there is
  no competing preset menu. Scenario Lab remains available in the existing
  separate Scenarios tab and on its original action.
- Clicking a visual preset clears *presentation-only* selected evidence and
  stale conditional focus, but **does not** change market, interval, OHLCV,
  viewport, saved user drawings or Replay.
- Existing persisted workspace mode uses the same `clean`, `intelligence`,
  `forensic` wire values. Old saved workspaces continue to hydrate.

## Release gates
- `npm run test:charts-display-v60`: exact mapping, source isolation, and
  mode selector contract.
- `npm run test:charts-display-browser-v60`: actual Chromium 390px & 1440px
  recorded Hyperliquid BTC/4H source; mode selection, observed candles and
  labels unchanged, persistence, Escape, advanced selector and mobile
  horizontal overflow checks.
- Preserve V46–V59 chart gates, isolated Market Remembers V38 quarantine,
  and VETO single-market source provenance.
- This is an isolated static Render review. It does **not** activate V57
  server Sentinel, Telegram notifications, automatic trades or production.

## Follow-up
For additional mobile polish validate real Android physical-device latency,
scroll and keyboard behavior beyond automated Chromium simulations.
