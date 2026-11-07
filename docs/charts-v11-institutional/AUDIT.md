# Institutional V11 audit — 2026-11-05

Repository: `margaryanlabs/decision-command`. Requested branch: `feature/veto-charts-v11`.
Audited main: `d030c1d9c267e30d428dbf05b2862545aac36dc0`.
Implementation parent: `fa7508614e3a939c0fc7a88ce55ac7a94fb893ba` (canonical #704).
All work is additive. No merge, rewritten history, production service or database changes.

## Actual lineage

GitHub metadata and local ancestry were inspected, rather than treating PR descriptions as completed merges.

| PR | Actual state | Head / base | Consequence |
| --- | --- | --- | --- |
| #690 AutoCharts Foundation | Open, draft, unmerged | `feat/veto-autocharts-workspace-20261027` / main | Working foundation exists off main. |
| #694 Monolith | Open, draft, unmerged | `feat/veto-charts-immersive-studio-20261102` / #690 branch | Includes early SVG/mobile/Replay work; its old standalone HTML preview is not the canonical product. |
| #704 V10, subsequently V11–V13 | Open, draft, unmerged | `feat/veto-charts-v10-hybrid-20261103` / V9.1 branch | Canonical accumulated implementation; 426 commits reported at inspection. Latest source includes security/recovery fixes. |
| #703 V10 alternative | Separate sibling branch | `feat/veto-charts-v10-hybrid-workspace-20261103` | Preserve untouched; do not combine competing renderers. |

Related #695–#702 contain assistant, Radar, Delta, Watch, structure and mobile navigation increments. Local ancestry of #704 includes the foundation and Monolith heads. Main has no Charts routes. This delivery therefore stacks a **new PR on #704's branch**: the incremental diff is reviewable without merging the whole unfinished lineage into main. The requested V11 name describes this delivery, even though previous incremental work used V12/V13 labels. Existing V10 storage keys and algorithm versions are retained for compatibility.

## Implementation and truth matrix at the parent

| Capability | Actual implementation / source | Status and retained behavior |
| --- | --- | --- |
| Product routes | `src/routes/_shell.charts.tsx`, `src/routes/veto-charts.tsx` | Both mount the same experience. Shell desktop/mobile navigation already includes Charts. |
| Market data | `fetchCandles` in `src/data/market/market-intelligence.ts`, Hyperliquid `candleSnapshot` | BTC/ETH/SOL, 5m/15m/1h/4h/1d, 240 requested bars, 60s polling, 15s request timeout/abort. No market fixtures imported by product code. |
| Validation | `hyperliquid-candles.ts`, `auto-chart-analysis.ts` | Reject malformed source, contradictory bar revisions, insufficient/noncontiguous closed history; stale state cannot authorize analysis. |
| Chart | `veto-charts-canvas.tsx`, `chart-viewport.ts` | Shared SVG engine, pan, anchored pinch/wheel zoom, crosshair, price/time axes, right future slots. No renderer migration needed. |
| Lifecycle/performance | Same canvas + `chart-gesture-frames.ts` | ResizeObserver cleanup, RAF hover/gesture coalescing, final-frame flush, cancelled-generation guard, memoized candles/volume/evidence/labels. No measured FPS claims. |
| AutoCharts | `auto-chart-analysis.ts`, `veto-charts-structure.ts` | Confirmed wing-3 pivots, clustered S/R, trendlines, EMA20/50, ATR14, Wilder RSI14, Fibonacci, BOS and distinct SHIFT? candidates. Preserve algorithms. |
| Registry/explanation | `chart-intelligence.ts`, `chart-analyst-tools.ts` | Canonical IDs, exact anchors and candle references, timeframe, source, algorithm/parameters, confirmation time, state, invalidation and salience. Four prioritized objects by default. |
| Manual drawings | `chart-drawings.ts` + existing UI | Per-market browser storage, numeric and pointer/keyboard anchor edits, Undo/Redo, raw incompatible archive recovery. Excluded from causal Replay. |
| Scenarios | `chart-scenarios.ts`, `chart-scenario-rail.ts` | Two source-bound conditional boundaries, exact-slice selection guard, future-only dashed levels. **No projected trajectory, price target or calibrated probability model.** |
| Scenario Watch | `veto-charts-scenario-watch.ts` | Browser-local frozen boundary, forward closed-bar checks, chronology/gap/revision validation. Page-open monitoring only; not a server forecast ledger or push service. |
| Time Machine | `auto-chart-replay.ts`, event-study/comparison, timeline markers | Frozen source session, causal prefix recomputation; explicit separate retrospective comparison. Historical reconstruction is not a timestamped past-issued forecast. |
| Memory / Radar / Delta | Existing local memory, real per-market fetches, prefix comparisons | Working modules retained. Memory is untrusted local storage, not signed server history. |
| Ask VETO | `chart-analyst-tools.ts`, `veto-charts-assistant.ts` | Deterministic evidence assistant with typed context-guarded actions. `chart-ai.server.ts` is an authorization/tool seam returning `PROVIDER_NOT_CONNECTED`, not an active LLM endpoint. |
| Broader outcomes/calibration | `services/veto_intelligence/.../{calibration,calibration_facts,outcome_core,outcome_resolver,shadow}.py`; `src/data/intelligence/use-{pilot-outcome-reports,shadow-review-packs,replay-casebook}.ts` | Existing different model/decision contracts. No verified mapping to Charts scenario IDs; attaching their hit rates would misattribute evidence. No database access or writes performed. |
| Preview | Existing Render `srv-dblb9l59el5s73cheih0` in user-confirmed My Workspace | Real React static review, AutoDeploy OFF, exact canonical repo, parent deploy `dep-dbls973bc2fs73a9pd50` LIVE. Old Monolith/screenshot services use a different repository. |

## Gaps and technical debt

- Navigation made Charts, Radar, Memory and Research equally primary; chart modes mixed presentation density with scenario research.
- A 2,671-line cascading stylesheet and several retained legacy implementations create maintenance risk. Keep changes scoped and preserve old implementations; a wholesale rewrite is unjustified.
- Assistant lacked visible-window/active-scenario context; earlier responses could describe 24 bars for a question about an hour. Desktop full analysis and native fullscreen were absent.
- Scenario provenance relied on upstream construction rather than checking causal object eligibility again at its own boundary. Neutral consolidation had no explicit inspectable contract.
- FVG, channels, order-book liquidity regions, Elliott Waves, calibrated paths and verified multi-timeframe consensus have no validated detector/data source here. Do not present them as working overlays.
- No verified Charts probability calibration, historical trading performance, immutable forecast/outcome archive, background alert delivery or active LLM provider. Honest unavailable states are required.
- Main is far behind the unfinished Charts branch. The inherited Zod major update affects the wider app: full typecheck/build is necessary, and authenticated runtime integration remains a separate release check.

## Baseline executed in this workspace

- Fresh clone and branch from the canonical parent; root AGENTS.md read (no history rewriting).
- `npm ci --cache /tmp/veto-npm-cache --no-audit --no-fund`: pass, locked dependencies installed. Initial default-home-cache attempt failed; repeated using a writable cache.
- Charts TypeScript, existing domain test command, React review production build: pass.
- Existing V11 Chromium browser workflow: pass at 360/390/768/1440/1920 using attributed recorded exchange data and its pinned capture clock.
- Baseline review bundle: 465.34 kB JS / 149.20 kB gzip; 76.48 kB CSS / 15.76 kB gzip.
- Sandboxed commands without network permission could not reach proxy/local preview; enabling supported command network access resolved this. No proxy bypass or disabled TLS verification.

Current delivery verification and remaining release limits are recorded in `VALIDATION.md`.
