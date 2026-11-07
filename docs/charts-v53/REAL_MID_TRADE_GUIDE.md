# VETO Charts V53 — Observed Mid Price and Conditional Trade Literacy

Date: 2026-11-07. Stacked on V52 PR #728. No main/production merge,
new paid infrastructure or exchange order execution.

## Why the price looked frozen

The V18 header showed `AutoChartResult.latestPrice` — the last CLOSED
candle. A 4H interval cannot legitimately animate that number every
second, because the source deliberately excludes the unclosed candle.
False green/red animations on a frozen price would be misleading.

## Concrete implementation

- Add a separate **indicative mid** feed from official Hyperliquid Info API,
  `POST /info {"type":"allMids"}`. The API gives numeric quote strings,
  not guaranteed executable last trades or broker fills. Native perps use
  exact symbols; HyperCore Spot uses exact `@index`. Only a validated,
  exchange-verified instrument can start fetching mids.
- Poll one active instrument every 8 seconds while tab visible and online.
  Strict 6-second AbortController deadline and single-flight guard.
- **First quote** neutral. Next actual strictly positive verified mid
  increase animates green; actual decrease animates red; unchanged quote
  neutral. No animated interpolation, fake ticks or random prices.
- If the feed fails, quote is disabled, and original last CLOSED candle
  price remains with a distinct `Closed bar · not live` tag. Switching
  symbols, hiding the page, leaving Replay or losing connectivity aborts
  and clears the price. Last-closed candle source receipt remains intact.
- Isolate the mini-price React state inside `VetoLiveMidQuote`, preventing
  frequent quote updates from rerendering hundreds of SVG candles.
- A collapsed **How to use these conditions** trade literacy guide is in
  VETO NOW's analytical panel (not above the chart), with conditional
  bullish/bearish watch boundary from the existing causal scenario; exact
  **two future consecutive closes** rule; explicit stop/invalidation,
  cash loss budgeting, slippage, fees, and leverage. It never places orders,
  guesses a stop loss or calls a boundary a BUY/SELL signal.

## Tests

- Unit/contract tests: exact instrument and Spot identity, invalid or
  missing mid fail-closed, source/replay guard, independent price component,
  educational guide with transparent risk gate.
- Native Chromium 390/1440px: captured BTC OHLCV fixture, controlled
  allMids 2500 -> 2512.5 -> 2488, verifies green / red arrows and no
  candle count mutation; 503 quote failure returns to closed-candle
  non-live label; expand conditions and risk before taking any position.
- V11 first-fold, V52 real touch/canvas, V50/V51 reconnection,
  TypeScript, full privacy/security and AutoCharts gates remain required.

## Boundaries

This is indicative public exchange data polled periodically, NOT a
streamed exchange trade, guaranteed 8-second delivery, precise last-sale
execution or a personalized trading recommendation. A user can still lose
their entire trading capital especially with leverage. Production QA,
live-account and phone acceptance remain separately required.

API reference: https://hyperliquid.gitbook.io/Hyperliquid-docs/for-developers/api/info-endpoint

## Final isolated Render acceptance — 2026-11-07

- Preview: https://veto-charts-v10-review.onrender.com/?v=53
- Deploy `dep-dbnapubl550s73ema140`, commit `cbb0261afe34bfe74eee15ec3c733d39a6b8fcc2`: **LIVE** at 2026-11-07 04:47:44 UTC.
- The shared review source preserves concurrent Market Remembers V36 assets and its isolated `/market-remembers-v36/worlds/?cosmos=1` path; production is untouched.
- Native/whole-app TypeScript, 265 existing AutoCharts tests, security, privacy, V46–V53 source contracts, and built JS asset inspector PASS.
- Real Chromium multi-viewport V11: 360, 390, 768, 1440, 1920px PASS; separate mobile V46 and V52 touch PASS.
- New V53 Chromium 390px/1440px: actual mock exchange mid sequences **2500 neutral → 2512.5 GREEN ↗ → 2488 RED ↘**, HTTP 503 falls back to a distinctly labeled closed bar, original verified candlesticks unaffected, and the three-step risk guide opens through the ordinary pointer interaction inside `.v10-panel-scroll` in the real Overview sheet: **PASS**.
- Prior V50–V51 offline/reconnect and catalog identity browser regressions PASS.
- The original implementation placed the risk guide in the canvas column *behind* the mobile Overview dialog. Two visual builds correctly rejected it. The fix extracts `VetoChartsTradeGuide` into the scrollable real Overview dialog and passes precisely the existing `buildVetoNow` evidence snapshot. Tests now explicitly assert accessible placement.
- Browser probe `@@CHARTS_BROWSER_VERDICT PASS`; Render status LIVE. The separate full production gate remains **NOT_CERTIFIED**.

**What is not proven:** physical Samsung frame timing, permanent streaming mid quote, actual executable orders, or full production security/account rights. Indicative mid polling only refreshes when visible and online and is best-effort every 8 seconds.
