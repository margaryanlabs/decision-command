# VETO Sovereign Vault — P0 backup foundation

Status: implementation candidate, not activated. No production changes, no new paid resources, no public database access. The three actual Render LABS databases are explicitly allowlisted in render_backup.py.

## Phase 1: independent encrypted Render exports

The runner uses the Render logical export API (POST and GET /v1/postgres/{postgresId}/export), not a direct database connection. It reuses a recent export or requests one, waits for its download URL, downloads without forwarding the API bearer token, inspects gzip/tar and PostgreSQL TOC signature without extracting members, encrypts with age, and writes a no-overwrite ciphertext plus SHA-256 receipt. Optional rclone upload copies only ciphertext and receipt and checks remote bytes against local bytes. Existing incomplete output fails closed. Export size and data-member count do not prove row count or restore success. No automatic deletion or retention pruning.

Official API: https://api-docs.render.com/reference/create-postgres-export and https://api-docs.render.com/reference/list-postgres-export
Recovery: https://render.com/docs/postgresql-backups

## Founder setup (once)

1. On a trusted device generate an age keypair using age-keygen. Keep the private identity offline, with a second secure copy. Only its public age1... recipient belongs on the backup runner. Never paste a private key or API credential in chat, repository, receipts or logs.
2. Create an appropriately scoped Render API key for creating/listing/downloading exports in LABS, if available for the account. Store in the runner's private secret store. Do not open Postgres IP allowlists.
3. Choose an existing independent Linux runner and an encrypted private local filesystem (both output and scratch directories mode 0700). Scratch contains plaintext briefly; encrypted filesystem and controlled access are mandatory. Do not run in shared ephemeral storage. Install trusted Python 3.10+, age, and optionally rclone. Owner must verify actual available compute/storage and cost before enabling recurring work.
4. Optionally configure a private R2 bucket and bucket-scoped rclone credentials, no public access, no new paid resources; confirm allowance and enforce a storage budget externally. Keep an offline copy independent of the R2 account. Remote credentials must not be accessible to the application.
5. Set environment variables RENDER_BACKUP_API_KEY and VETO_VAULT_AGE_RECIPIENT securely. Keep the secret file mode 0600. Set rclone config privately. Run manual test first:
   
   python3 ops/sovereign-vault/render_backup.py --output /secure/veto-vault/archives --scratch /secure/veto-vault/scratch --database helix-production

   Add --remote veto-vault:private-backups/render only after private remote configuration is verified. Omit --database to back up all three. No passwords in CLI arguments.

## Recurrence (not installed)

After an actual backup and successful separate recovery drill, install a daily task on the independent runner using cron/systemd timer, with a fixed trusted script path and environment loaded from a protected secret file. Suggested cadence 03:00 UTC, --fresh-hours 20. Run all three databases, preserve failure exit codes, alert the owner on failures or stale backups. Cron example (trusted private environment wrapper required):
   0 3 * * * /opt/veto-vault/run-backup
Use an owner-controlled scheduler and budget; no Render cron resource required. The runner does not auto-prune. Review storage usage and retention before enabling upload schedules. Do not schedule on this branch before testing.

## Verification and restore

Run offline tests:
   cd ops/sovereign-vault && python3 -m unittest -v test_render_backup

A successful encrypted archive is not a proven recovery. On an isolated trusted machine decrypt with the founder key, compare SHA-256 to receipt, examine safe archive contents, use PostgreSQL 18 or compatible newer pg_restore to list/restore the directory dump into a disposable non-production DB, compare schema and row counts and representative scientific records. Avoid starting live trading, webhooks, cron, or external side effects during a restore. Never restore over existing production. Record exact source, archive hash, restore results and missing objects. Test all three databases. Repeat periodic recovery drills.

## Full coverage registry (additional adapters required)

- Render: HELIX production PostgreSQL 18, Genesis research PostgreSQL 17, HELIX acceptance PostgreSQL 17. Export runner implemented; no live execution yet.
- Supabase: active veto-charts (confirmed research observations, paper ticks, fills, audit-chain); legacy veto-decision-command-production reported PAUSING; QA project INACTIVE. Export database schemas/data, Auth/Storage objects where supported, migrations, functions/configuration. Provider-specific restore and encryption acceptance required; no claim that a SQL export includes every managed service asset.
- Neon: veto-telegram-free observed. Inventory branches/databases and export actual records; check provider rights and access.
- GitHub: capture all relevant branches/tags and commits as verified git bundles or mirrors, plus Git LFS objects and release artifacts if present. Do not store DB backups or secrets in GitHub.
- Render runtime: inventory mounted disks, runtime directories, model artifacts, logs, deploy SHA, build/start commands, environment variable names and external dependencies; export permitted artifacts before expiry. Do not log or commit secret values. Store credentials separately under founder control.
- Existing Financial Frontier checkpoint system: recover/reuse prior checkpoint.py and associated data contracts instead of creating a parallel research storage engine.
- Research persistence: review actual HELIX/AI/LABS code paths for in-memory or ephemeral outputs. Persist method version, source rights, dataset hashes, run parameters, results, negative outcomes and reproducibility metadata. Only claim datasets/weights that exist. For licensed data preserve rights and retention rules.
- Owner-only LABS dashboard: report actual verified receipts, coverage, latest successful backup, last restore, bytes, failures, stale backups and remaining gaps. No raw confidential data, signed URLs, keys or secrets in the UI.

Acceptance: no exposed database networking, no trade execution, no new paid infrastructure, founder holds private recovery key, at least one encrypted independent copy and one offline copy, source-by-source inventory and successful isolated restore. Until then status PARTIAL, not protected in full.
