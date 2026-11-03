# VETO Charts V10 — Hybrid Intelligence Workspace

V10 extends Decision Command's accumulated Charts code. Both `/charts` (inside the existing authenticated shell) and `/veto-charts` (public workspace) mount `VetoChartsExperience`. No production deploy or main update is part of this change.

## Base and dependency audit

Base: `feat/veto-charts-v9-1-mobile-workspace-20261102`, commit `234c6db916033670c05445cb9da1f7ce5ee6b96a`.

GitHub's commit comparison from foundation `f8250f50` to V9.1 reported **88 commits ahead, zero behind**. It contains each head below in order. No branch merging or cherry-picking was necessary. PRs were all open drafts when audited on 2026-11-03.

| PR | Scope | Accumulated head |
| --- | --- | --- |
| #690 | AutoCharts foundation | `f8250f50` |
| #694 | Monolith/chart experience | `fe577726` |
| #695 | Intelligence | `0edb888b` |
| #696 | Radar | `50c94d28` |
| #697 | Decision Delta | `62d05365` |
| #698 | Scenario Watch | `89d05167` |
| #699 | Structure/evidence | `086fa407` |
| #700 | Evidence chat | `1eed7fe6` |
| #701 | V9 architecture | `437642e1` |
| #702 | V9.1 mobile dock | `234c6db9` |

The independent Render `/v9-1/` URL returned HTTP 200. Its static implementation remains unchanged. History also contains mobile SVG changes followed by explicit reverts; V9.1 actually retained a desktop 1440-unit SVG and mobile minimum width. The before screenshots show this, irrespective of earlier PR descriptions.

### Starting matrix

| Capability | Starting state | V10 treatment |
| --- | --- | --- |
| Hyperliquid BTC/ETH/SOL OHLCV | Working, closed bars; stale clock frozen at fetch | Preserved; periodic readiness clock and cancellable 15s requests |
| Two Charts routes | Partial: different implementations | One shared workspace |
| Desktop chart | Working | Same SVG approach, shared coordinate transform |
| Phone chart | Partial: desktop width/horizontal overflow | Measured native SVG geometry, contextual sheet and five-way dock |
| Zoom/pan/pinch | Count presets only; pan/pinch absent | Buttons, keyboard, Ctrl/Alt-wheel, horizontal pointer pan, two-pointer pinch |
| Levels/trendlines/BOS | Working calculations, fragmented selection | Canonical evidence objects and selected anchors |
| Fibonacci | Partial: raw 90-bar extrema could be unconfirmed | Two confirmed alternating swings only |
| Point-in-time Replay | Partial: prefix guard existed; ordering/freshness/context gaps | Sorted closed-bar window, frozen replay dataset, shared recomputation |
| Manual drawings | Absent | Separate user level/trendline store, edit, delete, Undo/Redo |
| Ask VETO | Limited rule parser, one RU parsing defect | Tool registry, canonical citations, typed guarded actions, honest fallback |
| Real LLM | Blocked: no connected provider | Server-only integration seam; no simulated LLM |
| Scenario Watch | Working locally | Preserved with live-only creation/evaluation guards |
| Scenario outcomes | Absent | No outcome/accuracy claims; conditional schema and explicit abstention |
| Market Memory | Browser-local | Same storage key preserved and validated |
| Server hypothesis ledger/push | Absent | Explicit P2; no mock server state |
| Channels/FVG/order-book liquidity | No verified algorithm/source | P2; not drawn |
| Existing Charts tests | 46/49 passed | Three original defects corrected; expanded suite |

## Architecture

`analyzeAutoChart` → `analyzeChartStructure` → `buildChartIntelligence` is the calculation pipeline. Every calculation is fed only the closed candles in the current point-in-time slice. The canonical object adapter supplies stable asset/timeframe/time-based IDs, exact cluster members, confirmation times, source, algorithm version/parameters, candle references, states, invalidation rules and deterministic display salience.

Canvas, Structure, Inspector, scenario evidence and assistant citations resolve the same IDs. User drawings are stored separately with `origin: USER`; nothing promotes them into algorithmic evidence. A single chart transform handles candles and all overlays when the viewport changes.

Clean hides automatic entities. Intelligence shows at most four enabled entities, with an explicitly selected entity taking precedence. Forensic exposes all enabled entities. Selecting a hidden object enables its layer. An explicitly enabled Fibonacci group is made visible without clearing other layer settings. Display salience combines recency, anchor count, structural importance, price distance and data quality; it is never a financial probability.

The top price is **the latest closed candle**, not a streaming quote. The actual feed is a **Hyperliquid perpetual priced in USD**, not a BTC/USDT spot instrument. No relabelling to USDT was introduced to satisfy an inaccurate acceptance label.

Replay freezes the observed dataset on entry so refreshes cannot shift its cursor. Every step reconstructs analysis, objects, scenarios and assistant context from its prefix. The earliest portion of the captured window may be INSUFFICIENT until 60 bars exist (Structure requires 65); it is never backfilled with future structure. Historical event labels are reconstructions, not earlier issued forecasts.

BOS now uses ATR/tolerance available at each event, rather than final-window ATR. Trendline breach ATR is frozen when the second anchor confirms. Swing equality uses the confirmation prefix. Fibonacci anchors require three right-hand closed bars. Exact cluster membership replaces approximate Inspector touch inference.

Conditional chart annotations are violet dashed IF boundaries with a two-close criterion and 12-bar review horizon; they never draw future prices or outcome probabilities.

Local watch evaluation is unchanged: only the selected live asset/timeframe, while the page is open; no evaluation in Replay and no background push claim. New scenario records are conditional reconstructions with horizon, boundary evidence, invalidation, calculation version and `historicalOutcome: null`. Their future lifecycle is not represented as an observed result.

### Assistant boundary

`chart-analyst-tools.ts` defines market slice, structure, evidence, state comparison, BOS, scenarios, Replay, highlighting, layers and timeframe-comparison tools. The latter explicitly abstains without a second verified timeframe. Replies use Conclusion → Evidence → Limitations → available typed action. Old actions are disabled after context changes, while reply metadata retains its original slice.

`chart-ai.server.ts` is a server-only, authenticated-context integration seam. It resolves context on the server, caps tool calls, allowlists tool names and reports `PROVIDER_NOT_CONNECTED`. It does not expose an endpoint or API key and does not imply that an LLM provider is live. There is no eval, arbitrary code, arbitrary URL tool or trading action.

## Visual decision and chart engine

Three actual React layouts are retained for comparison through `?layout=rail`, `?layout=dock`, and `?layout=minimal`. Screenshots use the same captured source and component.

| Variant | Observation | Decision |
| --- | --- | --- |
| Rail | Evidence stays beside the selected construction; canvas retains stable desktop geometry | **Selected default** |
| Dock | Wide chart, but analysis requires more vertical travel and recreates the former panel-wall problem | Review comparison only |
| Minimal | Maximum canvas width; evidence discovery requires an extra opening action | Focus option, not the default |

Phone layout uses a measured canvas and an overlay analysis sheet. It retains the chart viewport, layers and selected object. Safe-area dock, keyboard focus return, keyboard-hidden dock, reduced motion and tab arrow-key navigation are included.

| Criterion | Existing SVG, retained for V10 | Lightweight Charts alternative |
| --- | --- | --- |
| Workload | Bounded to 240 bars; no replacement needed to finish V10 | Canvas is a credible candidate for larger histories; no comparative benchmark claimed |
| Gestures | Implemented and browser tested in this PR | Built-in scroll/scale options, including pinch |
| Complex overlays | Semantic SVG groups reuse one coordinate transform | Series primitives support scale-bound overlays; integration would need adapter/hit-test work |
| Accessibility | Interactive groups, labels, visible focus and keyboard controls | Canvas needs an additional semantic/keyboard layer; official accessibility plugin exists |
| Replay | Same pure prefix calculations, no dependency on rendering library | Would retain the same pure engine, adapt series updates and object coordinates |
| Testability | Pure viewport helpers plus actual SVG/DOM browser checks | Pure engine would remain; Canvas screenshot/hit-test coverage would be needed |

Official references inspected: [series primitives](https://tradingview.github.io/lightweight-charts/docs/plugins/series-primitives), [scale options](https://tradingview.github.io/lightweight-charts/docs/next/api/interfaces/HandleScaleOptions), [plugin catalog](https://tradingview.github.io/lightweight-charts/plugins). No dependency or library migration was added.

## Reproduce

```sh
npm ci
npm run test:auto-charts
npm run typecheck:charts
npx vite build
npx playwright install chromium
npm run test:charts-browser
npm run build:charts-review
```

The review build mounts the **same React component**, imports the real feed adapter and contains no fallback fixture. It is distinct from the full SSR application and its authentication/server routes. The browser test targets the actual built Nitro application at `/veto-charts`, using a recorded, source-attributed BTC/4h capture with a pinned clock. Fixtures are test-only and are not imported into product code.

The full `npm run build` lifecycle runs the repository-wide typecheck first, so it is still blocked by pre-existing `/auth` search-param type errors. A fresh generated route tree exposes 25 errors on unmodified V9.1 versus 23 on V10, with **zero new errors**; Charts itself typechecks cleanly. The production Vite/Nitro bundler was run directly and succeeded. The unrelated auth files, generated route tree and Research route are not included in this PR. Build-time route generation must still be run normally.

## Preserved functions

Existing source adapter and BTC/ETH/SOL/timeframes, EMA20/50, Wilder RSI14, ATR14, confirmed pivot clustering, bounded trendline algorithm, HH/HL/LH/LL and candidate shifts, strict closed-bar Replay, Radar, Decision Delta, local Scenario Watch, original VETO mark, existing RU/EN provider, old local-observation storage key, clipboard copy and evidence JSON export, and other VETO workspaces remain available. No research/calibration/database logic or production configuration is changed.

## P2 — explicit follow-up

1. Resolve the existing shared `/auth` search-param type contract in its own reviewed change, then rerun the complete prebuild suite and CI.
2. Physical Android/Telegram WebView testing: keyboard/IME, touch latency, pinch/pan/scroll, safe areas and orientation. Browser emulation is not physical-device certification.
3. Authorized LLM provider, authenticated market-context resolver and server tool loop, with schema-validated evidence references and proposed UI actions. Never accept client market values as trusted server context.
4. Versioned server hypothesis journal; append-only creation, invalidation/expiry, independently checked outcomes, and server watchers/push only after real infrastructure verification.
5. Separately validated channel/FVG algorithms, genuine order-book sources if liquidity is claimed, additional manual tools and drag handles, verified multi-timeframe context.
6. More retained historical candles/continuation fetches and a measured SVG-vs-Canvas benchmark before any engine migration. Preserve confirmation times across rolling-window boundaries.
7. Account-backed workspace/drawing synchronization and authenticated preview of `/charts` inside the full product shell.


## Follow-up hardening after V10 initial review (2026-11-03)

- **Historical drawing boundary:** user-created manual drawings are hidden during Replay, even when their anchors refer to old candle timestamps. Creation/editing is disabled in Replay; the original local drawing store is preserved and restored on return to live view.
- **Visible-candle inspection:** when panning back, the OHLCV inspection defaults to the last visible closed candle instead of the newest candle in the full source. RVOL20 uses only the inspected candle's 20 predecessors, abstaining on a zero or invalid baseline.
- **Scenario Watch historical isolation:** present-day local watches are not shown as historical observations while Replay is active. The local watch store remains unchanged; watches return to view afterward. Existing live-only confirmation checks remain unchanged.
- **Mode discipline:** Clean already prevents conditional scenario overlays; this behavior was reviewed, and no redundant change was made.
- Four regression tests have been added across these follow-up changes. Their execution is pending; the earlier 67-test and 18-browser-check record predates these commits. Do not interpret that baseline as a test result for the new head.

## Scenario Watch freshness and restored-record integrity (follow-up)

A local watch is created only when its latest-known closed candle is fresh enough that the **next candle cannot already have closed** at the actual click timestamp. Stale-source attempts are refused, with a scoped user-visible warning to refresh. The evaluation path also excludes candles closed on or before creation time, including older persisted records made before this guard. If an interval is missing, it fails closed as DATA_GAP rather than constructing an undocumented post-creation sequence.

The local-storage validator now checks status/evidence chronology, confirmation count, contiguous close-time evidence and the timestamp of the last confirmation, rejecting records that claim CONFIRMED without confirming bars. These are **integrity checks of local data**, not a signature or authoritative server ledger.

These changes added three watch regression tests. Across all post-review changes, seven tests were added in total; execution at the current GitHub head is still unverified.


## Selection-safe intelligence and tool parsing (follow-up)

A review of PR #703's alternative implementation informed targeted improvements to this branch without a merge. `visibleChartObjects` now uses a deterministic four-object selection with a priority place for the user's focus, then the best available object of each unrepresented layer, followed by remaining high-ranked objects. This prevents homogeneous drawings from suppressing all other evidence types; Forensic and Clean retain their semantics.

`chartSliceKey` identifies the market data/replay snapshot independently of transient UI focus. `chartContextKey` adds selected-object focus for actionable assistant responses, so previously offered actions expire on selection changes while conditional scenario IDs remain stable.

`parseChartToolRequest` validates raw future provider tool calls using a closed tool allowlist, per-tool fields and bounded history/time arguments. The server seam and the executor both apply the validation. Unsupported UI action discriminants are rejected. This is a safety foundation for future LLM integration, **not a connected LLM**.

The assistant grounds a selected construction's invalidation question in its actual evidence, distinguishes confirmed BOS from provisional SHIFT? events, and cites only levels actually referenced by conditional scenarios. Crosshair hover is cleared on viewport movements to avoid stale visible-candle metadata.

A targeted mobile test now checks child bounding boxes of latest-price metadata independently from document-level overflow. Browser evaluation remains pending on this head.


## Drawing isolation, Shift semantics and chart integrity — follow-up

This pass continues **canonical PR #704 only**; sibling #703, V9.1, main and production are untouched.

- **Market-isolated drawing histories:** Undo/Redo no longer crosses symbols or timeframes. BTC/4H and ETH/4H have independent in-memory undo/redo stacks; existing local browser storage remains a compatible flat array. Hydration restores each market's drawings to its own timeline.
- **Replay drawing lock:** Toolbar Undo/Redo and Ctrl/Cmd+Z/Y are inactive while historical user annotations are hidden. The Replay browser test now explicitly checks disabled controls and no local-storage mutation from keyboard Undo.
- **Retention integrity:** up to 100 manual drawings per supported market/timeframe (15 pairs, up to 1,500 overall). Persistent serialization no longer silently drops drawings belonging to other markets when total count exceeds the former global 100-item limit. Existing browser data remains compatible; the browser is still the only persistence source.
- **Contextual auto overlays:** both support *and* resistance are distinct evidence families in the four-object Intelligence budget, alongside trendlines and confirmed structural breaks. This is display salience, not scenario probability.
- **SHIFT? honesty:** a structure-change candidate has `state: CANDIDATE` and reduced display-quality weight, never `CONFIRMED` reversal. Its observed close remains valid evidence. Ask VETO questions such as "Что означает SHIFT?" resolve selected or latest candidate evidence, with explicit limitations.
- The user-facing plotted chart, selected Inspector evidence and deterministic source-backed Replay remain the canonical V10 architecture.

Tests added for per-market history isolation and restore, cross-market storage persistence beyond 100 drawings, differentiated S/R selection, and candidate-vs-confirmed SHIFT interpretation. The current GitHub Actions run has not executed these tests. Do not deploy or merge based on historic test results.


## Causal viewport boundaries and export provenance — 2026-11-03

- `chartWindow` no longer extends the requested historical end into future bars merely to fill its requested viewport count. Early selections show fewer bars; an end before the first available bar shows an empty viewport.
- Pan navigation can move a restored out-of-range historical viewport into the loaded exchange range. The empty state explicitly identifies the earlier-than-data problem; the Reset button stays enabled whenever actual source rows exist, even if no candle can currently be drawn.
- OHLCV inspection is clamped to **the visible window**, not the full source array. A fully empty viewport abstains instead of showing the latest unrelated candle. Invalid persisted endTime (NaN) is normalized by the viewport boundary.
- A **historical pan is not a point-in-time Replay**. When panned away from the latest closed candle, the workspace warns that auto analysis still comes from the present full snapshot. Actual Time Machine reanalyzes only candles available at the selected historical cursor.
- Evidence JSON and clipboard now contain `viewport.mode`: `CURRENT_SNAPSHOT`, `PANNED_CURRENT_ANALYSIS`, or `POINT_IN_TIME_REPLAY`; plus requested end, first/last visible close, count of visible bars, and actual analysis as-of. This is client metadata, **not a server-signed trading prediction**.

No sibling PR merge, main deployment, server changes, LLM provider connection or trading automation was performed in this pass.


## Market drawing recovery and safe storage edits — 2026-11-03

A verified design flaw existed in the V10 manual canvas: horizontal levels were hidden as soon as the original anchor candle left the bounded exchange feed, despite their price remaining meaningful. The same generic time check incorrectly applied to trendlines.

- The manual display layer now retains horizontal price levels even if their original anchor candle is no longer returned in the provider's rolling 240-bar history. Horizontal lines use price-axis coordinates; the old timestamp is retained only as editable provenance.
- Trendlines still require both actual anchor close timestamps to be present; VETO never fabricates time-axis coordinates for missing candles. Such lines remain persisted but are labelled as hidden because the anchor candles are no longer loaded.
- New **My drawings** menu is market/timeframe-scoped and lists all persisted user annotations, including missing-anchor trendlines. It supports selecting a drawing's editable price values and deleting it without requiring the original candle to be rendered.
- The mobile picker uses a toolbar-relative bounded overlay, with accessible compact summary label and auto-close on edit.
- Editor actions, toolbar drawing creation and keyboard Undo/Redo all now fail closed if local storage failed or hydration has not completed. They cannot pretend to save edits into a broken store.
- The strict storage boundary rejects unsupported records, duplicate IDs for a market/timeframe, more than 100 drawings for one market, and more than 1,500 total. The raw archive is not overwritten on invalid schema. This is deliberately not an automatic destructive migration.

The existing split histories (separate BTC/ETH/SOL by 5m/15m/1h/4h/1d), replay rules, origin USER labels and exported local evidence provenance remain unchanged.


## Market-switch isolation and scenario snapshot revision — 2026-11-03

- The single `VetoChartsCanvas` React implementation is now keyed by `symbol:interval`. When the active instrument or timeframe changes, its transient gesture map, pointer capture, pending two-point manual drawing and hover state are reset by remounting. Persisted drawings remain scoped to their own market/timeframe and are not cleared.
- The market switch also clears selected chart scenario, selected manual drawing, price editor fields, Replay playback and the open manual drawing picker. Clicking the already active symbol/timeframe does nothing.
- Entering or exiting point-in-time Replay retires the prior conditional scenario; it cannot silently revive after returning to live.
- A conditional selected scenario now stores both **ID and `chartSliceKey`**, a client-side hash of all closed OHLCV rows, market identity and causal mode. `resolveChartScenarioSelection` rejects selections after an in-place source revision, a market change or Replay, even when the last-close timestamp stays identical. Changing the currently inspected evidence object does not invalidate an otherwise unchanged market hypothesis.
- The key is a local revision/consistency guard, not a cryptographic signature or observed forecast ledger.

This protects the chart from accidentally combining evidence or manual annotations between BTC, ETH, SOL and distinct timeframes. PR #703, main, the earlier V9.1 deployment and production are unchanged.


## Fail-closed Market Memory with lossless local recovery

The browser-only Market Memory reader previously filtered invalid records from a JSON array and kept only 12 before allowing a later user save. That could overwrite unrelated/unknown entries during migrations. It has been replaced by the pure `src/domain/chart-memory.ts` archive guard:

- All entries must conform to the local observation schema, including symbol/interval, exact UTC candle and save times, positive prices and zones, valid direction and `LOCAL_ONLY` provenance. The overall cap is 12 and IDs must be unique. An unknown field is not silently ignored.
- A malformed or incompatible archive triggers a read-only recovery state; automatic save/delete cannot rewrite the original browser data.
- A recovery button lets the user download the **unchanged raw localStorage string** as a text backup, including JSON that the current application cannot parse. The browser does not send the archive to an external server.
- New saves use a single capture timestamp and a unique `crypto.randomUUID()` suffix to prevent same-millisecond duplicate IDs.
- This is still client-side personal research, **not** an immutable, historical, signed or remotely backed database.

Independent local verification (without Actions) was completed on an isolated copy of the pure new `chart-memory.ts` module: TypeScript strict `tsc --noEmit` succeeded and six dedicated Node tests passed. This does not validate the full React app. Browser checks have been committed for valid save/reload, corrupt archive preservation, and lossless raw backup but have **not** been executed.
