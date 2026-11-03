# VETO Charts V10 — implementation and review

Status: isolated feature branch; production and main untouched. This is the actual Charts React workspace, shared by `/charts` and `/veto-charts`. The separate CDN review entry mounts those same components and engines; it does not reimplement analysis in HTML.

## Phase 0: verified base

Base: `234c6db916033670c05445cb9da1f7ce5ee6b96a`, branch `feat/veto-charts-v9-1-mobile-workspace-20261102` (PR #702). GitHub comparison confirmed **88 commits ahead, zero behind** the AutoCharts foundation. No merges or cherry-picks were necessary. All PRs below were open drafts at audit time.

| PR | Work inherited | Base |
| --- | --- | --- |
| #690 | Closed-candle engine, indicators, confirmed pivot clusters | main |
| #694 | Monolith chart experience and evidence export | #690 branch |
| #695 | Evidence Assistant, conditional scenarios, local memory | #694 branch |
| #696 | BTC/ETH/SOL Market Radar | #695 branch |
| #697 | Independently reconstructed Decision Delta | #696 branch |
| #698 | Forward-only local Scenario Watch | #697 branch |
| #699 | Explainable trendlines, delayed swings and BOS/shift candidates | #698 branch |
| #700 | Evidence-grounded structure questions | #699 branch |
| #701 | Compact information architecture | #700 branch |
| #702 | Mobile command dock | #701 branch |

The old `/v9-1/` Render page returned HTTP 200 through the configured environment proxy. It is a separate HTML implementation and was not used as evidence that React worked. Direct git clone lacked credentials; the connected GitHub API supplied the pinned source. 1,552 local files were verified against their Git blob hashes, including all frontend sources, Charts tests and build configuration. Unrelated worker/service sources were not changed. Published commits use the real remote commit as parent, preserving all repository history.

### Audit matrix

| Area | V9.1 at audit | V10 result |
| --- | --- | --- |
| Closed OHLCV, EMA, RSI, ATR, clustering | Works; minimum contiguous history and freshness guards exist | Preserved; added timeframe-duration validation and exact cluster anchors |
| Fibonacci | Partial: used the last 90 bars' absolute extremes, including unconfirmed endpoints | Latest alternating confirmed swing pair; explicit confirmation evidence |
| Structure | Partial: historical thresholds depended on end-of-window ATR | ATR/tolerance evaluated at each historical bar; timestamp-based trendline IDs |
| Replay | Works as prefix reconstruction; malformed-cursor test had a future-data expectation | Preserved; immutable fetched snapshot during active replay; early windows honestly INSUFFICIENT |
| React SVG and mobile | Partial: fixed 1440 viewBox in actual React source | Width-aware geometry, native mobile chart, pointer/touch gestures, OHLCV crosshair |
| Object model and inspector | Partial, separate level/line selections | One typed registry for chart, inspector, scenarios and assistant |
| User drawings | Absent | Independent horizontal/anchored lines, edit/delete, Undo/Redo, local per-market storage |
| Ask VETO | Limited rule-based assistant | Preserved and labelled; exact selected-object evidence and typed tool/action layer |
| General LLM | Absent | Still disconnected; server-only provider port prepared, no credentials or public endpoint |
| Scenario Watch | Works locally in the active market context | Preserved; stays mounted across panel tabs; no server/push claims |
| Radar / Delta / Memory | Works locally, with defects in Radar status and assistant Russian intent | Preserved; defects fixed; top-level workspace navigation |
| Application routes | `/charts` still showed foundation; `/veto-charts` showed V9.1 | Both use the same V10 React component |
| Existing Charts tests | 46/49 pass | All original tests pass, plus V10 integrity tests |
| Complete application typecheck | Blocked by existing route registry / auth search types | Charts strict typecheck passes; general auth type blocker documented separately |
| Production, research DB, payments, calibration | Out of scope | Unchanged |

## Visual architecture and selection

Three variants were rendered from the same actual React workspace and identical **explicit QA fixtures**, not three separate products:

| Variant | Evidence position | Decision |
| --- | --- | --- |
| A — persistent inspector | 360px right rail; roughly 75% canvas at 1440px | Selected: stable spatial context, last candles remain visible, direct object-to-evidence path |
| B — floating inspector | Overlay on full-width canvas | Rejected: covers the most recent candles and price area during inspection |
| C — research split | 480px right rail | Rejected as default: reduces the market canvas to roughly two thirds of the screen; long research belongs in its own workspace |

See `screenshots/variant-*.png`. Desktop uses a command bar, market canvas, contextual inspector and collapsible timeline. Phones use native chart geometry plus an analysis panel with an explicit return action and a five-item dock. Safe areas, reduced motion, tab keyboard navigation, chart keyboard controls and input-focus dock behaviour are included. Russian is the first-use Charts default; existing locale choices and the shared English/Russian architecture remain in use.

The palette uses `#080A0D`, `#161B22`, `#FF6048`, `#33B89D`, `#E1AA59`. Coral is a UI/brand accent. Negative candles use muted rose, not the brand accent. The official `/veto-mark.svg` is retained.

### Chart engine decision

| Criterion | Retained SVG | Lightweight Charts alternative |
| --- | --- | --- |
| Current workload | At most 240 bars; bounded objects | Good candidate for much larger windows; no need demonstrated at this size |
| Complex evidence overlays | Same coordinates and accessible DOM selection | Would require primitives/plugins and a new hit-testing/evidence bridge |
| Touch | Implemented and tested with native CDP touch events | Built-in pinch/scroll options are available |
| Accessibility | Keyboard-focusable objects and inspectable DOM | Would require complementary accessible object controls |
| Replay/testing | Existing deterministic engine remains independent of renderer | Replacing the renderer would not remove the need to test analysis/replay |
| Migration risk | Contained changes in existing Charts workspace | Extra dependency and regression surface without a measured performance blocker |

Decision: retain SVG for V10. The comparison is an engineering assessment for this bounded dataset, not a universal performance benchmark. Primary references: [HandleScaleOptions](https://tradingview.github.io/lightweight-charts/docs/api/interfaces/HandleScaleOptions), [official project](https://github.com/tradingview/lightweight-charts). Reconsider only after a representative larger-window benchmark.

## Shared architecture

- `auto-chart-analysis.ts`: validates closed, correctly timed contiguous candles; computes existing indicators, exact pivot clusters and confirmed-swing Fibonacci.
- `veto-charts-structure.ts`: delayed swing labels, bounded two-anchor lines, per-bar breaches and BOS/shift candidates.
- `veto-charts-workspace.ts`: typed `ChartIntelligenceObject`, stable time-based IDs, evidence candles, as-of and confirmation times, algorithm version, current state, validity/invalidation, display-priority factors; scenario and manual-history models.
- `veto-charts-tools.ts`: allowlisted data tools and context-bound UI actions; no code execution or order tools. Invalid, future and stale actions are rejected.
- `veto-charts-canvas.tsx`: one coordinate system for candles, overlays, user drawings and crosshair; responsive viewBox, wheel zoom, drag pan, pinch, keyboard controls and relative volume.
- `veto-charts-intelligence-panel.tsx` / `veto-charts-evidence.tsx`: Overview, Structure, Scenarios, Evidence and Ask VETO; existing Radar/Delta/Memory are reached through workspace navigation.
- `veto-charts-ai.server.ts`: unconnected server-only provider port. It rebuilds data on the server, validates tool calls, limits rounds and returns UI action suggestions. No HTTP endpoint or provider key is exposed. Provider text is a draft requiring further production grounding validation.

Intelligence displays at most four automatic objects; Forensic exposes a bounded larger set. Priority combines recency, number of confirmed anchors, structural significance, price proximity and data quality. It is **not** an outcome probability. Manual drawings have their own schema, origin and storage key and never enter the algorithm's object registry.

Selecting an object dims secondary overlays and opens Evidence, with exact anchors and confirmation candles. Formation-time replay and Ask VETO operate on that same object. Conditional scenario overlays use a separate warning-coloured `IF` annotation and never draw future price paths. The three scenario categories have conditions, consecutive-close confirmation, invalidation/reset, a 12-closed-bar review horizon, computation time/version and an explicitly unverified historical outcome. The horizon is an observation parameter, not calibrated performance.

### Preserved functions

Hyperliquid OHLCV; BTC/ETH/SOL and 5m/15m/1h/4h/1d; closed-candle validation and gap handling; EMA20/50, Wilder RSI14 and the existing simple mean of 14 true ranges; confirmed support/resistance; Fibonacci (corrected anchors); swing labels, explainable trendlines, BOS and shift candidates; Market Radar; Decision Delta; local Scenario Watch; local observation save/remove; Evidence Assistant; focus mode; JSON copy/download; Russian/English; historical reconstruction.

## Data and scientific boundaries

- The prominent price is **last closed candle price**, never a purported live quote.
- Hyperliquid's supplied instrument is labelled `BTC/USD · PERP` (likewise ETH/SOL). The UI does not relabel it as a Binance BTC/USDT spot instrument.
- READY requires enough recent, validated contiguous bars; STALE/INSUFFICIENT/SOURCE_ERROR are explicit. Source errors do not substitute generated history.
- Every replay calculation uses a frozen observed candle sequence truncated at the cursor. Live refresh cannot advance an active historical cursor through a rolling source window.
- Historical observations and scenarios are reconstructed computations, not previously saved forecasts or scored research outcomes.
- Scenario Watch checks only the current market while the page is open. It has no server scheduler or push delivery.
- Saved observations and drawings are local to this browser. Storage failures are visible. Corrupt stored market records are filtered.
- No liquidity/order-book claims, forecast odds, win rates, orders, subscriptions, real trading access, database writes or calibration changes were introduced.

## QA and delivery

See `QA.md` and `browser-results.json` for exact commands and outcomes. Product-data tests use generated fixtures only inside tests/request interception. Fixture screenshots are labelled `QA FIXTURE · NOT MARKET DATA`. The recorded Hyperliquid JSON in this documentation is an observed public API response for reproducible visual QA; the product does not load it as a fallback.

The CDN review build mounts the real React components and passed its own strict typecheck, Charts tests and Vite production compilation. It is a client-only review entry: authentication, the complete shell, general backend services and an LLM are not certified by that preview. The full application also compiles through Vite client/SSR bundling, while the official `npm run build` remains gated by pre-existing auth search-parameter type errors outside Charts. Keep the PR draft until that application gate and physical-device QA are resolved.
