# VETO Charts V124 — secure SSR activation record

**Date:** 2026-11-11.
**Existing user-facing static Render V109:** https://veto-charts-v109-paper-rc.onrender.com
**Separate full-stack QA Render V124:** https://veto-charts-v124-ssr-qa.onrender.com
**GitHub:** PR #760, branch `feat/veto-charts-v124-secure-ssr-20261111`.

## Completed: real infrastructure, not mock

1. Created a **Free** Render Node web service from the existing TanStack Start /
   Nitro app. Start script: `node .output/server/index.mjs`. The live QA
   deploy now serves SSR and API handlers from one HTTPS origin. No permanent
   custom-domain/DNS switchover and auto-deploy is disabled.
2. Corrected an architecture-breaking auth mismatch: V120 Market Memory and
   V122 Evidence Passport previously used the institutional Supabase client.
   They now use `vetoChartsSupabase()` identical to account registration.
   All owner API handlers use `verifyVetoChartsUser` instead of the
   institutional `verifySupabaseUser`.
3. New server-only file `src/lib/veto-charts-auth.server.ts` hard-pins
   `https://zomtqhwbkzvgbaxfzxvs.supabase.co`, validates each real
   user token via that project's `/auth/v1/user`, and rejects credentials
   or endpoints for any other Supabase project. It requires the dedicated
   `VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY` for owner store access;
   generic/institutional `SUPABASE_SERVICE_ROLE_KEY` cannot stand in.
4. Installed the existing, reviewed additive migration
   `db/migrations/20261105_v210_chart_prospective_memory.sql` on the
   **Charts** Supabase production database, recorded in its migration
   history as `veto_charts_v210_prospective_memory` on 2026-11-11.
   Verified that both tables exist, RLS is enabled, `anon` and
   `authenticated` have no table SELECT grants, `service_role` only
   has SELECT+INSERT, has no UPDATE/DELETE rights, and one append-only
   trigger is active on each table. Existing Paper Bot tables were not
   changed.
5. Render build: `test:charts-memory` 43/43, additional V124 owner-boundary
   5/5, separate public readout tests green, TypeScript checks and
   client+SSR Nitro bundles successfully built. No real orders.
6. External anonymous HTTP checks against V124 live QA:
   - `GET /api/charts-server-health` — JSON with
     `status=ok`, `chartsIdentity=CHARTS_ONLY`,
     `memoryStore=NOT_CONFIGURED`, `authorizesTrade=false`.
   - `GET /api/charts-memory` — HTTP 401 without bearer.
   - `GET /api/charts-decision-evidence?receiptId=<UUID>` — HTTP 401
     without bearer; invalid UUID or extra parameters — HTTP 400.
   - `GET /api/veto-public-readout?symbol=INVALID!` — HTTP 400.
   - `GET /veto-charts` — SSR HTML served.
   - POST-only assessment has no callable GET API handler.
   These are public/anonymized checks, not two-account authorization QA.

## Deliberately NOT enabled

- **Owner receipt reads remain unavailable** until the user stores the
  actual **Charts project** service-role secret in Render Web Service's
  environment, as `VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY`. Do NOT paste
  the secret into ChatGPT, GitHub, a VITE_ variable, or browser JS.
  The backend must be redeployed after editing environment variables.
  `memoryStore=CONFIGURED_UNVERIFIED` only confirms configuration,
  not owner privacy.
- `VETO_CHART_MEMORY_WRITE_ENABLED=false` at QA runtime; no prospective
  capture/assessment write requests should be enabled until live QA.
- **Two separate real disposable QA accounts** and one prospective receipt
  are still required for the 200-own/404-foreign IDOR acceptance.
  Script: `npm run qa:charts-owner-isolation-v123`. Never store JWTs in logs.
- Institutional-private Intelligence remains **NOT_CONNECTED**; the public
  read-only bridge is not proof of an institutional live model.
- The original static V109 Render site remains active; no domain switch.
- No capital orders or Real Trading.
- Existing source/replay checks do not establish trading returns.
- Supabase security advisor's `rls_enabled_no_policy` on the two memory
  tables is intentional deny-all for browser roles. Do NOT grant direct
  public SELECT/INSERT just to suppress the informational warning.

## Next activation steps

1. On Render Web Service V124 QA (NOT the static V109), open
   `Environment` and add `VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY`
   from **Charts** Supabase Dashboard → Project Settings → API keys,
   set to secret (not public, not VITE_). Keep write gate disabled.
2. Redeploy, verify health reports `CONFIGURED_UNVERIFIED`, then use
   two disposable Charts user tokens to prove 401/404/200 isolation.
3. Verify chart source, account OTP and research tools via real Android/
   mobile browser on the SSR site. Only then choose domain cutover from
   Static V109 to Web SSR V124; never silently repoint a domain.
4. Enable prospective writes in a separately reviewed release only after
   evidence capture and strict owner tests pass. Real Trading remains closed.

## Release scripts

```sh
npm ci
npm run test:charts-memory
npm run test:charts-intelligence-bridge-v121
npm run test:charts-owner-boundary-v124
npm run build:charts-server-v124
# For external QA with the deployed full-stack origin:
VETO_CHARTS_V124_QA_ORIGIN=https://veto-charts-v124-ssr-qa.onrender.com npm run qa:charts-server-v124
```
