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

## Stage 02 batched follow-up — no deployment until review batch
- Last confirmed deployment `3441a5076b59315320d596aae52d1e82cd7819a1` at https://eeffe4a6.veto-chart-professional-review.pages.dev/veto-chart-engine-comparison?lang=ru&history=deep passed 397 scoped tests and the TypeScript/build gates. Browser tests remain unexecuted.
- New unbuilt changes: explicit Canvas anchor-edit mode for Lightweight and KLine with observed candle index/price conversion, Escape/cancel, invalid anchor rejection, undo/redo, Replay guard and touch cancellation. It uses the existing drawing mutation rules, not a separate drawing store. It is tap-to-move, not native drag parity.
- Added optional read-only Lightweight reference pane following the primary observed timestamp and bar count, with shared drawings and selected evidence, no separate market request, and coalesced updates only when linking is enabled. This is one-way same-source synchronization; not the full multi-asset/multi-chart product.
- Added browser tests for mouse/touch editing, cancellation, shared range and annotations, including Fold-like emulation. Tests and TypeScript for this batch are not yet run. Physical Fold, pinch/pan parity, native drag, full drawing tool coverage and final engine selection remain open.
- Per owner instruction, accumulate related commits and publish one preview batch after agreement; do not trigger Pages on each commit. Production remains untouched.

## Stage 02 batched follow-up — pointer handles and gesture tests (not deployed)
- Shared Canvas anchor-handle layer for Lightweight Charts and KLineChart. Selected manual drawing anchors are projected by each renderer; pointer capture previews the handle during drag and commits only on valid release via existing drawing history. Cancellation, second touch, small taps, out-of-plot positions, and Replay do not intentionally commit edits. Original anchor order is retained; Lightweight sorts only a rendering copy. Form editing remains available to keyboard users.
- Browser cases now exercise mouse and CDP touch drag, touch cancellation, single undo, non-pan behavior and pinch/zoom on Fold-sized emulation. Reversed anchor projection regression added. These are authored checks, not executed results; the gesture implementation, compile, actual device behavior, overlay pixel alignment and performance remain unverified.
- No new Cloudflare deployment triggered. Production unchanged. Next batch gate: run existing checks and browser suite with real recorded candle snapshot, compare actual rendering and performance, then select architecture only after parity evidence. Do not treat these test components as final Chart workspace.

## Stage 02 consolidated build gate
- Pre-build source review: historical horizontal levels retain price geometry but suppress editable handles when their original candle has aged out; added a regression test. Escape cancels captured anchor drags. These changes are pending compile and browser verification.
- One consolidated Pages preview build is authorized after the batched edits; no production release or engine decision until browser acceptance. Scoped build does not replace full release checks.

## Stage 02 owner Fold review — candidate polishing batch (not deployed)
- Owner screenshots from immutable `a4c2dbae` demonstrate the reference SVG on unfolded Fold, with improved viewport fit and readable evidence rows. They do not verify the two Canvas engines, gestures, or the scenario workflow. Residual SVG label ordering and excessive toolbar height remain known defects.
- Leading candidate is Lightweight Charts, not a final engine decision. Added semantic S/R colors, native price-axis labels for selected/ opposing levels only, exact selected zone boundary lines, and removed trend series from price autoscale. Added compact accessible navigation commands. The evidence inspector now hides objects confirmed after the visible historical window, matching the plot guard. Scenario status distinguishes Replay, history and insufficient confirmed evidence. No new production analytics or data source introduced.
- Browser assertions updated for candidate controls, selection identity and historical evidence cutoff. New changes are not compiled or browser-verified. Do not claim zone shading, full production tool parity or Stage 03 completion. No new deployment in this batch; existing approved isolated preview remains available. Physical Fold acceptance and native Canvas browser verification remain required.

## Stage 03 layout preparation (parallel candidate; not gate acceptance)
- Begin opt-in actual terminal workspace at `/veto-charts?professional=1&lang=ru` only in standalone review builds, without replacing its existing VetoChartsCanvas or intelligence/market/drawing/decision components. Desktop rail gains bounded pointer/keyboard width adjustment; mobile <=900px retains existing sheet behavior. Closing the inspector uses preventScroll focus restoration. No production environment or renderer changed. This is a partial layout candidate, not visual redesign completion or Stage 02 acceptance.
- Added bounded geometry unit case and optional actual Chart browser checks `VETO_PROFESSIONAL_QA=1` for desktop resize, viewport preservation, Fold/mobile fallbacks and horizontal overflow. Still need compile, browser evidence, full visual acceptance and final engine decision. No Pages deployment in this batch.

## Stage 03 opt-in workspace — command surface (not deployed)
- The actual terminal's command bar in professional preview now exposes Clean/Smart/Pro directly via existing selectV60Mode, omitting the duplicate advanced mode selector only in this preview. Market, timeframe, drawing storage, access guards and renderer remain unchanged. Compact wrapping toolbar, quick drawing actions on desktop when advanced tools are closed, and 44px navigation targets on touch widths. Existing advanced tools and mobile secondary menu retain their handlers.
- Added optional workstation browser cases for all three modes, selected display mode, viewport preservation, no duplicate selector and 320/390px touch target geometry. These checks are authored, not executed. Neither Stage 02 nor Stage 03 is accepted yet. Existing immutable deployed preview is unchanged; batch before next Pages build.

## Stage 03 opt-in workspace — intelligence and scenario density (not deployed)
- Existing Intelligence panel receives scoped compact header, tab spacing, evidence-row emphasis and neutral surfaces. Existing Decision Cockpit remains a disclosure with explicit research-only authority. Selected scenario uses existing compact and expandable proof UI at all widths in professional preview; source evidence, condition, invalidation, history guards and callbacks unchanged. Removed internal V104 label only from the preview scenario readout. No new scenario algorithm, authorization or order behavior.
- Added browser cases for inspector tabs, scenario disclosure when a verified fixture case is available, and the trade-authorized=false invariant. If the fixture supplies no case, scenario interaction is explicitly NOT EXERCISED. No browser or full compile results yet. Next action: validate the accumulated batch before any further visual expansion. No new Pages deployment; production untouched.
