# Stage 00 — actual Chart preview
Use the existing React/Vite review entry (review/charts/main.tsx imports VetoChartsExperience from src/components/charts). Route /veto-charts. This is not a screenshot or bespoke HTML prototype. It is a standalone client review, not the full authenticated SSR production app. Server-dependent features need separate integration testing. Verify actual UI parity with production route before accepting visual changes.
Cloudflare Pages project: veto-chart-professional-review
GitHub: margaryanlabs/decision-command
Branch: work/veto-chart-professional-v2-20261125 (never release/main)
Build command: npm run build:charts-review
Output: dist/charts-review
Node: 24.22.1 (same as current Render build)
Root: repository root.
Do not import production environment variables or service credentials. No production DNS or Render changes. Restrict deployments to the review branch; do not enable all branches. Review is a separately hosted static site; no production data writes or authenticated execution.
Cloudflare API project creation failed with HTTP 401 / 8000011 (Git installation issue), despite Pages Write permission; owner must authorize Cloudflare Workers & Pages GitHub app for this private repository. No Pages project was confirmed created. See https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/
Acceptance: successful build with existing checks (do not suppress failing gates), actual deployment SHA matches branch, /veto-charts loads real interactive chart, browser check of data/controls/desktop/mobile, explicit limitations and owner approval. No claims of a working URL until verified.

## 2026-11-25 build evidence
Git integration succeeded. Initial Cloudflare deployment c4a8296d-bab3-4690-8c6c-cd1567dd5992 cloned 9612f04a579ec54c31abea119cfb952335c5526c. 298/298 auto-chart tests and 110/111 additional checks passed. Baseline full review suite failed at tests/veto-charts-language-contract.test.mjs:204 (Eye Lite shell localization: missing eye.market reference). Eye is out of current scope; no changes to its code/test. Existing build:charts-review and production gates unchanged. A distinct build:chart-owner-preview command runs Chart regressions, selected Chart language contracts, chart and full TS checks, and compiles the same Vite React review bundle with artifact assertions. It is strictly non-release; it does not claim the all-product language, database, authenticated SSR or hosted browser gates passed. Full review test failure remains open and must be resolved before final release acceptance. Browser validation still required after publishing. 

## Verified review setup

The active command for this Pages project is `npm run build:chart-owner-preview`, with `dist/charts-review` as output. The earlier full build command and Git-installation error above describe previous attempts. Cloudflare's project metadata identifies the work branch as this isolated project's primary branch, disables automatic deployments on that branch and lists the confirmed build as a manual Git deployment. This Pages designation is independent from VETO Global's Render production.

The [baseline Chart build](https://25ed6000.veto-chart-professional-review.pages.dev/veto-charts?lang=ru) was opened in Chromium. The shell, bundled SVG plot and exchange-backed BTC 4H data loaded in RU at desktop and mobile widths. The production shell, owner-authenticated flows and server operations remain separate checks.

Stage 02 adds `/veto-chart-engine-comparison` to the isolated preview. The standard `/veto-charts` stays the real Chart. Run the comparison browser check on a built review artifact with `npm run test:chart-engine-comparison-browser`. It captures a single real exchange response and reuses it in the local browser run so every renderer sees the same data.
