# VETO ChatGPT production deployment

This runbook deploys the VETO ChatGPT stack without granting trade execution rights.

## Services

1. `veto-intelligence` — market/evidence worker.
2. `veto-chatgpt-mcp` — public Streamable HTTP MCP service (`Dockerfile.chatgpt`).
3. `veto-provider-onboarding` — secure HTTPS credential-entry service (`Dockerfile.provider-onboarding`).
4. `veto-provider-sync` — read-only Binance/Bybit portfolio sync worker (`Dockerfile.provider-sync`).
5. PostgreSQL — apply migrations through `20260826_v106_provider_onboarding_sessions.sql` before enabling private onboarding.

## Shared production requirements

- Python service runtime must receive `DATABASE_URL`.
- Provider onboarding and provider sync must mount the same encrypted persistent credential directory at `VETO_PROVIDER_CREDENTIAL_DIR`.
- Do not put Binance/Bybit API secrets in normal application environment variables.
- Provider keys must have read-only permissions; trading, transfers and withdrawals must be disabled.
- Do not expose the credential volume to the public MCP service.

## ChatGPT MCP service

Required:

- `DATABASE_URL`
- `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET` (32+ random characters)
- `VETO_MCP_HOST=0.0.0.0`
- `VETO_MCP_PATH=/mcp`
- platform `PORT`
- `VETO_ENV=production`

Public route: `https://<mcp-domain>/mcp`

The service remains decision-support only and exposes no order-placement tool.

## Provider onboarding service

Required:

- `DATABASE_URL`
- `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET` (32+ random characters)
- `VETO_PROVIDER_ONBOARDING_BASE_URL=https://<onboarding-domain>`
- `VETO_PROVIDER_CREDENTIAL_DIR=/run/veto-provider-secrets` (or equivalent persistent mount)
- platform `PORT`
- `VETO_ENV=production`

Health checks:

- `/healthz` — process liveness only.
- `/readyz` — configuration + database readiness.

The public onboarding domain must use HTTPS. Access logging should remain disabled because signed onboarding session values are carried in the URL.

## Provider sync service

Required:

- `DATABASE_URL`
- `VETO_PROVIDER_CREDENTIAL_DIR` — same mounted volume as onboarding
- `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60` (allowed 15–3600)

This worker only performs account observation and portfolio snapshot ingestion. It must not be given order-placement permissions.

## Deployment order

1. Back up the database.
2. Apply migrations `v102`, `v103`, `v104`, `v105`, `v106` in order.
3. Deploy/update the market intelligence worker.
4. Deploy `veto-chatgpt-mcp` and verify the MCP endpoint responds.
5. Create encrypted persistent storage for provider credentials.
6. Mount the same credential storage into onboarding and provider-sync only.
7. Deploy `veto-provider-onboarding`; require `/readyz` = `READY` before public traffic.
8. Deploy `veto-provider-sync`.
9. Configure the MCP connector in ChatGPT Developer Mode.
10. Run one test Binance/Bybit account with a dedicated read-only key.
11. Verify: secure handoff -> permission verification -> first sync -> connection card -> portfolio-aware pre-trade analysis.
12. Revoke the test key and verify revoked connections stop syncing.

## Release gate

Do not submit the app for public listing until all are true:

- CI unit tests pass.
- All four production images build.
- `/mcp` is reachable over HTTPS.
- onboarding `/readyz` is green.
- signed principal forwarding is configured at the trusted auth/gateway layer.
- read-only permission rejection is tested against an intentionally write-enabled test key.
- no credentials appear in DB rows, logs, MCP tool results or ChatGPT widget payloads.
- Decision Card and Private Connection Card render in ChatGPT.
- privacy policy, terms, support contact and reviewer test instructions are published.
