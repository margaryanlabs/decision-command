# VETO Supabase Pro production rollout

This runbook defines the lossless greenfield rollout of the VETO decision/control plane to Supabase Pro.

## Non-negotiable architecture invariants

1. `db/migrations/*.sql` is the source of truth. A new project is built by applying **every** repository migration in filename order. Do not replace the migration history with a reduced hand-written schema.
2. Supabase/Postgres is the VETO identity, decision and control plane. High-frequency market/raw history stays outside Supabase and belongs in ClickHouse when persistence is enabled.
3. Immutable decisions remain separate from outcomes, proof, historical memory and derived read models.
4. Browser code receives only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. Database passwords, direct Postgres URLs and any privileged Supabase secret keys are server-only and must never use a `VITE_` prefix.
6. The Python intelligence worker connects with `VETO_DB_URL` to the server-side Postgres endpoint.
7. Live exchange execution is not enabled by this rollout. `VETO_EXECUTION_MODE=DISABLED`, `VETO_EXECUTION_KILL_SWITCH=true`, `VETO_BOT_KILL_SWITCH=true`, and `VETO_LIVE_EXECUTION_ENABLED=false` stay the production defaults until a separately reviewed execution release exists.
8. Existing ClickHouse contracts, market normalization, feature lineage, regime logic, decision policy, outcome learning, proof, attribution, portfolio/capital governance, derivatives semantics and decision memory are not rewritten as part of the Supabase migration.

## Greenfield project sequence

1. Create the new Supabase Pro project in the explicitly selected organization and region.
2. Record the project ref and project URL. Store credentials only in the deployment secret stores.
3. Apply every SQL file in `db/migrations` in filename order. Stop on the first failure; do not skip or manually mark a failed migration complete.
4. Verify the migration surface, including the V80 data-plane split, V81 decision core, V82 outcomes, V83 security hardening, V101 paper execution control, later autonomous/governance layers, V191 multimodel, V194 proof ledger, V195 LIVE-regime proof and V201 decision memory.
5. Verify database roles/grants and RLS. Browser/authenticated access must be owner-scoped/read-scoped according to the migration policy; runtime writes use the dedicated server-side database role/DSN.
6. Run Supabase security and performance advisors after the complete DDL rollout. Resolve security findings before connecting production traffic.
7. Connect frontend production env:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
8. Connect server/runtime env:
   - `SUPABASE_URL` (or the existing compatible server fallback)
   - `SUPABASE_PUBLISHABLE_KEY` for JWT user verification
   - `VETO_DB_URL` for the Python worker direct/server-side Postgres connection
9. Keep the raw-history plane explicit:
   - pilot without history: `VETO_RAW_STORE_MODE=none`
   - production history: `VETO_RAW_STORE_MODE=clickhouse` plus ClickHouse secrets
10. Run repository validation, frontend build/typecheck/tests and Python worker tests before promotion.
11. Verify auth, owner isolation, decision creation/read paths, outcomes, proof, decision memory, worker lease/health, and runtime status against the new project.
12. Promote only after the database and application checks pass. Do not destroy or overwrite an old project until the new project is fully verified.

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

The validator is intentionally conservative. It checks architectural migration checkpoints and safe env defaults, but it does **not** replace applying and verifying every migration against the actual target project.
