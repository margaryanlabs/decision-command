# VETO Railway Service Matrix

This document is the config-as-code map for deploying the ChatGPT-facing VETO stack on Railway. Secrets belong in Railway variables / mounted secret storage, never in git.

## Critical Railway storage constraint

Railway volumes are attached to a service, not shared as a writable filesystem between two independent services. Therefore the original plan to mount one FileCredentialStore volume into both provider-onboarding and provider-sync is not a valid Railway topology.

The default Railway deployment uses **colocated provider sync inside the onboarding service** so one service owns the persistent credential volume. The standalone provider-sync image remains available for environments that provide a genuinely shared external secret backend or a different deployment platform.

## 1. Market intelligence worker

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile`
- Railway config: `railway.toml`
- Public HTTP: health/readiness only
- Required runtime: canonical market database and existing worker variables
- Trade execution: disabled

## 2. ChatGPT MCP

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.chatgpt`
- Railway config: `railway.chatgpt.toml`
- Public endpoint: `${PUBLIC_DOMAIN}/mcp`
- Required variables:
  - `VETO_DB_URL`
  - `VETO_ENV=production`
  - `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET` (>=32 random characters)
  - `VETO_MCP_PATH=/mcp`
- Optional controls:
  - `VETO_MCP_ALLOWED_ORIGINS=https://chatgpt.com`
  - `VETO_MCP_MAX_BODY_BYTES=1048576`
  - `VETO_MCP_REQUESTS_PER_MINUTE=120`
  - `VETO_MCP_MAX_CONCURRENCY=100`
- No provider API credentials or credential volume are mounted into this service.

## 3. Provider onboarding + sync (Railway default)

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.provider-onboarding`
- Railway config: `railway.provider-onboarding.toml`
- Public routes: `/connect/{provider}`, `/healthz`, `/readyz`
- Required variables:
  - `VETO_DB_URL`
  - `VETO_ENV=production`
  - `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET` (>=32 random characters)
  - `VETO_PROVIDER_ONBOARDING_BASE_URL=https://<onboarding-domain>`
  - `VETO_PROVIDER_CREDENTIAL_DIR=<exact Railway volume mount path>`
  - `VETO_PROVIDER_SYNC_IN_ONBOARDING=true`
  - `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60`
- Attach one encrypted Railway persistent volume to this service and mount it at the exact credential directory above.
- Railway automatically exposes `RAILWAY_VOLUME_MOUNT_PATH`; VETO readiness rejects a mismatched credential path.
- This is the only public service that accepts provider credential input.
- The same process runs the read-only portfolio sync loop against the same local credential volume.
- Access logging remains intentionally disabled for the onboarding app.

## 4. Standalone provider sync (optional, not the default FileCredentialStore Railway path)

- Dockerfile: `Dockerfile.provider-sync`
- Railway config: `railway.provider-sync.toml`
- Public HTTP: none
- Use only when provider credentials are supplied through a secret backend that both onboarding and sync can access independently, or on a platform with supported shared storage semantics.
- Do **not** create a second Railway volume and expect it to contain credentials written by onboarding.
- If this mode is used, set `VETO_PROVIDER_SYNC_IN_ONBOARDING=false` on onboarding so only one scheduler owns the refresh loop.

## Railway deployment order

1. Back up the intended database and verify the target project.
2. Apply DB migrations through `20260826_v106_provider_onboarding_sessions.sql`.
3. Deploy the market intelligence worker and confirm its existing readiness endpoint.
4. Deploy provider onboarding with a persistent volume attached to that same service.
5. Set `VETO_PROVIDER_CREDENTIAL_DIR` equal to Railway's actual `RAILWAY_VOLUME_MOUNT_PATH`.
6. Set `VETO_PROVIDER_SYNC_IN_ONBOARDING=true` and verify `/readyz` reports `sync_mode=COLOCATED`.
7. Deploy ChatGPT MCP and expose HTTPS `/mcp`.
8. Set `VETO_PROVIDER_ONBOARDING_BASE_URL` to the final onboarding HTTPS origin.
9. Verify the private-principal and onboarding signing secrets are different random values.
10. Run one dedicated read-only Binance or Bybit test connection.
11. Confirm first portfolio snapshot, `last_sync_at`, a subsequent scheduled refresh, and private connection card state.
12. Restart/redeploy onboarding and confirm credentials still resolve from the persistent volume and sync resumes.
13. Only then connect the MCP URL in ChatGPT Developer Mode / Apps review flow.

## Release gates

Do not call the stack production-ready until all of the following are true:

- Database migrations are applied and rollback is understood.
- GitHub CI actually starts runner steps and passes; a run failing with `steps=[]` is an infrastructure/account failure, not evidence that code tests ran.
- Onboarding `/readyz` is green and reports the intended sync mode.
- ChatGPT MCP is reachable over public HTTPS.
- Credential storage survives a real Railway redeploy/restart.
- No provider credentials appear in logs, tool output, browser error pages, Postgres connection records, or ChatGPT conversation state.
- Write-enabled provider credentials are rejected by live permission verification.
- A real read-only connection produces a fresh owner-scoped portfolio snapshot and a later scheduled refresh.
- Public requests remain public and never open the private portfolio path without verified principal metadata.
