# VETO Charts V42 — isolated native Chromium release gate

Date: 2026-11-06. Draft PR #719, stacked on V28. This is a test-only
infrastructure update; no main-branch merge, production deployment, billing
change or existing Render service repurposing.

## Problem verified from actual tooling

- GitHub Actions recent runs, including `42196787772` (PR) and
  `42196778665` (push), were **startup_failure** with zero jobs. The GitHub
  API exposes a synthetic path `BuildFailed`, an empty workflow name and no
  job logs. A source-code fix does not establish whether an organization
  policy, account service limit or another upstream pre-run condition is the
  cause; do not attribute the failure without authoritative evidence.
- Vercel's static review build probe previously could not launch Chromium
  because the builder lacked the runtime library `libnspr4.so`, even though
  the deployed React preview had status READY.
- Full Playwright checks of the current V41/V42 commit have **not run**.

## V42 implementation

1. Added `.github/workflows/veto-charts-release-qa.yml`.
   - Targets PRs to `main` or the current stacked V28 target branch,
     limited to Charts / QA relevant file changes.
   - Checkout exact revision, **no persisted credentials**; Node 24 and
     `npm ci` from the lockfile.
   - Run `npx playwright install --with-deps chromium` on Ubuntu 24.04,
     including the missing Linux libraries; explicitly launch Chromium
     before the actual tests so an environment failure is identifiable.
   - Run **`npm run qa:charts:production`** as a *mandatory* failing job.
     This includes native TypeScript/security and recorded-source domain
     tests, real Vite React build, V11, NOW→Watch and institutional Chromium
     browser checks.
   - Keep screenshots/QA receipts as a 7-day GitHub Actions artifact
     **even when QA fails**; no new deployment or domain is created.
2. Fixed `tests/veto-charts-institutional-browser.mjs`:
   - Previous desktop code queried the nonexistent `Workspace modes`
     navigation and interpreted a `Chart` tab as switching rendering to
     `Clean`. This could never pass the actual V18 DOM.
   - The test now opens the real **Tools and indicators** control and uses
     the actual `Chart mode` group for Clean/Intelligence.
   - For Scenario Lab it uses the actual `Workspace sections` >
     `Scenarios` navigation, which opens the analysis panel.
   - The existing full multi-width test still checks scenario/evidence,
     source failure, Back/Escape behavior, and horizontal overflow.
3. Added a source-contract regression to
   `tests/veto-charts-preview-contract.test.mjs` locking the required
   Chromium runner, release command and current V18 selectors.

## Verification this turn

- The new source-contract test executed in an isolated V8 harness against
  the **actual current GitHub files**: **1/1 passed**.
- The institutional browser test was successfully parsed as JavaScript.
- GitHub confirmed the new workflow file exists in the PR branch.
- GitHub Actions still reports `startup_failure` with **zero jobs** for
  later commits: no evidence of a native build or Chromium launch on V42.

These lightweight checks do not replace mandatory real-browser QA. No
success, screenshot or test artifact is claimed unless a runner actually
executes it.

## Next release decision

**DRAFT / NOT CERTIFIED.** The blocking issue is runner startup rather
than a proven product assertion. Once a GitHub runner becomes available,
the exact commit must pass the newly introduced native QA job and a
physical Android WebView check. Keep the Vercel preview QA receipt and
the production gate distinct.

This workflow neither delivers server-side 24/7 Watch notifications nor
executes any orders or proves trading performance.
