# VETO Charts V38 — explicit preview QA provenance

This document describes the **draft PR #719** changes. Nothing is merged into
main and no production site, billing, database or other Render service was
changed.

## Verified finding from a real Vercel deployment

Deployment `dpl_AcdRmRnHkgBB35RBfsF6APMnToHz` of Git commit
`dda70b1f27ede3698ecca98d19e1949973d3c727` has state **READY**.
Vercel build events show:

- Native `typecheck:charts`, `test:auto-charts` and other required
  build steps ran; the Node TAP summary reported `# fail 0`.
- Vite produced and deployed an actual React review artifact.
- A **non-blocking** browser probe logged
  `@@CHARTS_BROWSER_VERDICT FAIL`.
- The failure was **Chromium launch infrastructure**:
  `libnspr4.so: cannot open shared object file`. It did NOT reach
  the interactive chart assertions.

Therefore READY means **static preview published**, not browser UX verified
and not production certified. The earlier published deployment does not
contain the V38 changes described below.

## Changes added in V38

`scripts/charts-browser-qa-probe.mjs` now distinguishes:

- `PASS`: V11 non-blocking Chromium smoke passed;
- `UNAVAILABLE`: Chromium could not install or launch because its
  required system shared libraries are missing;
- `FAIL`: Browser test actually ran and failed for other reasons.

The probe continues to leave the static preview available after an
environment-specific browser failure, but it now writes a machine-readable
`dist/charts-review/qa-status.json` containing:

- `schemaVersion`, `artifact`;
- source SHA via `VERCEL_GIT_COMMIT_SHA` / `GITHUB_SHA`;
- build timestamp and `STATIC_PREVIEW_BUILT`;
- `browserProbe: { verdict, reason }`;
- **`productionQa: "NOT_CERTIFIED"`**;
- the mandatory `npm run qa:charts:production` command.

The real production gate remains unchanged and still requires full native
Playwright V11, Watch/Now and institutional browser suites. Publishing a
preview never silently changes this release decision.

`tests/veto-charts-preview-contract.test.mjs` now enforces that the
probe is included in the deployed preview build and that its explicit QA
receipt exists in source. The new contract test body passed in isolated
V8 evaluation of the exact GitHub source; the probe's ESM syntax also passed
a parse check. No actual V38 hosted preview has yet been verified.

## Previously completed V37 safety changes

- Domain Watch creation rejects forged/future pivots.
- Cross-tab storage event handling fails closed on revoked browser access.
- Watch Center excludes future and nonmonotonic closed-bar inputs.

44/44 isolated Watch regression bodies passed (13 Archive, 15 Scenario Watch,
16 Watch Center) using actual GitHub source with TS annotations stripped
and mocked UI source-contract reads. These are not native browser checks.

## Release decision

**DRAFT — NOT RELEASE READY.** Required: actual `npm run
qa:charts:production` success with all browsers and production-like
freshness/source failure tests, and manual Android QA. Fix Playwright's
missing OS libraries in a suitable runner, e.g. an authorized CI image with
`npx playwright install --with-deps chromium`. Do not mark a browser
probe as passing when Chrome never launched. No background alert service,
trading execution or verified profitability is introduced here.
