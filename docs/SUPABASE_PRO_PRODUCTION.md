# VETO Supabase Pro production rollout

This runbook defines the lossless greenfield rollout of the VETO decision/control plane to Supabase Pro.

## Verified production project

- Project: `veto-decision-command-production`
- Project ref: `iabqsmenoiksrnyoxabz`
- Region: `eu-central-1` (Frankfurt)
- API URL: `https://iabqsmenoiksrnyoxabz.supabase.co`
- Runtime safety after rollout: execution `DISABLED`, execution kill switch `true`, bot `SIGNAL_ONLY`, bot kill switch `true`, live execution `false`, live transport `false`.

Do not commit the database password, direct Postgres DSN, privileged Supabase secret/service-role keys, or exchange credentials.

## Non-negotiable architecture invariants

1. `db/migrations/*.sql` is the source of truth. A new project is built by applying **every** repository migration in filename order. Do not replace the migration history with a reduced hand-written schema.
2. The repository includes a recovered V1-V32 bootstrap because the historical backend pre-dated the original checked-in V33 migration. Removing those recovered files makes a true greenfield deployment invalid.
3. Supabase/Postgres is the VETO identity, decision and control plane. High-frequency market/raw history stays outside Supabase and belongs in ClickHouse when persistence is enabled.
4. Immutable decisions remain separate from outcomes, proof, historical memory and derived read models.
5. Browser code receives only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
6. Database passwords, direct Postgres URLs and any privileged Supabase secret keys are server-only and must never use a `VITE_` prefix.
7. The Python intelligence worker connects with `VETO_DB_URL` to the server-side Postgres endpoint.
8. Live exchange execution is not enabled by this rollout. `VETO_EXECUTION_MODE=DISABLED`, `VETO_EXECUTION_KILL_SWITCH=true`, `VETO_BOT_KILL_SWITCH=true`, and `VETO_LIVE_EXECUTION_ENABLED=false` stay the production defaults until a separately reviewed execution release exists.
9. Existing ClickHouse contracts, market normalization, feature lineage, regime logic, decision policy, outcome learning, proof, attribution, portfolio/capital governance, derivatives semantics and decision memory are not rewritten as part of the Supabase migration.

## Greenfield collision bridges

The live Pro rollout exposed historical schema-name reuse that a fresh database must handle explicitly. These bridges are now part of the repository and are required, not optional cleanup:

- V33 drops the V7-V16 governance **views** before replacing them with RLS read-model **tables**, and backfills existing governance rows.
- `20260814_v80zz_legacy_name_bridge.sql` preserves the pre-V81 raw `market_events` and research `model_versions` tables as `legacy_*` before V81 creates the new canonical registries.
- `20260827_v111_fund_m_behavioral_risk_bridge.sql` preserves the first V111 behavioral `fund_risk_snapshots` contract before the institutional V111 contract is created.
- `20260829_v174_observed_capital_legacy_bridge.sql` preserves behavioral `fund_accounts` / `fund_positions` before V175 introduces the observed-capital governor schema.
- `20260901_v200_decision_memory_legacy_bridge.sql` preserves the earlier user-scoped cloud memory before V201 reuses `public.veto_decision_memory` for descriptive historical analogue memory.
- `20260905_supabase_pro_security_hardening.sql` persists the RLS, internal SECURITY DEFINER execute, and trigger `search_path` fixes verified on the production project.

Never delete the legacy tables merely to simplify the schema. They preserve earlier VETO contracts and data lineage.

## Greenfield project sequence

1. Create the new Supabase Pro project in the explicitly selected organization and region.
2. Record the project ref and project URL. Store credentials only in the deployment secret stores.
3. Apply every SQL file in `db/migrations` in filename order. Stop on the first failure; do not skip or manually mark a failed migration complete.
4. Verify the migration surface, including recovered V1-V32, V33 governance transition, V80 data-plane split, V81 decision core, V82 outcomes, V83 security hardening, V101 paper execution control, later autonomous/governance layers, V191 multimodel, V194 proof ledger, V195 LIVE-regime proof and V201 decision memory.
5. Verify all legacy-preservation bridges exist after the run and that the new canonical tables also exist.
6. Verify database roles/grants and RLS. Browser/authenticated access must be owner-scoped/read-scoped according to the migration policy; runtime writes use the dedicated server-side database role/DSN.
7. Run Supabase security and performance advisors after the complete DDL rollout. Resolve actionable security findings before connecting production traffic.
8. Connect frontend production env:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
9. Connect server/runtime env:
   - `SUPABASE_URL` (or the existing compatible server fallback)
   - `SUPABASE_PUBLISHABLE_KEY` for JWT user verification
   - `VETO_DB_URL` for the Python worker direct/server-side Postgres connection
10. Keep the raw-history plane explicit:
   - pilot without history: `VETO_RAW_STORE_MODE=none`
   - production history: `VETO_RAW_STORE_MODE=clickhouse` plus ClickHouse secrets
11. Run repository validation, frontend build/typecheck/tests and Python worker tests before promotion.
12. Verify auth, owner isolation, decision creation/read paths, outcomes, proof, decision memory, worker lease/health, and runtime status against the new project.
13. Promote only after the database and application checks pass. Do not destroy or overwrite an old project until the new project is fully verified.

## New Supabase project API exposure

Do not assume that creating tables in `public` automatically makes them available through the Data API. Treat API schema exposure, grants and RLS as explicit deployment state and verify them against the current Supabase project behavior after migrations are applied.

## Key policy

Use modern Supabase publishable keys for browser-safe access. If a privileged Supabase secret key is ever needed by a server-side component, keep it only in the server deployment secret store. VETO's current Python runtime primarily uses a direct Postgres DSN and does not need a browser-visible privileged key.

## Preflight

Run:

```bash
node scripts/validate-supabase-contract.mjs
npm run build
npm run typecheck
npm run test:firewall
npm run test:decision-experience
npm run test:institutional
npm run test:runtime
```

The validator is intentionally conservative. It enforces recovered bootstrap files, known collision bridges, critical architecture checkpoints and safe env defaults, but it does **not** replace applying and verifying every migration against the actual target project.
