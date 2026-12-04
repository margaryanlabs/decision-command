# VETO Charts V203 — mobile VETO Lens pointer regression (NO DEPLOY)

Date: 2026-11-15. Stacked exclusively on V202 draft PR #839 at commit `18b72d632c15045c0ea29336606b1aed0e447445`.

## Actual bug, not a speculative CSS issue

Under `@media(max-width:700px)` the V197 rule sets `pointer-events:none` on `.v17-lens-overlay:not([data-v46-lens-state="open"])` to let candles below the closed overlay receive taps. `pointer-events` is inherited, so the nested `.v17-lens-trigger` button also loses pointer hit-testing unless a descendant explicitly re-enables it. V197 did not provide that override.

In headless Chromium 144.0.7559.96 at 390px with original CSS, a click inside the visible VETO Lens button hit the market chart instead: Lens click count 0, chart click count 1. Adding the direct-child `pointer-events:auto` override reversed the hit target to Lens.

## Code fix

V203 changes only the V197 scoped mobile stylesheet: the closed wrapper remains click-through, but its direct button regains `pointer-events:auto`. Does not affect the chart SVG, chart pan or market object inspectors, or change overlay state arbitration. No new button or duplicate UI.

## Actual browser evidence, not just static assertions

- Local CSS was reconstructed from the GitHub blob and its **git hash-object exactly matched the remote post-fix blob** `4d41e185401b12faecc9e636b6bd7b23bdddce5e`.
- Headless **Chromium 144.0.7559.96** launched with local Playwright Python.
- Real touch click target + independent market click-through verified at **320, 360, 390, 430 and 700px** (five checks).
- At 390px, open-state mouse click and keyboard Enter activation both worked (sixth check).
- **6/6 isolated Chromium hit-tests PASS on the exact CSS**. These tests isolate the CSS/DOM hit target, not the fully rendered VETO Charts app.

## Regression and CI gate

- `tests/veto-charts-v203-lens-pointer-contract.test.mjs`: static contract guards closed-state pointer-events, descendant override and retained V197 positioning (added to `test:charts-ux-staging` and therefore standard `prebuild`).
- `tests/veto-charts-v203-lens-pointer-browser.test.mjs`: real Node Playwright Chromium test, uses the **actual repository CSS**, includes five mobile widths and keyboard activation; no market API calls.
- `.github/workflows/veto-charts-release-qa.yml`: after Chromium dependency installation and actual launch check, invoke the V203 browser test when its V203 contract file is present. No `|| true` or `continue-on-error`.
- `tests/veto-charts-release-trigger-contract.test.mjs`: protects this mandatory browser invocation and its location after Playwright install.
- Since workflows are evaluated against PR base rules, a head-only workflow change is not proof the current PR will start CI; release manager must reconcile and merge authorized code into a covered base.

## Not certified

No full React/Vite build, full TypeScript check, integrated Playwright rendered-app acceptance, Supabase authentication, server Paper Bot or actual Render staging receipt. Existing GitHub Actions startup failures and Vercel build rate limit are independent unresolved infrastructure blockers. **NO MERGE / NO PROD**.

## Release QA and rollback

1. Run `npm run test:charts-ux-staging`, `npm run typecheck:charts`, standard build and full release workflow on the exact integrated SHA.
2. Open real chart at 320–700px, Galaxy Fold closed/unfolded, dark/light and 200% zoom. Tap Lens when closed, switch to Decision, check chart pointer pan outside the Lens trigger and successful Lens close/reopen. Verify underlying chart drawing tools remain accessible.
3. Validate source UTC and Paper Bot ledger, Lens/Decision/More/Time Machine collision rules, focus return and keyboard navigation.
4. Central release manager reconciles all parallel branches and authorizes any staging/production deployment only after green build and browser QA.
5. Roll back only the V203 CSS override and accompanying test/CI changes; do not touch market data, HELIX, exchanges, database, billing, release infrastructure or production environment.
