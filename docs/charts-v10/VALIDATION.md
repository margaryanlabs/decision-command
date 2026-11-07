# Validation — VETO Charts V10

Validation date: 2026-11-03, Asia/Tbilisi. Branch base: `234c6db9`.

| Check | Result | Evidence |
| --- | --- | --- |
| Existing + new pure/integration algorithm tests | **67/67 passed** | [Complete output](unit-tests.txt) |
| Charts TypeScript | **Passed** | [Output](charts-typecheck.txt) |
| ESLint on changed TS/TSX modules | **Passed** | [Output](charts-lint.txt) |
| Production Vite client + SSR/Nitro build | **Passed** | `npx vite build`; both client/server bundles generated |
| Browser flows against built `/veto-charts` | **18/18 passed** | [Machine-readable results](browser-results.json) |
| Browser runtime errors | **0** | Recorded in browser results |
| Responsive widths | **360, 390, 768, 1440, 1920 px passed** | Screenshots below |
| Android | **Chromium touch/Android emulation passed** | Pinch, pan, overlay-origin gestures, dock, input focus/return; not physical hardware |
| Live source in separate React review browser | **READY observed** | Real Hyperliquid response, trendline selected with exact A/B and confirmation dates; no fixture in product |
| Repository-wide typecheck / `npm run build` prebuild gate | **Blocked by 23 existing auth search-param errors** | [Output](full-typecheck-existing-errors.txt); fresh V9.1 generated tree has 25 errors; zero new errors in V10 |
| Physical phone, authenticated shell, real LLM/server ledger | **Not verified / not connected** | Explicit P2 in [implementation report](IMPLEMENTATION.md) |

Browser fixtures are an actual recorded Hyperliquid BTC/4h response, attributed by the stored request. The test clock is pinned to its capture time. They are imported only by tests, never by application code. The production build is tested, not a parallel static HTML chart. The review build is the same React component without the rest of the authenticated SSR product.

## Visual comparison

| View | Before | V10 |
| --- | --- | --- |
| Desktop | [V9.1](before-desktop.png) | [1440 px](desktop-1440.png) / [1920 px](desktop-1920.png) |
| Phone | [V9.1](before-mobile.png) | [360 px](desktop-360.png) / [390 px](desktop-390.png) |
| Tablet | — | [768 px](desktop-768.png) |
| Mobile context | — | [Analysis sheet](mobile-analysis.png) / [after gestures and return](mobile-390.png) |
| Data failure | — | [STALE](mobile-stale.png) / [INSUFFICIENT](mobile-insufficient.png) / [source error](mobile-error.png) |
| Three layout alternatives | — | [Rail — selected](variant-rail.png) / [Dock](variant-dock.png) / [Minimal](variant-minimal.png) |

## Observed defects corrected

- Mobile 1440-unit chart/minimum width compressed candles, generated horizontal overflow and placed large summary blocks above the chart. Native measured SVG geometry and a context sheet remove that wall.
- Old `/charts` and accumulated `/veto-charts` rendered different products. They now share one implementation.
- Automatic object metadata/selection was fragmented. Stable canonical IDs now link chart, evidence, scenarios and assistant actions.
- Final-window ATR could alter historical BOS thresholds/swing labels; new event/confirmation prefix thresholds prevent it.
- Fibonacci used unconfirmed rolling extrema; now requires confirmed swing endpoints.
- Russian resistance matched the risk parser; Radar could retain READY with too few bars. Both are covered by existing tests.
- Latest BOS text clipped at the right edge; labels now align inward.
- Global appearance switch covered command-bar controls; it is hidden only while Charts is mounted.
- Overlay hit targets swallowed one finger of pinch. Gesture capture now includes touches starting on objects; normal click selection is retained and drag clicks suppressed.
- Native compatibility click could be suppressed after pinch/pan. The mobile dock accepts a stationary touch pointer-up and deduplicates the subsequent click, retaining keyboard clicks.
- An assistant action could remain active after a source correction at the same timestamp. A client revision guard now expires it; this is not a signature.

The baseline malformed-cursor test expected future candles despite its cutoff occurring before all bars. Its expectations were corrected, and separate valid-cutoff clamp assertions were added. No future-candle guard was weakened.


## Validation status after later commits

The results above are **the original V10 review baseline** (67 algorithm tests and 18 browser scenarios). They were recorded **before** the subsequent historical-drawing, visible-OHLCV/RVOL and Scenario Watch Replay fixes in this PR.

Four additional regression tests were committed:
1. Manual drawings remain absent from historical reconstruction despite old anchor timestamps.
2. OHLCV inspection follows the final **visible** bar when the chart is panned.
3. RVOL20 uses only preceding candles and returns unavailable for a zero/insufficient baseline.
4. Present-day locally stored Scenario Watches remain hidden during Replay.

**New-head verification:** Not yet executed. GitHub Actions reports `startup_failure` before starting jobs; the separate authenticated local test/build environment is unavailable in this chat. Re-run `npm run test:auto-charts`, `npm run typecheck:charts`, scoped ESLint, `npm run test:charts-browser`, and the Vite/Nitro build before merge or release. No claim of passing the new-head regression suite is made.

## Additional scenario-watch follow-up (2026-11-03)

Three further tests were committed in `tests/veto-charts-scenario-watch.test.mjs` after the initial four follow-up tests:

- Delayed source must not count a candle that closed before watch creation (including older stored watches).
- Restored local records with contradictory CONFIRMED flags, timestamps or missing confirmation evidence must be rejected.
- Watch creation must reject a source anchor once the next candle could already have closed.

Total **seven new regression tests after the original V10 review**; the historical 67/67 result does not cover them. They remain unexecuted at the current branch head because repository CI jobs are failing to start. Full build and browser tests have not been rerun at this head.


## Additional parity regression tests awaiting execution

After the seven earlier follow-up unit tests, the following **eight** unit tests were added or extended in the parity/safety pass:

1. Diverse automatic evidence layers in contextual Intelligence (max 4; selected evidence retained).
2. Ask VETO action expiration on selected-object changes.
3. Strict runtime tool parsing and rejection of hostile/oversized requests.
4. Selected-object invalidation answers with exact object evidence.
5. Direct tool-executor validation and unavailable Replay times.
6. Stable scenarios and market-slice ID across selection changes.
7. Confirmed BOS versus provisional SHIFT? separation.
8. Scenario evidence references limited to actual contributing boundaries.

The existing runtime-action test was also strengthened to reject unknown command types even with otherwise valid layer payloads. Existing browser checks now assert local Watch preservation across tab changes and mobile price/metadata bounds beyond page-scroll checks.

**Current total added since original V10 review: fifteen unit test cases**, with additions to browser cases; **no rerun has been completed**. Prior 67/67 unit and 18/18 browser reports belong to the original review commit only. GitHub Actions PR jobs are failing at startup before test execution. Before any preview/release: run tests, Charts typecheck, lint, Nitro/browser QA and resolve the separate repository auth type gate.


## 2026-11-03 — replay evidence and Memory provenance follow-up

Additional audit after the V10 parity pass found two historical-provenance discrepancies:
- Manual user drawings were hidden from the Replay canvas but remained in `evidencePayload().manualObjects` when exported/copied. Both paths now use `drawingsForChartSlice(drawings, replaying)`. Historical exports carry `manualObjectsVisibility: "EXCLUDED_FROM_REPLAY"`; live exports explicitly mark local annotations.
- Market Memory allowed an ordinary `LOCAL_ONLY` observation to be saved while inspecting historical Replay. Replay cannot establish that a real hypothesis/observation was recorded at that earlier point. Saves are disabled and guarded in Replay; the UI explains why. Live saved records show **market candle UTC time** and **actual save UTC time** separately. Corrupt records with saved time before their observed candle are rejected.
- Browsers now assert the historical exported JSON has no user drawings, the Replay flag/provenance are correct, and Market Memory Save is disabled during Replay.
- A runtime-validated tool name was explicitly narrowed to the `ChartToolName` TypeScript union after allowlist checking, avoiding a possible strict TS error in the server seam.

**Execution status:** Code and browser assertions are committed but not retested on the current branch head. GitHub Actions runs for this PR report `startup_failure` with **zero job records** (no test command was reached). This is not evidence that the new code either passes or fails. No live V10 URL has been published by this pass. Local git clone from this assistant runtime cannot resolve GitHub's host, so a whole-repository local build was unavailable here.


## 2026-11-03 — market-isolated drawings and SHIFT semantics regression coverage

Four further unit test cases have been added since the prior post-review total of fifteen:

1. Per-market drawing Undo/Redo independence and migration from the legacy flat storage array.
2. Independent visibility of support and resistance, not conflated merely because both belong to the S/R layer.
3. SHIFT candidate status and grounded Ask VETO explanation versus confirmed BOS.
4. Cross-market drawing retention through a browser-storage round trip with 120 drawings.

An existing browser scenario was strengthened to verify Replay disables Undo/Redo controls and the Ctrl+Z shortcut does not mutate hidden drawings.

**Result:** Nineteen post-review unit test cases are now committed, alongside expanded browser assertions. They have **not** been run on this latest head; historic 67/67 unit + 18/18 browser records predate all these commits. The most recently observed PR GitHub Actions runs are `startup_failure` with no executed jobs. Full-repository auth typecheck errors and physical Android QA remain release blockers.


## 2026-11-03 — local evidence preservation and repository-wide CI startup investigation

### Verified repository state

- Current PR #704 remains draft, forked from the existing V9.1 stacked branch. PR #703 is a separate, unchanged draft; neither was merged.
- GitHub Actions records on **both** PR #704 and `main` end in `startup_failure` with an empty workflow-job list. For example, scheduled `main` runs on 2026-11-01 and 2026-11-02 have the same failure; this is **not scoped to Charts**, and it occurred before any test process could run.
- The workflow run resource displays `path: "BuildFailed"`, an empty name and `startup_failure`. The REST status does **not** establish a root cause (billing, permissions, quota, policy, configuration, or otherwise). GitHub repository Action execution and owner-account settings must be checked separately. Do not edit product code to "fix" a job that never started.
- A real client/SSR build, the focused Charts TypeScript check and Playwright suite **have not been rerun on this head**.

### New defensive changes

- On failure to parse drawings or workspace localStorage, `storageError` prevents the hydration persistence effect from overwriting the original raw data with React's empty defaults.
- A drawing store with the wrong JSON type, more than the supported bounded inventory or any invalid/unknown drawing record now fails closed instead of filtering and automatically persisting a reduced array. Future recovery/migration can inspect the original bytes.
- Scenario Watch likewise retains malformed JSON, an incompatible record-array shape, oversize storage or untrusted entries rather than silently rewriting them as an empty list.
- Removed a stale unused import introduced by the per-market drawing-history refactor.

### Browser checks added (unexecuted)

Four new browser assertions use a fresh isolated page context, corrupt the local store, reload and verify the raw bytes are **unchanged** and creation/persistence is safely disabled:

1. Malformed JSON in manual drawings.
2. Non-array JSON in Scenario Watches.
3. Array with a schema-incompatible drawing.
4. Array with a schema-incompatible historical Watch.

These are local/browser integrity checks, not cryptographic proof, signed server snapshots or successful CI results.

### Release gate

Before an isolated V10 React preview or PR merge: restore GitHub Actions execution or provide a separately verified local build runner, then rerun `npm run test:auto-charts`, `npm run typecheck:charts`, scoped ESLint, Vite/Nitro bundle and `npm run test:charts-browser`. Preserve the unrelated auth route typecheck blocker as a separate clearly tracked item. Physical Android/Telegram WebView QA remains outstanding.


## Historical viewport regressions — 2026-11-03

Two further deterministic unit cases were committed after the previous post-review tally:

1. Early requested viewport end does not reveal later candles, pans back to the first available record and abstains before the first closed bar.
2. OHLCV inspection abstains on an empty view, clamps hovered values to the visible start/end, and normalizes a NaN persisted end timestamp.

Browser assertions were added to verify:
- A panned chart explicitly distinguishes present-snapshot evidence from historical Replay, and Reset removes the caution.
- An out-of-range persisted viewport displays a truthful empty state with no fabricated OHLCV, preserves an enabled Reset, and recovers real closed candles after Reset.
- Panned evidence JSON carries `PANNED_CURRENT_ANALYSIS` with an older visible end than `analysisAsOf`.
- Replay evidence JSON carries `POINT_IN_TIME_REPLAY` and a bounded historical end.

**Status:** All are committed; no current-head unit, TypeScript, Vite/Nitro or Playwright rerun. GitHub Actions has yielded `startup_failure` with zero test jobs on both V10 and the original main workflow. Do not promote or merge on this basis.


## 2026-11-03 — viewport overlay confirmation and Replay drawing state

The V10 chart now applies a further historical-display guard beyond the existing provenance banner:

- `chartEvidenceVisibleAt` filters automatic objects against the **last visible closed candle**. Any object whose `confirmedAt` falls after the panned viewport's final candle is not plotted back onto that earlier range. This makes the canvas safer but **does not make panning a true Replay**: eligible earlier objects may have been recalculated using the full present-day dataset, so the existing warning remains.
- Current-snapshot conditional scenarios are not displayed over an older panned viewport; the existing scenario selection handler returns the viewport to its current analysis cursor so the conditional annotation is meaningful.
- Switching into historical Replay clears an incomplete user-drawing draft, even when the last closed candle timestamp happens not to change.
- A pure deterministic test was added for earlier/equal/later object confirmation times, including null and invalid viewport timestamps.
- Browser tests now assert that every rendered auto object has `data-confirmed-at` no later than `data-end` and that conditional annotations disappear on historical pan and reappear after Reset.

**Verification status:** code and tests committed to draft PR #704, but this current head has not passed a unit or browser rerun. GitHub Actions still stops at `startup_failure`, including on main. No new Render V10 service exists; its private GitHub repository was reported as unavailable by Render at provisioning time. Earlier V9.1 public preview is a separate unchanged static service in another repository.


## 2026-11-03 — manual drawing longevity and mobile recovery verification pending

The following code and regression test cases were added to canonical PR #704:

1. Deterministic module test: horizontal levels with aged-out time anchors remain displayable; trendline visibility abstains unless both real anchor close times exist; Replay hides all manual annotations.
2. Deterministic module test: 100-per-market compatible arrays pass validation while duplicate IDs, the 101st drawing in one market and malformed schema fail closed.
3. Mobile Playwright 390px scenario: preload old horizontal level + missing-anchor trendline, reload, retain the horizontal line, show the archived trendline in **My drawings**, edit/select it, delete it safely, and verify localStorage after the reactive persistence effect.
4. Storage fail-closed browser cases: manual drawing creation disabled with corrupt JSON; Ctrl+Z does not silently change a broken archive; duplicate-ID archive preserved without overwrite; picker stays in the phone viewport.

**Current-head verification remains blocked**: these test cases are in source but have not been executed; GitHub Actions jobs return `startup_failure` on both PR and main before test commands. No accessible Render V10 deployment exists (repository access denied on creation). Do not cite the initial 67/67 unit and 18/18 browser passes as covering these later commits. Physical Android touch testing and separate authentic production integration remain pending.


## 2026-11-03 — market/timeframe isolation and selected scenario revision tests

Additional regression coverage now committed to draft PR #704:

- Pure test: a selected conditional scenario is preserved after changing **only** selected evidence focus; invalidated after a changed-candle-volume revision at the **same closeTime**, a market switch, or Replay.
- Browser scenario: create an incomplete manual trendline on BTC/4h; switch BTC → ETH with a deliberately unavailable test feed; return to BTC. Assert no transferred draft, no stale selected scenario, no BTC drawing on ETH, and preserved BTC drawings/Scenario Watch after restoration.
- Browser scenario: select a conditional scenario, enter Time Machine, return to current slice, and prove the old scenario was not silently restored.
- Browser scenario: serve a controlled revised **test-only** BTC/4h response with unchanged close timestamps but modified closed-bar volume; verify the context revision changes, the selected scenario retires and no phantom candle appears.
- The rendered pending manual anchor includes `data-draft-anchor` solely to make cross-market assertions observable.

**Current-head verification is still pending**: these checks have been written to the repository, not executed by this assistant. GitHub Actions reports `startup_failure` before jobs; prior green 67/67 unit and 18/18 browser reports belong to an older V10 head. No new Render V10 deployment was created because the Render GitHub app could not access the private `decision-command` repository.


## Standalone Memory module verification without GitHub Actions

New current-head work adds `chart-memory.ts`, strict local observation archive validation, non-destructive storage failure behaviour and export of the *raw* incompatible archive. A new pure unit test case in `tests/veto-charts-v10.test.mjs` covers duplicate IDs, invalid times, bad prices, forged provenance, unknown fields, excessive boundaries and overlength arrays. The V10 browser script includes regression cases for a valid saved observation surviving reload and an incompatible archived JSON value surviving reload, with its exported original text matching byte-for-byte.

**Actually executed in an isolated local runner (not GitHub Actions):**
- Strict TypeScript typecheck for a locally copied `chart-memory.ts`: passed.
- Six representative standalone Node tests of that copied module: passed, 6/6.

**Not executed:** the repository-wide V10 unit suite, Playwright browser suite, React/Nitro bundle or physical Android tests. The local verification applies only to the isolated pure module. Latest observed Actions workflows still failed before jobs due to `startup_failure`; that may be account billing/limits but the repo API result alone does not diagnose it. A bank card is **not required to continue writing and committing code**.

## 2026-11-03 — current session: source integrity and watch archive hardening

Five **new** regression test cases were committed after the last documented review head:

- Locally restored Scenario Watches reject unknown fields, oversized IDs, fractional/stale creation clocks, out-of-grid evaluation times and confirming evidence not ending at the last evaluated bar.
- A condition cannot be confirmed by a candle whose open-to-close duration is inconsistent with the selected interval, or whose trade count is fractional; audit of existing confirmations also rejects the malformed candle.
- A corrupt saved viewport count (NaN or ±Infinity) normalizes to a bounded window instead of coercing array slicing into an empty range.
- RVOL20 abstains when any of the twenty reference volumes, or the inspected volume, is negative or non-finite. It never averages an invalid row into a positive baseline.
- Identical exchange candles are idempotent; conflicting valid OHLCV versions sharing an interval cause the analysis to abstain, rather than making a last-write-wins quote.

Two assertions were also added to the existing watch-anchor test for fractional timestamps.

**Test truth:** these cases are committed but **not executed on this head**. GitHub Actions still reports startup_failure before starting jobs (workflow run 41614196609 for commit 2e27e3fe; check newer heads separately). The previous 67 algorithm tests / 18 browser checks do not validate these changes. Full Vite/Nitro build, scoped Charts typecheck, auto-chart unit tests, scoped lint and Playwright must be rerun in an authorized environment before merge or any public V10 claim.

**Preview reality:** existing Render V10 visual review hosts screenshots, not the working React interface. Creating the actual V10 Render Static Site from this private repository failed at repository authorization, before compilation. An attempted separate Vercel preview build returned HTTP 402 (resource_creation_blocked, overdue team balance). Do not present either as an interactive V10 deployment. No running service, production deployment, payment settings, database or secrets were changed here.

## 2026-11-03 — evidence lens and explicit chart navigation

- Selecting an automatic drawing directly on the candle chart now keeps the current viewport and zoom **and reveals the short explanation inline without opening the mobile Inspector sheet**. Previously every selection forcibly re-centered on the object's anchor range and opened the full detail panel. Why? explicitly opens the full Inspector; Find anchors deliberately recenters.
- The selected construction has a compact responsive, RU/EN on-chart-adjacent explanation strip, using exactly the existing `describeChartObject` text (no second signal or probabilistic model): label, state, observed price, confirmation time, number of exact anchors and a short causal explanation. The strip offers Why? (Inspector), Find anchors (explicit navigation) and Clear.
- A pure `chartObjectFocusViewport` function matches actual candle close timestamps rather than relying on stale cached anchor indices, and refuses to move when anchors are unavailable. This is navigation only; it is not historical replay or an independent engine.
- Added two focused unit test cases for unchanged on-canvas view, explicit anchor navigation, unavailable/rolled-off anchors and current-end behavior. Added built-app browser assertions for selection without chart-jump, grounded explanation, explicit Why? action, clear-selection interaction, plus an Android-emulation case verifying no automatic full-screen overlay on selection.

**Current verification:** code and assertions are committed; the new head has not passed a fresh unit/typecheck/Playwright run. GitHub Actions currently yields a pre-job startup_failure. Retain Draft and keep main/production untouched until the build and browser checks are possible. The old Render Monolith/V9.1 URL is not evidence of a deployed V10 React interface.

## 2026-11-03 — chart label declutter, touch gesture isolation and last-close navigation

The existing V10 React canvas (not a static screenshot) has three incremental UX improvements in PR #704:

1. **Collision-aware S/R labels:** The new pure `src/domain/chart-label-layout.ts` packs visible support/resistance label badges vertically, reserves the nearest position for user-selected evidence, and omits lower-priority labels if the available plot height is exhausted. The observed S/R price, horizontal line and underlying object are never moved or deleted. Displaced badges draw a thin connector to their original price line. Rendered labels expose diagnostic attributes for browser QA. Actual levels outside the price viewport remain in the Inspector.
2. **Android touch gestures:** Once a multi-pointer pinch starts, the remaining pointer cannot silently turn into a horizontal pan or manual drawing until *all* fingers have lifted. Multi-pointer capture is requested defensively. Touch movement does not leave a phantom mouse crosshair; pen/mouse candle inspection is unchanged.
3. **Return to last closed bar:** A historical-pan provenance banner now includes a one-tap latest-closed action that clears the panned end timestamp while preserving the selected zoom. This is not a live tick quote and is distinct from Reset viewport, which restores the default bar count.

**Regression additions awaiting execution:**
- Pure unit cases check label density, selected priority, deterministic ordering, exhaustion behavior, valid edge-of-plot badges and hidden off-plot labels.
- Browser checks inspect price-label separation at 360, 390, 768, 1440 and 1920 px.
- Android-emulated pointer checks exercise partial finger release after a pinch, ensure no phantom pan, and verify that a *new* one-finger pan still works.
- A navigation check preserves chart candle count on return to the last closed candle and removes the historical-pan warning.

These are source changes and test assertions, **not a newly verified passing test suite**. Latest PR GitHub Actions jobs continue to report pre-job `startup_failure`; an independent current-head typecheck/Playwright execution and physical phone test are still required. Keep the PR draft and production unchanged. The separate Render visual-gallery URL is not this interactive React build.

## 2026-11-03 — BOS/SHIFT evidence visualization and Inspector causal trail

**Code in draft PR #704:**
- `src/domain/chart-structure-visual.ts` maps a canonical `structure_event` to an observable broken-pivot boundary and the *exact closing candle* that passed it, using candle timestamps rather than stale anchor indices. The visualization abstains if a necessary pivot/closing candle is unavailable or its event timestamp falls outside the displayed viewport. Never synthesizes price points.
- `src/components/charts/veto-charts-canvas.tsx` draws a short causal rail: previously confirmed pivot level (dashed horizontal segment), actual closing candle (vertical bridge) and a dated BOS ↑/↓ or SHIFT? ↑/↓ marker. The two states use distinct navy vs lilac presentation, not BUY/SELL coloring. The most recent event label and any explicitly selected event are shown; older events keep their marks without repeating a wall of text.
- `chartObjectLabel` gives localised RU/EN explanatory labels while retaining canonical `BOS_*` and `SHIFT? *` machine strings for tools, provenance and export. **SHIFT? remains CANDIDATE**, not CONFIRMED.
- The Evidence Inspector now shows two observed data points in order: pre-confirmed swing level and actual event close, together with explicit limitations. It reuses canonical anchors and does not create a second model.
- Offscreen structure events are omitted from chart drawing (but remain in the Inspector and export), so a historic BOS cannot appear at the right-hand edge of an unrelated visible date.

**New regression assertions (not yet executed on the latest head):** exact pivot/close timestamps and prices, non-mutating projection, no pre-confirmation or offscreen event, invalid/missing anchors fail closed, candidate cannot be upgraded to confirmed by visual rendering, Inspector two-step proof, and interactive chart geometry matching JSON evidence export. Existing current-head typecheck, Playwright and Android tests remain required. GitHub Actions pre-job startup failures are a build execution blocker, not evidence of test success. Keep this PR draft and production unchanged.

## 2026-11-03 — retrospective BOS/SHIFT checkpoints in Time Machine

**Implemented on the existing V10 React workspace, draft PR #704:**

- `src/domain/chart-event-study.ts` derives two exact *closed-candle* checkpoints for a canonical BOS or SHIFT? event: the candle immediately **before** the observed event and the candle whose close was observed beyond the previously confirmed pivot. It rejects missing pivots/events, contradictory structure evidence, too-early history and unsafe candle times. It is a retrospective navigation index, not a model forecast and not a saved prediction.
- The Evidence Inspector's observed swing/close proof now offers explicit **Before event** and **At confirmation** actions when sufficient closed-bar history exists. These are typed `ChartUIAction.event_study` commands and must pass the current context and object validator; stale IDs or unsupported phases are ignored.
- Time Machine retains a *browser-local, ephemeral* study context across the two checkpoints and can switch between them without fetching data or moving into a different symbol. Every checkpoint uses `buildChartReplayWindow` and recomputes AutoCharts, market structure and evidence objects from the prefix ending at that candle, **not** the later analytical snapshot.
- The retrospective study strip explicitly discloses the after-the-fact selection. Its metrics (last closed price, RSI14, directional bias and selected-event visibility) come from the currently reconstructed cursor. At the pre-event cursor, the selected event is absent from the analytical objects; at confirmation it can appear only when independently verified by that historical slice. No event-study metadata is injected into the JSON analysis export, avoiding misleading future context inside a before-event evidence file.
- Replay actions retire conditional current-snapshot scenarios. Return to current and market/timeframe changes clear the event-study state, and generic Replay navigation clears it as well. User drawings remain hidden during Replay as before.

**Regression assertions added but not yet run on this commit:** exact adjacent timestamps; prefix-only state before and at event; stale/unknown action rejection; early/missing/contradictory event abstention; future-candle mutation invariance; built-app browser check that the before-cursor exported JSON excludes the future event, the confirmation export includes it, and both analyses end at their own close times. Mobile layout for the new strip is covered by responsive CSS but still needs real Android device review.

**Verification gap:** GitHub Actions has repeatedly failed before starting any job (`startup_failure`). No current-head unit, TypeScript, production bundle or Playwright pass is claimed. Keep PR #704 draft and do not merge or alter existing production services until a genuine build/test run succeeds.

## 2026-11-03 — two-column retrospective event analysis and Render access

This iteration adds a first-class **before/at confirmation** comparison inside the existing VETO Charts V10 Time Machine. It does not create a second app or modify the production deployment.

- New `src/domain/chart-event-comparison.ts` recomputes technical analysis, structure, canonical evidence and conditional scenarios **twice**, independently, using two separate prefixes ending at the exact pre-event and confirming closed candles. The before computation receives no candles from/after the later event. The event is rejected unless the later recomputation independently reproduces the selected canonical object, its price, swing boundary, timestamp and candidate/confirmed status.
- The comparison displays close, RSI14, ATR14, directional bias, structure event count, selected-event visibility, and conditional upward/downward trigger levels in two columns. Triggers are retrospective scenario reconstructions, **not** actually recorded forecasts. Later observations are explicitly labelled as hindsight when the active chart is at the before-event cursor.
- A dedicated, explicitly retrospective JSON export contains provenance, original event ID, both fixed checkpoint summaries, price change, `recordedForecast: false`, and `serverSigned: false`. The ordinary cursor-evidence export still only contains the actual point-in-time analytical prefix, never the future comparison data.
- Comparison view refuses to display any numeric summary when the selected event cannot be reproduced or the source timestamps/checkpoints disagree. A separate warning replaces the table.
- New tests cover independent-prefix calculations, comparison invariance to edits to future candles, fail-closed checks on revised swing/event evidence, non-reuse under a different market, and the browser export receipts. Responsive no-overflow/Android verification remains pending.

**Render deployment limitation, independently checked with the connected Render account:** `My Workspace` exists, but requesting a *new* isolated static site from `https://github.com/margaryanlabs/decision-command`, on branch `feat/veto-charts-v10-hybrid-20261103`, with auto-deploy off, returned HTTP 400: **repository URL is invalid or unfetchable**. No new service was created. Existing Render services are connected to other repositories and must not be substituted or presented as a functional V10 preview. Render must first receive explicit GitHub repository authorization. After access is repaired, the intended isolated review build is `npm ci --no-audit --no-fund && npm run typecheck:charts && npm run test:auto-charts && npm run build:charts-render`, with publish path `dist/charts-review`.

**CI:** GitHub Actions continues to show `startup_failure` before test execution on prior V10 revisions. The latest commit still needs an actual typecheck, all unit tests, Playwright on Android/desktop, source availability check and publish smoke test. Do not merge this draft PR or change production without those gates.

## 2026-11-03 — chart-first event comparison, replay caching and render build guard

The existing PR #704 has additional *unmerged* changes:

- The retrospective two-snapshot comparison is now collapsed by default in an accessible native HTML `<details>` control. The summary keeps a precisely labelled **observed closing-price Δ**, and the full nine-row comparison and JSON audit export open only when requested. This retains the chart as the dominant mobile surface and reduces default scrolling.
- Repeated Time Machine `before`/`at` jumps now reuse the exact original frozen `replay.rows` array and original fetch timestamp rather than copying data on each click. `compareChartEventStudy` remains memoized against this frozen input. This is both a mobile performance improvement and a guard against blending later live polling into a retrospective comparison.
- A new unit test reconciles each historical scenario trigger against independent `context(bars, checkpoint)` calculations and compares full RSI/ATR, direction, close, and structure-event counts. Browser tests open the details explicitly, compare fixed retrospective columns after switching the active replay cursor, and validate the separate comparison export and the strict point-in-time ordinary export.
- The Render artifact preparation script now fails its build if the generated Vite JavaScript is missing *any* of the actual interactive chart, event-study, side-by-side comparison, or exchange `candleSnapshot` feature markers. This makes it harder to accidentally publish a poster gallery while claiming it is V10.

**Real deployment blocker rechecked:** `My Workspace` Render has no service connected to `margaryanlabs/decision-command`. A new isolated static site with autoDeploy off and that private repository URL was attempted again, but Render responded HTTP 400 **invalid or unfetchable repo**. No new site was created, and existing production and screenshot previews were left unchanged. GitHub repository authorization in Render is required before a genuine interactive link can be validated. No latest-head TypeScript, Node test, bundle build, or Playwright success has been claimed; prior GitHub Actions runs fail at `startup_failure` before jobs execute.

## 2026-11-03 — independent preview QA without the VETO backend

**Preview security:** `review/charts/vite.config.ts` uses only `review/charts/public/` rather than copying the entire production `public/` tree. Its sole allowed asset is `veto-mark.svg`, byte-for-byte equal to the main VETO mark. `tests/veto-charts-preview-contract.test.mjs` enforces the asset whitelist, React entry point, source fidelity, and required JavaScript bundle markers. This test is now included in `npm run test:auto-charts`.

**Independent build gate:** `npm run qa:charts-v10` chains `typecheck:charts`, `test:auto-charts`, and `build:charts-render`, without running the enormous VETO monolith `prebuild` pipeline. `npm run qa:charts-v10:browser` adds the isolated browser smoke test; alternatively run `npm run test:charts-review-browser` against an already-generated Vite artifact after `npx playwright install chromium`. No Nitro `.output`, Railway, Supabase, production session or live secrets are required.

**Actual isolated browser smoke target** (`tests/veto-charts-review-browser.mjs`):
- Serves `dist/charts-review` through local Vite preview, at `127.0.0.1:4321`, with an unmodified captured BTC/4H exchange response intercepted **only inside Playwright**.
- Verifies the actual React chart and last CLOSED candle at `/` and `/veto-charts/`, logo asset on the restricted public path, original render/no runtime errors, before/at historical event reconstruction, absence of future BOS evidence from the previous-candle JSON export, and a dedicated explicitly retrospective comparison export.
- Checks 390px mobile viewport overflow and the collapsed-by-default nine-row comparison.
- The test has a finite process lifetime and terminates Vite and Chromium on completion/failure.

**Verification performed independently this turn:** 14 direct source-logic smoke assertions using `chartStructureBreakVisual` and `buildChartEventStudy` (with type-only TS syntax stripped inside a temporary JS harness) passed; 10 direct source-logic smoke assertions using `layoutChartPriceLabels` passed; 9 repository source-contract checks against files fetched on the current branch passed; the new Playwright smoke file passed an isolated JavaScript syntax parse. These checks **do not** substitute for `tsc`, installed-dependency Node tests, Vite build or an actual Playwright browser run. None of the latter was possible in this isolated execution environment because the private repository is not available locally, GitHub Actions is failing before jobs start, and Render still cannot clone it. Treat this PR as unverified for release.

**Deployment:** the intended standalone, public V10 review still requires Render Git integration access to `margaryanlabs/decision-command`. A prior Render create request with `autoDeploy: no` returned `invalid or unfetchable repository`; there is no confirmed interactive V10 URL. Never substitute a screenshot gallery, the older monolith preview or another project for this release.

## 2026-11-03 — continuity-safe BOS study and verified Vercel billing blocker

**Newly found and repaired causal issue:** a historical candle array may contain a gap despite the preceding *loaded entry* being adjacent by index. Previously a BOS/SHIFT retrospective study called it "the preceding candle" and computed a single-event close delta across the gap. `buildChartEventStudy` now verifies the exact timeframe in milliseconds (`AUTO_CHART_INTERVALS[object.interval]`) between the last closed bar and the BOS confirmation, and requires the broken pivot's original confirmation candle to be present in the observed data. The downstream independent `compareChartEventStudy` also verifies that elapsed time matches the requested market interval rather than relying on array adjacency alone. Missing observations cause abstention; they are never interpolated.

- New `tests/veto-charts-v10.test.mjs` assertions drop the previous event candle and the pivot confirmation candle independently, check the correct BTC/4H interval, and reject a forged checkpoint as a one-candle change.
- In the Evidence Inspector, when a study cannot be verified, a restrained explanatory note appears instead of a missing button without explanation. This makes data gaps visible to the user.
- An independent direct source-code smoke execution for the revised event-study and structure-visual algorithms passed **11/11** synthetic 4H tests, including absent prior candle, missing pivot confirmation, wrong timeframe, candidate/confirmed mixups and historical visibility boundaries. This is limited and does not establish a TypeScript build or browser pass.
- The repository's exact captured BTC/4H fixture was inspected: 241 original bars have **zero** gaps between consecutive candle close times; the continuity requirement therefore should not suppress ordinary fixture studies. Full unit and Playwright tests are still pending.

**Hosting update:** Connected Vercel team `margaryanlabs` has an established GitHub integration for the private `margaryanlabs/decision-command` repository, so authorization is not the Vercel blocker. A request to create a *new, separately named preview* (`veto-charts-v10-qa-20261103`) from the exact PR #704 feature commit, with `target: "preview"`, an isolated `vite` project, `npm run qa:charts-v10` build command and `dist/charts-review` publish output, failed with **HTTP 402 `resource_creation_blocked`**: the team has an overdue balance and must have a valid payment method to reactivate. **No Vercel preview project or deployment was created; existing production projects are unchanged.** Do not claim the preview URL is available or attempt to bypass payment/billing controls.

## 2026-11-04 — ESM test runner repair and causal volume participation

**Fix verified on the stated runtime:** two recently added analytical modules used extensionless relative ESM imports. Vite bundling would resolve them, but Node v22 `--experimental-strip-types` (the actual `test:auto-charts` command) cannot locate `./auto-chart-analysis` without the `.ts` suffix, causing module-resolution failure before any tests run. The problem was independently reproduced under Node v22.16.0 using a temporary pair of .ts modules, then fixed in `chart-event-study.ts` and every runtime relative dependency in `chart-event-comparison.ts`. A permanent `tests/veto-charts-preview-contract.test.mjs` assertion guards against reintroducing extensionless runtime imports. All 16 PR-changed domain modules were statically inspected for runtime relative imports; no remaining extensionless runtime path was identified. **This does not establish that the full test suite has executed.**

**BOS/SHIFT participation context:**
- Each independently reconstructed closed-candle snapshot now includes the actual exchange-reported **base-asset volume** and **RVOL20** (last candle volume divided by the previous *20 closed bars*), sharing the existing `chartCandleInspection` rule. Missing, invalid, negative or zero volume baselines return null rather than misleading numbers.
- The event summary also includes `eventImpulsePreAtr`: the *absolute close-to-close event change divided by ATR14 of the PRE-EVENT candle*. The denominator cannot use ATR observed after the event, so it avoids revising the baseline with the event's own volatility.
- UI comparisons are expanded to 11 columns-by-row measurements, but remain collapsed by default. The JSON receipt adds `eventImpulsePreAtr` and each snapshot's actual `volume` and `relativeVolume20`; no prospective forecast or success-rate claim.
- Existing domain tests and both browser acceptance files now assert the participation data, pre-event ATR normalization, 11 metrics, and provenance. Captured BTC/4H RVOL code was *directly executed* in a temporary isolated JS harness constructed from the repo's actual `chartCandleInspection` implementation (with only TypeScript annotations stripped), against the real captured 4H fixture: **7/7 targeted assertions passed** including future-candle invariance, negative-volume rejection, and zero-baseline abstention.

**Remaining release gates:** run `npm run qa:charts-v10:browser` on a clone with dependencies installed, verify the resulting Vite build, and inspect the deployed interactive review at both desktop and 390px Android. No such full run was performed. GitHub Actions previously failed before jobs started; Vercel rejected preview creation with `402 resource_creation_blocked` on team billing, and Render lacks private repository access. No production deployments were changed.

## 2026-11-04 — Replay refuses contradictory OHLCV revisions

**Cause and fix:** `buildChartReplayWindow` formerly used `new Map(observed.map(([openTime, bar])))`. If a provider snapshot contained **two different candles for the same open time**, the last value silently overwrote the first *before* `analyzeAutoChart` could apply its strict duplicate-integrity rule. A purported historical snapshot could therefore become a credible-looking replay assembled from contested prices.

The canonical Replay path now:
- Excludes still-forming or invalid-time bars using `fetchedAt`, without letting those bars revise an earlier checkpoint.
- Deduplicates byte-equivalent candle observations for the same open time without adding extra bars or votes.
- Rejects the **entire Replay window** (empty candles, cursor `-1`, total `0`) if any pair of closed provider candles with the same opening time disagrees on closing time, OHLC, volume or trade count. No "last write wins" or per-cursor laundering.
- Continues sorting valid out-of-order candles by open time, keeping replay navigation deterministic.
- The UI historical status banner now explicitly warns that analysis is withheld when an active replay cursor has incomplete/unverified evidence, instead of displaying the normal successful historical-reconstruction notice.

**Regression:** `tests/veto-charts-replay.test.mjs` checks conflicts inserted before, after and within a candle series, including conflicts after a selected replay cursor; `tests/veto-charts-v10.test.mjs` verifies the before/confirmation historical comparison returns `null` rather than exporting a false receipt; `tests/veto-charts-review-browser.mjs` includes a captured BTC/4H duplicate-revision response and asserts the real React UI refuses `READY`. Directly executing a JS-transcribed copy of the actual checked-in Replay function against synthetic candle data passed **10/10 focused checks** for deterministic sorting, cursor timing, duplicate conflicts, identical duplicates, invalid fetch times and unfinished candles. Both added `.mjs` test files were parsed for JavaScript syntax. The full Node test runner, full TypeScript build and Playwright have **not** run successfully.

**Release status:** PR #704 is still draft and not merged. Earlier GitHub Actions jobs failed at runner startup. Vercel preview creation was denied by billing (`402 resource_creation_blocked`); Render cannot clone the private repository. No public functional V10 URL was produced or claimed, and production remains unchanged.

## 2026-11-04 — frozen Replay avoids live polling work; controlled playback

**Performance issue resolved:** the immutable historical replay used a `useMemo` dependency array containing live `clock`, live `closed` candles, the latest `current.fetchedAt`, and mutable source-error state. Even while paused, a 15-second wall-clock tick or 60-second market poll regenerated historical windows, technical indicators, structure and chart objects. This wasted CPU/GPU rendering on mobile and risked visible latency for crosshair and swipe interactions. `VetoChartsExperience` now explicitly separates *frozen* `replay.rows/index/fetchedAt` from the *live* row/clock/fetch/error dependencies, using the latter only when Replay is **not** active. An immutable replay checkpoint is rebuilt only after an intentional cursor change or market/timeframe exit. The live market continues to age correctly and refresh behind the scene, and a live provider error never downgrades a past validated frame.

**Functional Time Machine control:** an accessible, compact `1× → 2× → 4× → 1×` playback-speed control now changes step pacing (900, 450 or 225 ms) without skipping candle indexes or moving the historical cursor on speed selection. The speed resets to `1×` on a different market/timeframe. Styling is restrained to preserve the mobile chart and keyboard focus outline. The existing frozen historical provenance and any active event-study comparison are untouched by changing speed.

**Pending browser QA:** the standalone, source-backed `tests/veto-charts-review-browser.mjs` now checks the full speed cycle without moving the cursor while paused, confirms that Play actually advances observed close times, and covers **live provider correction while Replay is frozen**. It exports the before/after historical JSON receipts and compares `asOf`, candles, chart evidence and cursor timestamps; it additionally returns to the live market and verifies the revised exchange candle did load, avoiding a false-positive test of a broken refresh. These scenarios have been added but **not executed in Chromium** (GitHub Actions start-up failures and existing hosting/billing blockers). Local source and review test syntax/structure inspection passed; that does not prove production runtime behavior.

**Safety:** PR #704 remains draft and unmerged. Existing production app services, public domains, other previews, data infrastructure and paid host accounts were not changed.

## 2026-11-04 — pointer-anchored zoom and crosshair frame scheduling

**Why it mattered:** both pinch-zoom and Ctrl/Alt-wheel zoom historically scaled around the rightmost rendered bar, not the time under the user's fingers/cursor. On a 390px screen, the candle a researcher is inspecting could move rapidly out of the gesture's focal region. Each high-frequency pointermove also called React state updates for crosshair lines and OHLCV hints, potentially causing unnecessary chart render churn.

**Implemented in PR #704 only:**
- Added the pure `zoomChartViewportAt(rows,view,factor,sourceFraction,targetFraction)` in `chart-viewport.ts`. The anchor is chosen from the observed original candle window and the **initial** gesture fraction; each frame adjusts chart end time and count against that original view. `targetFraction` tracks the moving midpoint so two-finger translation also pans. Out-of-range ratios and empty windows fail closed, and index bounds never extend beyond the observed candles.
- The Android SVG pointer handler records a two-finger initial midpoint and uses the **current** midpoint for zoom + translation. It ignores under-1% distance/position jitter and does not start single-finger panning before the 6px movement threshold. Existing cancellation safeguards still prevent a leftover touch after a pinch from turning into a rogue pan.
- Ctrl/Alt-wheel zoom now uses `zoomChartViewportAt` to preserve the candle underneath the mouse cursor rather than shifting the chart toward the last candle.
- The SVG crosshair update now coalesces high-frequency mouse/pen pointer moves with one `requestAnimationFrame` update per frame, cancelling queued frames on viewport changes, drawing-tool changes, source close-time changes, pointer leave/cancel, touch completion and unmount. OHLCV evidence is still computed from observed closed candles.
- Tests extend `tests/veto-charts-v10.test.mjs` with three pinch starting fractions, three zoom factors, target translation, invalid inputs and no unobserved future bars. `tests/veto-charts-browser.mjs` adds Chromium pointer-matched Ctrl-wheel, mobile CDP two-finger center anchoring and ghost-hover cancellation checks. These browser scenarios are **added but not yet executed**.
- An isolated execution of the actual `chart-viewport.ts` source with only TypeScript annotations removed passed **16/16** anchored zoom, translation, and input-bound checks. This is not a full `tsc` run, Vite build, or Playwright run.

**Release state:** GitHub PR #704 remains Draft/unmerged. GitHub Actions previously reported `startup_failure`; Vercel rejected deployment with a team-overdue-balance `402`, and the private repository was not fetched successfully by Render. No functional interactive V10 deployment URL has been validated, and no production services have been changed.

## 2026-11-04 — stable candle geometry and resilient manual drawing workflow

**Crosshair runtime optimisation:** before this change, each `requestAnimationFrame`-coalesced hover caused the `VetoChartsCanvas` React render function to rebuild every candle body/wick and every volume rectangle, even when the market rows and viewport had not moved. That is unnecessary work on budget Android hardware and especially costly in 4x Time Machine playback. The canvas now memoizes these two static SVG element arrays as `candleMarks` (keyed by the observed window geometry) and `volumeMarks` (by geometry and height). They retain their JSX identities across pointer-only renders; changing the time window, actual candles or responsive dimensions correctly recomputes them. A timestamp-to-index map is built once per chart geometry instead of calling a linear `findIndex` repeatedly for chart-object anchors. The existing frame-coalesced crosshair is kept.

**Drawing robustness:** the first anchor of an unfinished *user-created* trendline is no longer deleted merely because the live market adds a newly closed candle. The draft survives when its anchored candle remains available, but is cleared when its candle is no longer in the loaded history, when the tool is changed, when Replay begins, or when the market/timeframe component remounts. Manual drawing SVG controls now expose `aria-pressed` and activate on both Enter and Space, following the automatic objects' keyboard convention.

**Added QA:** `tests/veto-charts-preview-contract.test.mjs` statically guards the memoized JSX geometry against accidental reintroduction of per-hover rebuilds. The isolated live-React review browser test compares all rendered candle and volume layer rows before/after a series of crosshair moves, and tests that a manual first-anchor draft survives a previously unfinished real BTC/4H candle closing on the fixture clock (then creates a complete line). The full VETO browser acceptance tests now cover Space keyboard selection. **These Playwright scenarios were added but have not been executed in Chromium.**

**Checks executed in the connected repository environment:** 16/16 source-contract and JavaScript parsing checks passed against the latest branch files, including all updated `.mjs` test entrypoints and the expected geometry/drawing controls. This is not equivalent to `npm run typecheck:charts`, a Vite production build, or a real device performance measurement. No FPS improvement is asserted without browser profiling. An isolated TypeScript compiler check of the new timestamp-index `Map` inference passed with strict TS configuration.

**Release isolation:** All changes are inside PR #704. Do not merge without complete UI and compilation verification. Existing production hosts, databases and other sites have not been modified.

## 2026-11-04 — editable, verifiably anchored A/B manual drawings

**Goal:** V10 already displayed user-created trendlines but only edited their prices through the toolbar; users could not move A/B to another observed candle in the chart. This pass adds direct interactive editing to the **existing real** `VetoChartsCanvas` and `VetoChartsExperience` rather than creating a separate demo.

**New behavior:**
- Selecting a manual horizontal level or trendline exposes its **A / B** anchors as readable, keyboard-focusable SVG controls. Targets are 26px diameter on desktop and 34px on mobile; CSS `touch-action: none` prevents Android scrolling from stealing a handle drag. Other chart gestures remain separate.
- Pointer-captured dragging moves only the selected anchor, mapping horizontal position to the actual loaded closed candle and vertical position to a positive observed chart price. The original line remains as a subtle dotted ghost until release; a live price readout and A/B visual markers show the proposed annotation.
- `moveManualDrawingAnchor` is a pure validator that rejects missing/unclosed/fabricated candle timestamps, nonpositive or nonfinite prices, nonexistent anchor indexes, and two trendline endpoints collapsing onto the same candle. The caller checks the latest market/timeframe and current source again before committing.
- On pointerup a successful movement becomes **one** undoable drawing-history edit rather than per-frame commits. Pointer cancellation rolls the visual draft back without storing changes. Additional pointers cannot pan or pinch the chart while one user handle is held.
- Selected handles also support left/right arrow keys to move by exactly one **visible closed** bar and up/down to change price with a bounded manual step. Inline price fields now show A/B UTC timestamps and a concise drag/keyboard hint; the numeric editor re-synchronizes after Undo/Redo or a canvas drag, without overwriting an unsubmitted typed value on ordinary re-renders.
- User drawings remain browser-local and are excluded from point-in-time Replay and all claims of recorded historical evidence. Historical Replay shows neither user lines nor their interactive controls; neither production market orders nor automated structural evidence is modified.

**Checks completed:** the actual new TypeScript validation function (transcribed to JS by removing only type annotations) passed **15/15 synthetic edge cases**; against the committed captured Hyperliquid BTC/4H fixture it passed **8/8 targeted integrity tests** including rejection of the unfinished newest bar and missing prices/timestamps. Domain test assertions cover exact timestamps, immutability, non-overlapping endpoints, and one Undo per drag. Playwright review-browser cases were added for A/B mouse drag, original-line ghost, independent B keyboard edits, Undo/Redo and synchronized numeric form, Android CDP touch drag with chart viewport unchanged, touchCancel rollback, and hiding drawings in Replay. **Browser cases are committed but not yet executed**; no real-device/FPS claim is made.

**Remaining gate:** run `npm run qa:charts-v10:browser`, validate desktop/390px layouts, and check actual touch capture in Android Chromium. GitHub Actions has previously failed during startup and Vercel/Render preview deployment is blocked by existing account/repository permissions. All work is isolated to draft PR #704; production remains untouched.
