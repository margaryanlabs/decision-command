# VETO Charts V74 — Auto Trade Studio (PRIVATE)

## Location in the existing project
Based on V73 `feature/veto-charts-v73-production-auth-telegram-20261108`.
In the VETO Charts header, the `AUTO TRADE` action opens `/veto-auto-trade`.
The exact same URL works in the isolated `review/charts` app.

- `src/components/charts/veto-autotrade-experience.tsx`: interactive UI
- `src/components/charts/veto-autotrade.css`: responsive styling
- `src/domain/veto-autotrade-private.ts`: deterministic historical scenario logic
- `src/routes/veto-auto-trade.tsx`: full-app private preview route
- `review/charts/main.tsx`: isolated review route
- `tests/veto-autotrade-v74.test.mjs`: model/source/navigation tests

## Feature status / boundaries
The user can choose BTC/ETH/SOL, arbitrary virtual USD balance ($1 to $1 trillion),
Conservative / Balanced / Aggressive notional settings and four illustrative
hypothesis filters (H01–H04). The visual studio provides closed 5-minute
candlesticks, trade markers, event playback, equity curve, win rate, modeled
drawdown, trade ledger, and an explanation panel.

Public Hyperliquid OHLC is used **only** when validation and fetching succeed.
If no verified history arrives, the app visibly displays
`SYNTHETIC SAMPLE`. Never label that sample LIVE or observed.

**CRITICAL:** This is deliberately ex-post. On each completed candle, trade
direction is chosen from its already-known open/close. Every seventh qualifying
event is a deliberately contrarian counterexample to illustrate modeled
loss. The result is **not** forward paper, live execution, a verified VETO
hypothesis, evidence of predictive advantage, or trading performance.
`generatedAt` is the actual replay-generation timestamp and is kept
separate from historical candle times.

The Real Trading tile is disabled (Coming Soon). No exchange keys, orders,
withdrawals, or server ledger writes exist in this V74 preview.

The browser playback stops when the tab is closed. **Background server trading
is NOT part of V74 UI**. The distinct experimental backend at PR #752
has not been connected, merged, or deployed. Do not claim a durable
background agent exists.

## Build / QA
- `npm ci`
- `npm run typecheck:charts`
- `node --experimental-strip-types --test tests/veto-autotrade-v74.test.mjs`
- `npm run build:charts-review`
- `npm run dev -- --config review/charts/vite.config.ts`
- Open `http://127.0.0.1:4310/veto-auto-trade`, test 390px mobile and 1440px desktop.
- No public Vercel/Render deployment or merge until explicitly requested.

Checks to perform: market changes, mode/hypothesis changes, custom starting
balance, replay START/PAUSE/RESET, replay speed, error/empty/offline states,
keyboard navigation, reduced-motion setting, Android overflow and physical
device touch. CI and runtime review should be treated as pending unless
their successful logs are available.
