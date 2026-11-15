# VETO Charts V202 — Unified release candidate (staging only)

**DRAFT / NO DEPLOY / NO LIVE TRADING / NO PAYMENT ACTIVATION**

## Frozen baseline (2026-11-15)
- V201 UI V194–V201 PR #838: `2e49fa2743737dd4bd4fb04ad9a70b9c7698b30a`
- Exchange Command TESTNET PR #829: `41db3bc76e93edfefcb43a441252484cd227d8fa`
- HELIX Paper & Research PR #830: `67b8d05aaf25502fb3db7ca8d58fcc8e164c336d`
- Current V191 release branch: `103ce4a6bdece0965a3902d1006a4606f95341cd`
- Shared parent: `2c76417df8ddd04a77e536ff99b6ad95325e412b`

This release candidate integrates exact frozen Git blobs, not floating branches.
Its first parent is V201 and further parents are Exchange, HELIX and V191.
Only two files require semantic conflict resolution:
- `package.json`: preserve all three sets of test commands; explicit `qa:charts-v202-unified`.
- `src/components/charts/veto-charts-account.tsx`: preserve VetoAutoPaperLive, Exchange Command (member-only API keys) and HELIX collection.

No production Render, DNS, Supabase migration, scheduler, paid checkout, key enrollment or trade is changed by this integration.

## Release-critical invariants
- `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` is hardcoded.
- `HELIX_FUNDING_LEDGER_VERIFIED=false` is hardcoded.
- TESTNET exchange credentials only after separate owner/API QA.
- Paper bot writes cannot be reclassified as exchange executions or validated profitability.
- Keep LABS2 Charts data separate from VETO Intelligence/Decision Command Supabase.

## Mandatory acceptance
1. Exact frozen SHA Node 22 `npm ci && npm run qa:charts-v202-unified` PASS; no CI startup_failure or quotas counted as success.
2. Isolated Render Node SSR staging only, autoDeploy OFF, verify receipt & health and Chromium mobile screen sizes (especially Galaxy Fold).
3. Real email OTP/signup, two-owner Auth/RLS, cross-owner deny, anon RPC and edge-token audits.
4. Three-venue TESTNET signed IOC order flow, ACK/UNKNOWN/partial/cancel/restart/incident reconciliation with real sandbox keys. Real money remains disabled.
5. HELIX prospective forward Paper, funding complete evidence, owner receipt integrity, pilot gate OFF unless authorized.
6. Source failure/stale MID/UTC, 429/451, 8 UX suites, paper valuation, device focus and quote banners.
7. Signed billing IPN/entitlement/refund/replay before enabling payments; no invented profits.
8. Freeze tested SHA, rollback artifact, separate explicit sign-off before changing production Render/DNS or financial execution.

## Infra blockers
Render Labssss exhausted build pipeline minutes for failed V191 and Exchange QA builds (failed before npm).
GitHub Actions `startup_failure` and Vercel build-rate-limit are not application test outcomes.
Repair build capacity first; do not confuse a green source-level assertion with deployed end-to-end proof.

## Parallel work
Other working chats continue. Recheck exact PR HEADs and diff since frozen snapshot before release.
Do not force-push, rewrite original branches or automatically merge a new PR to production.
