# CHART FINAL INTEGRATION GATE — 2026-11-29

**Release decision: NO-GO for production.** Owner authorized continuation of PRODUCT_SPEC Gate 00–17 and MASTER TERMINAL COMPLETION. No new QA service, production, billing, execution, or V3 scope.

## Exact build receipt

- Input SHA: `d4429c705f98c5c3da19e6451b2ba33ffbcf8ac7` (fifth failed Render build).
- Existing Render Labs service: `veto-chart-master-qa-20261128`, `srv-dc5af88u01pc7381jnhg`, auto-deploy off.
- Successfully published build SHA: `71eae0ad90a3a61c04924a963c9d1a353fd6cdbf`, deploy `dep-dc5qdae1egvs73ctle0g`, completed 2026-11-29 04:17:25 UTC.
- Exact logs: Engine comparison 69/69; AutoCharts 308/308; integration 167/167; localization 12/12. Total 556/556, zero failures. Chart-engine typecheck, strict chart typecheck, general typecheck and Vite build passed. Publish successful. This is BUILD VERIFIED, not browser or owner acceptance.
- Preview: https://veto-chart-master-qa-20261128.onrender.com/veto-charts?professional=1&lang=ru — Render reports live; independent HTTP retrieval failed, external interactive browser agent refused startup due to insufficient balance. Do not claim a user-visible chart or browser pass from Render status alone.

## Prior Render failures resolved

| Build | Cause | Resolution / evidence |
|---|---|---|
| 1 / 13297226 | Poll hook extraction included new JSX; legacy candle memo dependency assertion obsolete | Correct hook boundary and expect real recoveryLayout dependency; next build passed first suite. |
| 2 / 576e85fe | Old inline visual priority and two-case scenario assertions | Test real extracted priority and display modules; next build passed integration. |
| 3 / 965d5bc8 | strict exactOptionalPropertyTypes errors for drawingAccess and performanceScope | Explicit undefined accepted for optional props; compiler settings unchanged. |
| 4 / 4b8600ec | absent cursor owner incompatible with target prop | Forward cursorOwner??null. |
| 5 / d4429c70 | legacy cursorOwner JSX string expectation | Updated exact contract and added executable forwarding/receive behavior; 17/17 extracted assertions and full 167/167 integration on 71eae0ad. |

## Post-build source package (not in 71eae0ad)

Independent horizontal, vertical and diagonal pinch in recovery SVG, initial axis selection, anchored vertical midpoint, no invalid sample reset or live-data-induced autoscale. Exact local chart-price-viewport.ts blob `18ad12047a23eb7fae9543ace49fd60710d6fd32`: strict tsc and 16 executable assertions passed. Existing horizontal/time-axis, manual price bounds, price-axis drag, reset, pan, and legacy renderer preserved. Dark chart colors #00B894 / #F04456; higher-contrast light variants retained. Physical TradingView comparison, separate user color preferences, alternate renderer gesture parity and performance remain open.

Added a QA-only postbuild gate (existing Render service ID/name only). Installs Chromium in its build environment, runs real browser actions against exact built app with existing deterministic market fixture, plus separate real read-only market startup. Tests independent pan, reset, pinch, highlight, modes/search, Multi-Chart and 16 profile × RU/EN × Dark/Light combinations. Exact SHA, actual failures, per-case receipts and selected screenshots are emitted; only successful complete matrix can publish candidate. No new service. This is prepared test code, not execution receipt. WebKit, physical hardware, sustained live/reconnect, full 16-step commercial journey, deeper authenticated/server gates and actual FPS remain open.

## PRODUCT_SPEC Gate 00–17 acceptance matrix

| Gate | Source/build status | Required current evidence / remaining |
|---|---|---|
| 00 Preview | BUILD VERIFIED 71eae0ad | Browser startup, immutable receipt; later source package build pending. |
| 01 Preservation | Historical inventory; 556 scoped regressions pass | Complete runtime feature map and baseline before/after. |
| 02 Renderer | 69 engine tests pass | Controlled 1k/3k/10k stress, actual frame/input and physical parity; SVG remains default. |
| 03 Chart-first | Implemented, prior layout preserved | Exact-SHA visual screenshots and owner Fold signoff. |
| 04 Asset search | Implemented | Catalog count discrepancy, real provider coverage, keyboard/touch/logo acceptance. |
| 05 Real data/intervals | Implemented source and scoped tests | All interval/venue provenance, continuity, real startup and sustained reconnect. |
| 06 Controls/gestures | Manual pan/scale built; independent pinch new source | Browser vertical/horizontal/touch/axis/keyboard, focus/back/fullscreen and native parity. |
| 07 Drawings/studies/templates | 9 tools and 11 comparison intervals wired | Browser all kinds/edit/undo/reload/locks, template and secondary gesture acceptance. |
| 08 Clean/Smart/Pro | Implemented | Actual same-viewport transitions and themes. |
| 09 Automatic analysis | 308 AutoCharts tests pass | Actual visible evidence, lifecycle and no look-ahead; no invented retest. |
| 10 Intelligence/Lens/Evidence | Implemented | All tabs, focus, provenance and export, no empty panel. |
| 11 Decision Cockpit | Implemented, scenario regression passed | Current real browser conditional/WAIT/challenge/invalidation. |
| 12 Watch/notifications/risk | Local source and regressions | Browser lifecycle, durable/account authorization/delivery; no 24/7 claim. |
| 13 LIVE | Source + scoped regressions | Sustained verified feed, reconnect/stale/degraded/source coverage. |
| 14 Memory/Replay/Ask | Source + chronology regressions | Causal browser replay, restore, server receipts, Ask context. |
| 15 Comparison | Cursor regression fixed, 17/17 extracted and full build | Actual 1/2/4, linked cursor, per-pane drawing and reload; 240-bar display-history cap still open. |
| 16 Device/theme/accessibility/performance | 12 localization tests pass; browser matrix prepared | Exact 64 Chromium cases, WebKit, actual Fold, keyboard/safe area/IME, FPS and screenshots. |
| 17 Integrated release | Successful build only, production HOLD | All gates, commercial journey, verified preview, exact SHA/browser/owner signoff. |

## MASTER phases and deliverables

Phase 1/2/3/4/5/6/7/8/9/10/11/12/13/14/15/16/17 (MASTER_TERMINAL_COMPLETION): architecture, layout, search, intervals, multi-chart, settings, panel manager, intelligence, decisions, LIVE, replay/drawings, motion and controls implemented or historically partial as recorded; actual browser/physical and server acceptance remain distinct. Performance phase 14 has no current device FPS receipt. No claim of complete gate 00–17 or commercial acceptance.

FINAL_RELEASE_GATE deliverables 01–19: 01 remarks mapped (owner video not available), 02 matrix above, 03/04/05/06 screenshot/visual/control inventory partial and current browser evidence pending, 07 Multi-Chart source and regression, 08/09 device/browser pending, 10 data reliability partial, 11 actual performance pending, 12 current functional matrix, 13 commercial journey pending, 14 NEXT roadmap preserved, 15 exact 71eae0ad publication, 16 PR not created (target not confirmed), 17 Render live but interactive URL not independently verified, 18 limitations here, 19 NO-GO. Do not promote a source or fixture check to OWNER ACCEPTED.

## CEO Fold 5 — Smart Highlight UX correction
Owner physical feedback is authoritative; the updated build has not been physically accepted. Existing published SHA 71eae0ad remains live until a new successful build. Candidate 50169a98 completed compilation, 557/557 tests and actual Chromium execution: eight functional cases passed (vertical/horizontal pan, AutoScale/reset, highlight controls, Clean/Smart/Pro and search, 1/2/4 Multi-Chart, runtime error check, independent touch pinch, real Hyperliquid REST startup). Matrix recorded 64/64; 42/64 passed, 22 mobile light-theme cases failed on a hidden header theme button. Gate prevented publishing. Updated harness uses Settings → Appearance, preserves actual theme identity in receipts, tests explicit Off after reload and new AutoAnalysis/candle UI.

- P0: Smart Highlight is a VETO four-button control in Settings → Appearance, including extended research Appearance. Chart display mode is labeled separately. Default Smart only when the preference is absent; strict parser still returns Off for malformed values. Existing key and saved values retained. Explicit user choice is read back, synchronized across panes/tabs, and usable in-memory if storage fails. No automatic writes during hydration. Scope remains local browser/device, not cloud sync.
- Removed footer select and Reveal. A compact per-plot AutoAnalysis contextual menu in the existing top quote area retains Analysis Reveal, with original readiness/reduced-motion/replay guards. No new analytics. Single selected-candle ribbon moves to top in recovery layout, hides ordinary OHLC summary while pinned, suppresses redundant footer timestamp and idle hints; expanded inspector retains detailed data and existing comparison actions. Legacy layout retained.
- RU/EN and Dark/Light themed controls, focus and touch targets; no global redesign. 21/21 extracted executable preference/source assertions passed and browser harness syntax parsed. New registered regression and real browser assertions are awaiting exact-SHA execution. Current native renderer parity, physical Fold, WebKit, complete commercial journey and performance remain open. Production, billing and Actions unchanged. No additional QA services.
