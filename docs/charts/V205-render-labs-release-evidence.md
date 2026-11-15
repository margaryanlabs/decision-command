# VETO Charts — Render Labs release baseline and capacity evidence

Recorded 2026-11-15. This document is a **release-manager handoff**, not approval to merge or deploy. Source is the connected **Render Labs** workspace's read-only service, deploy and event records, plus GitHub commit comparison. No billing, service settings, deployment or data were modified.

## Actual deployed source, not nominal service branch

| Render Labs service | Latest verified successful deploy | Other known status |
| --- | --- | --- |
| `veto-charts-live` | `ae8af9f2b96d5c1312aa348df656500392744882` (V190, status `live`, deploy `dep-dbsnciu7bikc73bv5b6g`) | Later V191 `103ce4a6bdece0965a3902d1006a4606f95341cd` attempted, `build_failed` |
| `veto-charts-v183-unified-qa` | `8a2b6cb5b689013b6e6fafe3c1849a30768e28b6`, status `live` (deploy `dep-dbsnkc67bikc73bvjpo0`) | Historical earlier failures were resolved on this newer successfully published QA commit |
| `veto-charts-v196-exchange-qa-isolated` | **No successful deploy in inspected history** | First attempted build `dep-dbsr6r6i0phs73dtuq5g`, `build_failed` |

The live service is configured to track a branch whose name contains V134; that configuration is **not** proof its active deployment is V134. The actual live deploy record contains the V190 commit. Auto-deploy is disabled on all three inspected services.

## Diagnosed Render capacity blocker

At **2026-11-15 09:27:29 UTC**, the live V191 attempt emitted Render event `pipeline_minutes_exhausted`, build `bld-dbsnm03ncjis73febo0g`, then deployment `dep-dbsnm03ncjis73febo00` ended failed. The isolated exchange QA attempt emitted the same event at **2026-11-15 13:28:13 UTC**. These are **infrastructure quota stops before running the application build**, not proven TypeScript/React errors.

Render's documentation states that when monthly build minutes are exhausted and either a payment method is missing or the pipeline spend limit has been reached, new builds stop while existing deployments continue. A paid runtime instance such as a $7 Starter instance is separate from the workspace-wide **build pipeline minutes** allowance; upgrading instance size alone should not be assumed to unblock builds.

References:
- https://render.com/docs/build-pipeline
- https://render.com/docs/free

To unblock authorized QA: in **Render Labs Workspace → Billing**, inspect remaining pipeline minutes; in **Workspace Settings → Build Pipeline**, inspect payment method and pipeline spend limit. Only the user/authorized billing owner should change these. After capacity returns, build a **dedicated staging candidate first**, never directly deploy the unverified V205 branch to the main service.

## Release ancestry gap discovered

The V205 feature candidate before this handoff was `dfef0e7a3145d7d6033c3acb853e64e2181d14d2`. GitHub comparison **live V190 → V205** returned `diverged`: **98 commits ahead, 2 behind**. Comparison of QA V183 → V205 returned **ahead 83, behind 0**. Do not treat a feature branch based on QA V183 as having automatically incorporated the **actual V190 live commit**.

The inspected production-only difference between the V183 QA and V190 live trees was in the comment of `tests/veto-charts-v187-product-workspace.test.mjs`. No production-only trading logic change was evident in that specific comparison; nonetheless **source ancestry is not aligned** and GitHub/Render live versions can move after this observation.

## Added fail-closed release command

```sh
# Use the currently deployed SUCCESSFUL Render live SHA, not a branch label.
VETO_LIVE_BASELINE_SHA=ae8af9f2b96d5c1312aa348df656500392744882 \
  npm run qa:charts-release-lineage
```

The new script requires full 40-character SHA inputs, verifies that both are actual commits in the **local complete repository**, and checks `git merge-base --is-ancestor`. A divergent candidate returns **BLOCKED**, exit 1. Missing/invalid history returns **INVALID_INPUT**, exit 2. A descendant returns **REVIEW_REQUIRED**, exit 0 — **never “production ready”**. No production changes are made. There are **five native Node tests** for the gate, added to the standard staging test suite.

The exact live SHA must be refreshed from Render just before use. Do not hardcode it in a deploy workflow or let an operator substitute a Git branch name. The current V205 lineage check **will block** until the production ancestry is deliberately reconciled by the central release manager.

## Overall current release status: NO-GO

- GitHub Actions has reported `startup_failure` and zero jobs; a claimed “CI green” receipt does not exist.
- Render Labs new builds are blocked by exhausted pipeline minutes.
- The V204/V205 **real React browser integration test is coded but not run on a full checkout**.
- A direct web browser read-only probe of deployed QA was attempted but the third-party browser service did not start due to insufficient provider credits. No browser acceptance result exists from that attempt.
- Supabase Auth, two-owner RLS, billing, real-money orders, Paper forward receipts, exchange permissions and production smoke tests remain independent gates.

Only after: (1) quota restored, (2) live commit ancestry reconciled without overwriting other streams, (3) successful exact-SHA typecheck/build and full QA, (4) real browser and Android review, (5) owner/central release-manager signoff, may a new Render release candidate be considered. Do not alter live, institutional Intelligence data, Supabase, HELIX or exchange bots as a workaround.
