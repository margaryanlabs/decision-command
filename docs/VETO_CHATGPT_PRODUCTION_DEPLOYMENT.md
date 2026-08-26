# VETO ChatGPT production deployment

This runbook deploys the VETO ChatGPT stack without granting trade execution rights.

## Services

1. `veto-intelligence` — market/evidence worker.
2. `veto-chatgpt-mcp` — public Streamable HTTP MCP service (`Dockerfile.chatgpt`).
3. `veto-provider-onboarding` — secure HTTPS credential-entry service (`Dockerfile.provider-onboarding`). On Railway this service also runs the read-only provider sync loop so one service owns the credential volume.
4. `veto-provider-sync` — optional standalone read-only sync worker (`Dockerfile.provider-sync`) for deployments with a genuinely shared external secret backend.
5. PostgreSQL — apply migrations through `20260826_v106_provider_onboarding_sessions.sql` before enabling private onboarding.

## Shared production requirements

- Python service runtime must receive `VETO_DB_URL`.
- Do not put Binance/Bybit API secrets in normal application environment variables.
- Provider keys must have read-only permissions; trading, transfers and withdrawals must be disabled.
- Do not expose the credential volume to the public MCP service.
- Railway volumes are service-scoped. Do not rely on one filesystem volume being mounted into two independent Railway services.

## ChatGPT MCP service

Required:

- `VETO_DB_URL`
- `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET` (32+ random characters)
- `VETO_MCP_HOST=0.0.0.0`
- `VETO_MCP_PATH=/mcp`
- platform `PORT`
- `VETO_ENV=production`

Recommended controls:

- `VETO_MCP_ALLOWED_ORIGINS=https://chatgpt.com`
- `VETO_MCP_MAX_BODY_BYTES=1048576`
- `VETO_MCP_REQUESTS_PER_MINUTE=120`
- `VETO_MCP_MAX_CONCURRENCY=100`

Public route: `https://<mcp-domain>/mcp`

The service remains decision-support only and exposes no order-placement tool.

## Provider onboarding + sync service (Railway default)

Required:

- `VETO_DB_URL`
- `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET` (32+ random characters)
- `VETO_PROVIDER_ONBOARDING_BASE_URL=https://<onboarding-domain>`
- `VETO_PROVIDER_CREDENTIAL_DIR=<exact persistent volume mount path>`
- `VETO_PROVIDER_SYNC_IN_ONBOARDING=true`
- `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60` (allowed 15–3600)
- platform `PORT`
- `VETO_ENV=production`

Attach one persistent Railway volume to the onboarding service. Railway exposes `RAILWAY_VOLUME_MOUNT_PATH`; set `VETO_PROVIDER_CREDENTIAL_DIR` to exactly that path. VETO readiness rejects a mismatch.

Health checks:

- `/healthz` — process liveness only.
- `/readyz` — configuration + database readiness and reports `sync_mode=COLOCATED` when background portfolio refresh is enabled.

The public onboarding domain must use HTTPS. Access logging should remain disabled because signed onboarding session values are carried in the URL.

## Standalone provider sync service

Use this only when onboarding and sync can independently access the same external secret backend, or on a platform that explicitly supports shared persistent storage.

Required:

- `VETO_DB_URL`
- `VETO_PROVIDER_CREDENTIAL_DIR` or future external-secret backend configuration
- `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60`

When standalone sync is enabled, set `VETO_PROVIDER_SYNC_IN_ONBOARDING=false` so two schedulers do not refresh the same accounts concurrently.

## Deployment order

1. Back up the database and confirm the intended target.
2. Apply migrations `v102`, `v103`, `v104`, `v105`, `v106` in order.
3. Deploy/update the market intelligence worker.
4. Deploy `veto-chatgpt-mcp`; verify `/healthz`, `/readyz`, then the MCP endpoint.
5. Create a persistent Railway volume attached to provider onboarding.
6. Set `VETO_PROVIDER_CREDENTIAL_DIR` equal to the actual Railway volume mount path.
7. Deploy `veto-provider-onboarding` with `VETO_PROVIDER_SYNC_IN_ONBOARDING=true`; require `/readyz` = `READY` and `sync_mode=COLOCATED`.
8. Configure the MCP connector in ChatGPT Developer Mode.
9. Run one test Binance/Bybit account with a dedicated read-only key.
10. Verify: secure handoff -> permission verification -> first sync -> connection card -> portfolio-aware pre-trade analysis.
11. Wait for a later scheduled refresh and confirm `last_sync_at` advances.
12. Restart/redeploy onboarding and confirm the credential still resolves from the volume and sync resumes.
13. Revoke the test key and verify revoked connections stop syncing.

## Release gate

Do not submit the app for public listing until all are true:

- CI unit tests pass.
- Production images build.
- `/mcp` is reachable over HTTPS.
- onboarding `/readyz` is green in the intended sync mode.
- signed principal forwarding is configured at the trusted auth/gateway layer.
- read-only permission rejection is tested against an intentionally write-enabled test key.
- no credentials appear in DB rows, logs, MCP tool results or ChatGPT widget payloads.
- credential persistence survives a real platform restart/redeploy.
- Decision Card and Private Connection Card render in ChatGPT.
- privacy policy, terms, support contact and reviewer test instructions are published.
