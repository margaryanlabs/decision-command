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
