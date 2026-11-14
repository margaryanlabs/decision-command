# VETO Charts — V175 Independent Release Safety Guard
**2026-11-14 · Isolated development only · NO PRODUCTION DEPLOY**

## Canonical deployed baseline
- Repo: `margaryanlabs/decision-command`.
- Render Labs live service: `veto-charts-live`, primary domain `https://vetointelligence.com`.
- Verified latest live SHA at audit: `1ea4a2627e9bb4b348eb5c40fc65479031a37d4f`.
- Parallel developers retain ownership of PR #805 and PR #806. **This branch changes neither.**
- Never merge or deploy this safety branch without separate full QA and operator permission.

## Defect confirmed and corrected in source
The existing `.github/workflows/veto-charts-release-qa.yml` listened to PR bases `main` and `feature/veto-charts-*`, but NOT the consumer branches actually being used: `release/veto-charts-*` and `release-candidate/veto-charts-*`. It could therefore silently skip the full Charts release/browser QA for PR #805 and similar work even if GitHub Actions was otherwise functional.

This branch:
1. Adds real release, release-candidate and QA base patterns to the existing QA workflow.
2. Includes server routes, consumer server libraries, migrations and VETO script edits in path triggers.
3. Runs optional-but-required Scanner and V168–V174 suites when their modules are present in an integration candidate; source presence with no matching research tests causes failure.
4. Adds regression tests for the workflow trigger and safety behavior.
5. Adds an independent, **read-only** merge-compatibility gate that rejects divergent bases, overlapping independent changes (including rename-vs-edit), or high-risk source edits without human QA.
6. Replaces the former unbounded `request.text()` billing/webhook body reader with a strict streaming byte limit and malformed UTF-8/Content-Length rejection, without changing route signatures or enabling payments.

The branch-comparison gate DOES NOT approve a production release even when it returns exit code 0. A clean comparison means only that no *automated structural* blocker was found. Owner A/B, SSR, source-integrity, browser, financial/strategy and payment QA still apply.

## How to run after fetching exact refs
```sh
git fetch origin release/veto-charts-v134-production-candidate-20261111
git fetch origin qa/veto-charts-audit-fixes-20261114
git fetch origin feature/charts-v168-decision-protocol-20261114

node --test tests/veto-charts-branch-integration-gate.test.mjs tests/veto-charts-release-trigger-contract.test.mjs
node --experimental-strip-types --test tests/veto-charts-request-body-limits.test.mjs

node scripts/veto-charts-branch-integration-gate.mjs \
  --base 1ea4a2627e9bb4b348eb5c40fc65479031a37d4f \
  --heads origin/qa/veto-charts-audit-fixes-20261114 origin/feature/charts-v168-decision-protocol-20261114
```

**Expected today:** #805 descends from the audited live SHA; #806 originates from an older V155 branch. Both touch `src/components/charts/veto-charts-experience.tsx`. The integration check should block until the V155→production divergence is reconciled, source UX fixes are preserved and full QA passes.

## What this patch cannot solve itself
GitHub Actions currently reports `startup_failure` with zero jobs across repository runs, so even a corrected workflow cannot provide green CI yet. Repository owner must review Actions account billing/usage/plan and runner permissions; do not interpret zero jobs as either passing or failing product tests.

Other unresolved P0/P1 release blockers:
- P0 market percentage/source freshness and provider independence from #805: not yet independently verified on real browsers/providers;
- real Charts owner A/B authentication and RLS, no cross-user private data;
- signed NOWPayments IPN, idempotency, entitlement/expiry/refund scenario (merchant feature flag remains disabled);
- Decision→Paper→Outcome binding and independently verified strategy performance;
- mobile Fold/desktop account and chart interaction QA.

**No code in this branch claims trading alpha or switches live orders on.** No Render, DNS, Supabase, billing, production branch or institutional VETO Intelligence changes.

## Merge policy
- Leave PR #805/#806 separate until each has reviewed exact SHA.
- Merge this safety guard only into a new integration candidate after full CI is functioning.
- Re-check that the actual production service still points to the pinned SHA before applying the gate. Update pinned baseline if production changes.
- Manual review required for high-risk paths even if git merge reports no conflict.
