# VETO Decision Command — recovery and data preservation gate (2026-10-26)

**Operator-only plan; NO production mutations.** Connected Supabase: `veto-decision-command-production` (`iabqsmenoiksrnyoxabz`), state PAUSING at last inspection. Repository source is available; production rows and Railway ClickHouse volumes have NOT been recovered. Old Vercel project `veto-decision-command` has a READY production deployment, but that is not a live API/Data Core proof.

## Keep two data planes separate

1. **Postgres / Supabase (private decision plane).** Preserve Auth identities, protected user workspaces, journal, evidence references, model/factor definitions, immutable decisions, outcome jobs, execution authority and RLS/policies. Migration history is metadata, not a backup of user rows.
2. **ClickHouse (analytical plane).** Preserve raw/normalized observations, order books/trades, feature history, regimes, partition retention/TTL and external ingestion lineage. `services/veto_intelligence/clickhouse/schema.sql` describes schema, **not stored market history**.
3. **Workers.** Python market collector and decision/outcome processors use separate credentials, roles, retention and bounded pools. Restart is not safe until durable snapshots and idempotency/lease semantics are verified.
4. **Public observations** could be recollected subject to licenses and timestamps; proprietary and user-private evidence cannot be fabricated or relabeled as recovered.

## Emergency evidence before any payments or cutover

- Ask Railway Support to confirm subscription cancellation time, exact deletion date for **persistent volumes, DB and backups**, whether there is snapshot/export-only access without resuming billable workers, and availability of a temporary preservation hold. Do not assume a 60-day window without a provider confirmation for this workspace.
- Due to Railway's Oct 21, 2026 security notice: revoke and reissue potentially affected Railway-stored API keys, DB users/passwords and provider tokens; investigate usage logs. Coordinate dependent applications; never put credentials in PR or logs.
- Confirm Supabase outstanding invoice total, offline backups, earliest restore date, and separately export Storage objects if any.
- Record source snapshots and timestamps, row counts, sample hashes, partitions/time ranges, RLS policies, Auth user counts and encrypted backup key custody, in **private** incident evidence. No customer contents or secrets in GitHub.

## Disposable staging sequence

1. Run existing source tests, not merely `vite build`: `npm run prebuild`, `npm run build`, worker syntax/ingestion checks, all required security and paper-trading tests. Current GitHub Actions startup failures are NOT a passing build.
2. Restore Postgres in an isolated disposable database from an authorized verified backup; preserve project role grants, migrations and Auth; test RLS negative cases.
3. Restore ClickHouse **separately** with storage and CPU budgets. Verify historical observation counts, TTL, timestamps, provider rights and downstream feature lineage.
4. Create separate staging worker credentials. Set `VETO_RAW_STORE_MODE=none` while historical storage is unverified, and **disable ingestion, trading execution, automated order placement and scheduled decision mutation** until operator security gates pass.
5. Prove one controlled read-only decision from genuine verified input; check evidence freshness and fail-closed `DECISION_UNAVAILABLE`; no synthetic counts, paper profit or fake market readings.
6. Only then trial independent VETO web/worker hosting, rollback, backups and monitoring. Do not cohost sustained ClickHouse with a small shared application VPS (historical measurement nearly 8 GiB RAM).

## Release NO-GO

No recovered private decisions, unverified RLS, unknown trading permissions, unverified backup/restore, expired or compromised secrets, missing build, out-of-control processor costs, or invalid source data rights: **do not publicly enable the corresponding feature**.

Supporting source: `docs/VETO_DECISION_NETWORK_V100.md` and `services/veto_intelligence/README.md`; https://supabase.com/docs/guides/platform/backups .
