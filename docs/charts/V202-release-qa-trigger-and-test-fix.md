# VETO Charts V202 — release workflow route + regression correctness

Date: 2026-11-15. Stacked on V201 commit `2e49fa2743737dd4bd4fb04ad9a70b9c7698b30a`. **Draft only. No merges or deployments.**

## Problem verified (not speculation)

1. `.github/workflows/ci.yml` handles `pull_request.branches: [main]` and pushes to `main` only.
2. The full Chromium release workflow `.github/workflows/veto-charts-release-qa.yml` handles `feature/veto-charts-*`, release and qa branches but omitted the actively used `feat/veto-charts-*` and `integration/veto-charts-*` PR base patterns.
3. Therefore the open V194/V195/V196 drafts targeting `integration/veto-charts-v177-work-research-paper-20261114`, and V197–V201 stacked drafts targeting `feat/veto-charts-*`, **did not match the intended full Charts release QA base filter**.
4. GitHub Actions run `43727042985` separately reported `startup_failure`, had **0 jobs**, and displayed workflow path `BuildFailed` / unknown event. Exact underlying runner/billing/platform cause cannot be determined from this record. A missing branch filter does not alone prove the cause of this infrastructure failure.
5. V198's committed test `tests/veto-charts-v198-mobile-command-bar.test.mjs` expected the literal string `event.key==="Escape"` while the actual safe Escape handler intentionally uses an early-return `if(event.key!=="Escape")return;`. The test failed on equivalent behavior rather than on a broken menu.

## Code changes

- Release QA `pull_request.branches` includes the active `feat/veto-charts-*` and `integration/veto-charts-*` patterns **in addition to** existing `feature/`, `release/`, `qa/` and `main`.
- Full release workflow explicitly runs `npm run test:charts-ux-staging` when the V201 candidate is present. This is a **mandatory, fail-closed** step with no `|| true` or `continue-on-error`. For earlier PR revisions without V201 it prints a non-successful candidate-nonexistent notice while the rest of release QA still executes.
- V198 Escape test now asserts the **actual guard, preventDefault and state close sequence** together; existing assertions for refocus, outside click and disabled venues remain.
- Existing `tests/veto-charts-release-trigger-contract.test.mjs` adds tests for both base patterns and the non-optional UX gate.
- `package.json` now includes the release-trigger contract test alongside the **8 V194–V201 UX suites** in `test:charts-ux-staging`, already called by standard `prebuild`.
- No modification to the separate SSR `build:charts-server-v124`, Exchange, HELIX, Paper logic, Supabase, auth, market data, quotas or production.

## Checks performed

- Fetched all eight V194–V201 test files and their required current-head source via GitHub connector; evaluated their original assertions against the **exact retrieved code** with a minimal isolated JS test shim. Before fix: **41/42 passed**, only false V198 Escape assertion failed.
- After V198 test fix, re-evaluated V198 assertions: **6/6 passed**. The other seven suites' source code did not change in V202, so the aggregate isolated assertion count is **42/42**.
- Re-evaluated the six existing + new release-trigger-contract assertions on the updated exact YAML and test text: **6/6 passed**.
- **LIMITATION**: This local JS assertion execution is not the native Node `node --test` runner on a checked-out repository. It does not compile React, run the complete Vite build, or verify browser interactions or true GitHub Actions CI. Do not call it full CI or a production-ready test receipt.
- GitHub Actions may still fail at startup for account/quota/permission/platform causes; **this change only fixes the workflow filter and regression code**.

## Release checklist / handoff

1. Confirm workflow update exists in the **PR base branch** or protected release branch. Adding this YAML to a head feature branch alone does not guarantee GitHub triggers a currently open stacked PR; PR workflow eligibility is determined using event/base configuration. Arrange an authorized release-manager merge/retarget once the implementation is accepted.
2. Investigate GitHub Actions billing / disabled Actions / permissions / quota if `startup_failure` persists, then confirm a run has **nonzero jobs** and actual test output.
3. On exact current candidate SHA, run `npm ci`, `npm run typecheck:charts`, `npm run test:charts-ux-staging`, `npm run build`, then Playwright mobile Chromium and staging URL review.
4. Verify mobile screens 320/360/390/430/Fold, light/dark, Mode→Lens→Decision→Time Machine→More, closed candle UTC and server Paper ledger.
5. Review all other parallel branches with the central release manager and confirm no duplication of V194–V201 changes. Never auto-merge or force-push.

**RELEASE = NO-GO** until full app tests, build, mobile QA and a valid deployment receipt are available.
