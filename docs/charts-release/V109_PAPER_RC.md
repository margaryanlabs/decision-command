# VETO Charts V109 + Forward Paper — isolated release candidate
**2026-11-09 · status: DRAFT / NOT PRODUCTION**

## Source provenance
- Charts/landing V109 source: `feature/veto-charts-v91-intelligence-red-audit-20261109`, commit `a80b462493290153b6b94c71b9a898d1058b757a` (PR #755).
- Server-forward Paper sources and SQL: `feature/veto-charts-v74-auto-trade-lab-20261108`, commit `b481be37a272ba74dabf590344a5c754b464e30b` (PR #753).
- This RC: `release/veto-charts-v109-paper-rc-20261109`. Do **not** merge into `main`, run migrations automatically or change institutional VETO Intelligence production as part of the preview.
- Strategy Lab PR #754 (9 separate backtest hypotheses) is intentionally **not** mixed into the live server VP-00..04 ledger. This avoids conflating research/backtests with forward results.

## Actual integrated behavior
1. Standalone VETO Charts terminal has an explicit `PAPER BOT` button. Opening it lazy-loads the server-forward paper component. The chart, manual drawings, replay and source handling remain the V109 implementation.
2. Paper component now exclusively uses `vetoChartsSupabase()` from `src/lib/veto-charts-identity.ts`. The former `@/lib/supabase` import pointed at the institutional project; **do not reintroduce it**.
3. If isolated Supabase public config is missing, Paper fails closed with `PAPER_SERVER_NOT_CONFIGURED`, never silently switching projects or fabricating fills.
4. The original source migration/worker history from PR #753 is preserved for review. Supabase infrastructure was already operating before this RC; **this branch makes no database/Edge deployment changes**.
5. Account OTP now uses an in-flight mutex for keyboard/tap submissions. This reduces accidental duplicate requests and keeps the existing 60-second UI retry.
6. Institutional VETO Charts navigation does **not** render the consumer Paper CTA: the entry is gated by the isolated review runtime.

## Local and CI gates (must all pass on this exact SHA)
```bash
npm ci
npm run typecheck:charts
npm run test:charts-paper-rc
npm run test:charts-account-v73
npm run build:charts-render
npm run qa:charts:review-browser
npm run qa:charts:production
```
The `test:charts-paper-rc` suite is also reached transitively by `test:charts-account-v73`, which the existing `build:charts-render` and `qa:charts:production` scripts invoke.

**Do not claim success merely because regression files or GitHub checks exist.** V91's GitHub Actions had `startup_failure` and Vercel reported `build-rate-limit`; use a working isolated runner/Render preview and inspect actual logs. Verify Android 360/390px, Galaxy Fold, desktop, keyboard, overlays, pause/resume and offline recovery.

## Security and operations
- New consumer Supabase ref: `zomtqhwbkzvgbaxfzxvs`. Allow ONLY `VITE_VETO_CHARTS_SUPABASE_URL` and `VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY` in public build; **never** service_role, Vault scheduler token or Telegram bot token.
- Public `veto_chart_paper_observer` and `veto_chart_paper_public_runs` are intentionally anonymous read RPCs for `public_observer` runs. Verify complete nested projections on hostile `anon` requests before public promotion.
- `veto_chart_paper_control` and `veto_chart_paper_dashboard` are `SECURITY DEFINER` but require `auth.uid()` and owner filters; independently test cross-user denial and direct RPC calls with real JWTs. Do not dismiss Supabase security-advisor warnings without an evidence-backed test.
- Public server runs are paper-only, long/flat, no real orders or order-signing keys. Market mid is indicative, fees/slippage modeled. No claimed ROI, proven alpha or VETO Python-engine authorization.
- Require production SMTP email OTP external inbox proof; genuine Telegram signed initData and secret/origin proof; legal terms, privacy/erasure process and market-data rights; payments and entitlement webhooks before commercial PRO.
- Restore uptime/errors/retry monitoring and verify cron heartbeat. Current active cron is not a substitute for operational alerts.

## Release order
1. Source-pinned RC build and unit/Chromium QA.
2. Isolated public preview and real browser/touch verification; retain public/fictional demo labels.
3. Controlled external email onboarding after SMTP.
4. Paper private-account and security scenario tests.
5. Only then evaluate beta promotion; billing and full institutional research integration remain subsequent milestones.

**Release verdict on branch creation: NOT CERTIFIED.**
