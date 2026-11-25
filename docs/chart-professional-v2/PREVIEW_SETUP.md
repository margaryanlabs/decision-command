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
