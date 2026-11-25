# Progress

| Stage | State | Evidence |
|---|---|---|
| 00 · Preview baseline | Public Chart and market data verified | Pages deployment `25ed6000-f69e-4511-bac8-79e02ff38d2c` at `c6563ee621b0f7e4605899b06020d8805eb1ad9a`. See acceptance and setup |
| 01 · Inventory | Source and existing QA mapped | Feature matrix, viewport findings, binary and SSR limitations, rejected branch assessment |
| 02 · Engine comparison | Renderer interaction and deep-history follow-up | Existing VETO SVG and two Canvas engines, common closed-candle snapshot, up to 3,000 bars for scrollback, shared viewport, plot selection and stepped Replay |
| 03–17 | Pending | Continue after Stage 02 candidate parity, benchmark and owner review |

Cloudflare is an isolated review project with automatic deployments disabled. Use its existing manual Git build and verify deployment commit metadata and immutable URL. The live application release SHA and production infrastructure are outside the review publication flow.

The deployed source revision is `d5b487b08c2bed272786b0e37179226f1f60011d` at [immutable deep-history preview](https://54302042.veto-chart-professional-review.pages.dev/veto-chart-engine-comparison?lang=ru&history=deep). See the final Stage 02 entry in [ACCEPTANCE.md](ACCEPTANCE.md) for browser proof and the remaining parity checks.

## Stage 02 follow-up — owner Fold report and scenario focus
- Cloudflare published `da284a9a3f422cd30aa437234f35e6f07e403600` at https://c213327b.veto-chart-professional-review.pages.dev/veto-chart-engine-comparison?lang=ru&history=deep. Responsive/theme repair compiled; newly extended browser assertions not yet executed.
- Comparison now calls the existing conditional scenario algorithm on the actual source-backed registry, restricts the exposed candidates to displayed evidence, shares selected trigger and opposing evidence across renderers, and removes active scenario UI when panned into history or Replay. No production Chart or source algorithm changed. Added source and browser regression cases; actual browser parity and physical Fold acceptance still pending. No engine chosen yet; editable drawings, native touch and linked charts remain open.

## Stage 02 follow-up — manual drawing parity subset
- Added shared session-only horizontal and trendline drawings using existing production DrawingHistory and exact observed close-time anchors. The reference SVG receives the existing ManualChartDrawing objects; Canvas adapters project them into native price lines / segments. Shared form supports editing anchor and price, delete, undo and redo. Replay suppresses manual drawings and restores them on return. No production storage or renderer changed.
- Added projection and browser regression cases. Browser tests have not yet run; Canvas native drag handles, additional drawing kinds, actual pixel parity, touch, linked charts and sustained workload remain open. This is a technical comparison proof, not the final drawing toolbar or a completed engine selection.
