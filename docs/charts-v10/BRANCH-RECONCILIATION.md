# VETO Charts V10 — branch reconciliation and release truth

Updated: 2026-11-03. This is a **development decision**, not a merge or production release.

## Which branch is canonical?

| Ref | Based on | Role | State |
| --- | --- | --- | --- |
| PR #702 `feat/veto-charts-v9-1-mobile-workspace-20261102` | prior stacked Charts chain | shared V9.1 dependency base | draft |
| PR #703 `feat/veto-charts-v10-hybrid-workspace-20261103` | #702 | **alternative V10 implementation**, retain for targeted comparisons | draft |
| PR #704 `feat/veto-charts-v10-hybrid-20261103` | #702 | **canonical V10 work branch** for subsequent changes | draft |

GitHub compare reports that #703 and #704 **diverge from the same V9.1 base**, rather than forming a parent/child chain. Their React chart engines, object registries, tests and review scaffolding overlap conceptually but were implemented independently. Merging both wholesale would duplicate components and risk overwriting functionality. **Do not merge/cherry-pick blindly.** #703 remains open as a reference; it is not silently incorporated, superseded in git, merged or deleted.

The choice of #704 is a continuity decision: it already contains the canonical object registry, Replay integrity checks, UI actions, V10 mobile shell, and the follow-up bug fixes on its own head. #703 has a distinct validation report (63 unit tests, 24 browser checks), but different check counts do not establish feature superiority.

## Verified before our follow-up changes

The initial #704 author recorded 67 algorithm/unit tests and 18 browser scenarios against an earlier head. The full application `npm run build` remained blocked by **23 pre-existing /auth search-parameter TypeScript errors**; the scoped Charts typecheck and bundler reportedly passed. Physical Android and authenticated shell were not verified. Ask VETO was a bounded rule-based Evidence Assistant, not a connected LLM; local watchers were page-only; preview was not a live V10 URL.

These numbers are **historical reports**, not current green checks.

## Follow-up work on the canonical branch

- Historical replay no longer renders user drawings created after the historical point.
- Manual editing/creation is disabled during Replay.
- OHLCV defaults to the last *visible* candle after pan.
- RVOL20 considers only the 20 predecessor candles and abstains on zero/invalid baseline.
- Current locally stored scenario watches are hidden in replay rather than misrepresented as history.
- Scenario watches require bars to close strictly **after the actual user creation timestamp**. New watches are rejected when the next bar could already have closed since the source anchor; the UI asks for fresh data. Legacy watches with such an anchor remain guarded against earlier bars, with DATA_GAP rather than fabricated confirmations.
- Restored local-watch records must have coherent confirmation status, evidence times and progression; contradictory records are rejected.
- Seven targeted regression tests were added across the follow-up commits.

## Required next gates (not yet passed on the new head)

1. Run full `npm run test:auto-charts` including both affected suites.
2. Run `npm run typecheck:charts` and scoped ESLint.
3. Execute browser tests on actual built React/Nitro app including live/replay, source errors, mobile touch and manual drawing persistence.
4. Address unrelated `/auth` global typecheck errors in a separately reviewed change before `npm run build` is reported as passing.
5. Validate physical Android + authenticated product shell.
6. Only then request an isolated preview deploy, without merging into main.

GitHub Actions currently reports `startup_failure` on PR runs before any test job starts. A failed-to-start run is **not** a failing unit test and **not** a successful build.

## Non-negotiable product boundaries

Price labels must identify the last closed **Hyperliquid USD perpetual** candle, not an invented spot BTC/USDT tick. No invented LLM, push delivery, server outcome journal, scenario probability or order book. Historical reconstruction is not a server-recorded prior forecast. Scenario Watch confirmation is a local observed condition, **not proof of a profitable trade**.

No changes to `main`, database, Research/Calibration, secrets, deployed apps or paid infrastructure were performed in this reconciliation.


## Feature-level cross-review of PR #703 vs #704

On inspection, the two V10 PRs solve largely the same product brief but are **independent competing implementations**, not byte-identical code and not parent/child patches.

- #703: archived 63 passing Charts tests and 24 passing browser checks on its own review head. It keeps Scenario Watch **mounted** while its tab is hidden, allowing page-open/active-market observation as the user navigates the panel. Screenshots: `docs/veto-charts-v10/screenshots/`.
- #704: archived 67 Charts tests and 18 browser checks on the original review head, separate canonical object IDs, Replay/assistant context guards and subsequent integrity fixes. Screenshots: `docs/charts-v10/`. Later follow-up commits are NOT covered by its original green QA report.
- **Ported one demonstrated advantage from #703:** #704's context panel now keeps `VetoChartsScenarioWatch` mounted through Overview/Structure/Evidence/Ask VETO and other workspace tab transitions, hiding the visual controls while preserving its live client-side effect. The browser regression asserts the watch DOM survives tab changes without remaining visible.
- This does **not** constitute a merge of #703. Neither codebase has a verified physical-device test or a connected LLM, and neither is ready to replace production.

Decision rule: keep #704 as continuity branch, harvest **specific verified features only** after regression review; compare user-facing screenshots on the same market/viewport before asserting visual superiority. Do not rank quality by raw test counts (the suites differ).


## Selective parity and safety pass — 2026-11-03

The Work #703 sibling was reviewed at the level of actual React components, test scripts and server tool boundaries. Its useful isolated behaviour was carried into **#704 only**; no whole-branch merge, cherry-pick or deployment occurred.

1. **Persistent local Watch:** keep the watcher mounted across Overview/Structure/Evidence/Ask tabs while the Charts page stays open. UI is hidden off-tab. The watcher is still not a background/remote service.
2. **Runtime tool validation (from #703's design pattern):** parse strictly allowlisted tool names and bounded per-tool arguments before invoking market functions. Reject unknown, trading, extra-field and out-of-range requests. Recheck inside the tool executor.
3. **Contextual display improvements:** select up to four automatic objects from distinct available layer categories before filling with high-ranked duplicates. User selection takes precedence. The ranking is not trading probability.
4. **Separate two identities:** `chartSliceKey` is a deterministic market snapshot unaffected by user selection, while `chartContextKey` also encodes selected evidence to invalidate Ask VETO actions when focus changes. Scenario IDs remain stable on mere selection changes.
5. **Explainable assistant:** selected-object invalidation questions return that object's own rules. `find_bos` excludes SHIFT? candidates from confirmed BOS. Scenario evidence references match only actually used scenario boundaries.
6. **Runtime action safety:** unknown UI action type is rejected, even if it carries valid-looking layer fields.
7. **Visual/interaction guards:** OHLCV hover resets after pan/zoom; mobile browser check now verifies price and metadata element bounds separately from document scroll overflow.
8. **Language:** corrected Russian descriptions of support/resistance trendlines.

The original #703 recorded **63 unit / 24 browser** checks; the original #704 recorded **67 unit / 18 browser** checks. These are not comparable test suites and neither historical report verifies the latest amended #704 head. Along with the seven prior follow-up regression tests, eight more V10 unit tests were added in this parity pass (fifteen post-review unit tests in total), plus two additions to existing browser scenarios. **All new-head tests remain pending execution.**

Do not claim #704 is objectively visually superior: inspect same-data 360/390/1440 screenshots or render both React versions in the same verified test environment before selecting final styling. The decision to develop #704 is an architecture/continuity choice.


## Replay export vs saved Memory — additional integrity boundary

PR #704 now applies the same historical-provenance rule to **JSON/clipboard export** that it already applied to chart rendering: user-created drawings cannot be presented as if they existed at the historical cursor. Export metadata makes the exclusion explicit.

Local Market Memory is not a time-machine ledger. Saving a standard browser observation while replaying a past market slice is blocked; existing records separately display the source candle's close time and when the browser actually saved the record. These guards avoid misleading historical claims and do not constitute a server-signed source of truth.

The sibling PR #703 and older V9.1 remain unchanged. `main`, deployed products, model research and databases remain untouched. Current #704 head still needs tests, responsive browser QA and full application build after CI startup failures are resolved.
