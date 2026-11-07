# VETO Charts V52 — Android gestures, unobtrusive focus, coin marks and first-glance market context

Date: 2026-11-07. Stacked on V51 PR #727.
Source: supplied Samsung Android screenshot of VETO Charts, with the white rectangle around the focused SVG chart, dense price badge cluster, slow touch and hard-to-read market state.

## Root causes found in actual V51 source

1. A global keyboard-visible focus rule plus `veto-terminal-v25.css` outlined the entire `.v10-chart` SVG. Android WebView may report focus-visible after a touch; this caused the distracting white frame.
2. Horizontal drag was accepted only when `abs(dx) > abs(dy)`. Diagonal thumb swipes with slightly more vertical movement failed to pan. Evidence `<g>` objects stopped pointerdown propagation, preventing a drag beginning over a drawn level from becoming a normal pan.
3. Market picker rendered the first character of a currency, not a logo, even for BTC, ETH, SOL and most well-known tokens.
4. VETO NOW market conditions existed below the large chart; there was no readable market orientation in the first viewport.

## Actual changes

- SVG focus distinguishes touch versus hardware keyboard. Tap-induced focus no longer outlines the whole candle plot; keyboard arrow/A controls and focus affordances remain.
- Any genuine horizontal movement of >=3px during a swipe can pan, including a diagonal one; drag starts can originate on an evidence line, while a stationary object tap still selects its proof. Existing requestAnimationFrame viewport coalescing, pinch anchor, closed-candle timestamp and bounded historical navigation remain.
- Market chooser and all its visible search rows render symbol-matched CC0 cryptocurrency icons requested on demand from the public `cryptocurrency-color` Iconify set (483 listed icons at reference time). Unknown, ambiguous, unavailable or brand-new Hyperliquid listings retain a neutral, accurate ticker fallback. Do not claim that 483 static logos represent **all 529+ currently listed coins** or invent logos for new assets. External icon request is lazy; `no-referrer`, with onError fallback.
- A compact pre-chart `VETO / NOW` strip shows observed direction, verified last close and price change, and the nearest conditional boundary with distance. The 'Explain' button opens existing evidence-based research. `buildVetoNow` protects stale/replay snapshots; no synthetic trade advice.

## QA

- `tests/veto-charts-v52-mobile-touch.test.mjs` source/UX contracts protect focus, diagonal/over-object drag, honest logos and factual market summary.
- `tests/veto-charts-v52-touch-browser.mjs` runs real Chromium at 390 and 1440px, pinned Hyperliquid BTC OHLCV, mock logo requests, a 404 logo fallback, actual Chrome DevTools touchscreen swipe, pointer/keyboard focus, and candle count preservation.
- Release `qa:charts:production` requires both V52 suites in addition to V50/V51 market trust/recovery acceptance.
- Full Render visual QA, Android device inspection and production security remain distinct. No main merge, server alerting, paid DB, trades or migrations.

## Open questions

- This iteration improves the existing bounded time-axis pan and pinch. Independent free vertical price-axis scrolling and inertial transforms comparable to TradingView require a separate deliberate renderer/viewport model pass; do not claim full parity.
- Real Coin logos depend on a public icon service. Before production evaluate vendoring and licensing/availability to avoid reliance on an external CDN; source market availability is unchanged.
