# PROJECT ARK — 2026-12-11

**Partial recovery kit, not a complete backup or approved release.** No live resources changed. No secret values stored. Do not use another account to evade billing obligations or restrictions; resolve existing billing with Render/support and confirm migration is permitted.

## P0 preserve irreplaceable data
1. Render Dashboard: for every suspended Postgres database open Recovery, request/download logical export if available; immediately contact support for export/retention if unavailable. All three currently suspended and external access blocked. Never delete existing resources. Verify restore into isolated test database before switching traffic.
2. Securely export service ENV values, environment groups, secret files from Dashboard to encrypted password manager/offline archive. Key register covers nine services only. Retain the original VETO_CHARTS_EXCHANGE_VAULT_KEY_B64 securely; do not regenerate blindly if encrypted records must remain readable. No keys in Git, chat or unencrypted exports. Reissue provider credentials when appropriate. Capture OAuth callback configuration, webhooks, custom domains, redirects, build settings and disk contents separately.
3. Back up active Supabase/Neon DBs plus auth/storage/RLS and Cloudflare R2 contents; paused projects need dashboard/support check. Git repositories are not data backups. Git mirror all repos including branches/tags/LFS and relevant PR/research docs; verify offline clones.

## P1 recovery
- Recreate on an authorized workspace or alternate host after reviewing costs and provider terms. Use render-inventory.json and exact historical live SHAs in deploy-history-critical.json. Compare source HEAD before redeploy; pin a recovery branch at the chosen verified SHA, not a stale default main. The saved SHA is historical, not proof of latest accepted code.
- render-recovery-candidate.yaml covers only selected SOFIA and mobile free/static services. Validate Blueprint before creation; all env placeholders require secure manual entry. Verify linked groups, runtime/Bun, headers/rewrites, provider quota, callback URLs and CORS. Do not deploy until reviewed.
- Restore VETO Charts API/research/HELIX separately. Keep real trading, payments, Telegram auto configuration and side effects disabled; reconcile positions, orders, account balances, jobs and idempotency records before any worker restart. No automatic live worker in candidate YAML. Never run duplicate execution workers.
- Restore SOFIA against existing healthy Supabase after confirming actual project mapping and auth/storage. SOMI appears hosted on Cloudflare with Neon; verify owner/guest flow rather than moving blindly.
- After isolated smoke tests and data validation, update controlled DNS and webhooks; document rollback, record new URLs and commit SHAs. No DNS changed.

## Acceptance gates
- source + branches recoverable; env values securely restored; database dump and restore tested; service builds and health checks pass; domain and OAuth verified; user acceptance recorded. Until all pass, recovery is PARTIAL.
