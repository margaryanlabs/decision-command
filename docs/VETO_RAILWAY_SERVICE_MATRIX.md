# VETO Railway Service Matrix

This document is the config-as-code map for deploying the ChatGPT-facing VETO stack as separate services. Secrets belong in Railway variables / mounted secret storage, never in git.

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
  - `DATABASE_URL`
  - `VETO_ENV=production`
  - `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET` (>=32 random characters)
  - `VETO_MCP_PATH=/mcp`
- Optional controls:
  - `VETO_MCP_RATE_WINDOW_SECONDS=60`
  - `VETO_MCP_RATE_MAX_CALLS=120`
- No provider API credentials are mounted into this service.

## 3. Provider onboarding web

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.provider-onboarding`
- Railway config: `railway.provider-onboarding.toml`
- Public routes: `/connect/{provider}`, `/healthz`, `/readyz`
- Required variables:
  - `DATABASE_URL`
  - `VETO_ENV=production`
  - `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET` (>=32 random characters)
  - `VETO_PROVIDER_ONBOARDING_BASE_URL=https://<onboarding-domain>`
  - `VETO_PROVIDER_CREDENTIAL_DIR=/run/veto-provider-secrets`
- Persistent encrypted volume: mount at the exact credential directory above.
- This is the only public service that accepts provider credential input.
- Access logging is intentionally disabled for the onboarding app.

## 4. Provider sync worker

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.provider-sync`
- Railway config: `railway.provider-sync.toml`
- Public HTTP: none
- Required variables:
  - `DATABASE_URL`
  - `VETO_PROVIDER_CREDENTIAL_DIR=/run/veto-provider-secrets`
  - `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60`
- Mount the same encrypted credential volume used by provider onboarding.
- Provider access is read-only; no order/transfer/withdraw endpoint belongs in this process.

## Shared deployment order

1. Apply DB migrations through `20260826_v106_provider_onboarding_sessions.sql`.
2. Deploy market intelligence worker and confirm its existing readiness endpoint.
3. Deploy provider onboarding and require `/readyz` = 200 before publishing its domain.
4. Deploy provider sync with the shared credential volume.
5. Deploy ChatGPT MCP and expose HTTPS `/mcp`.
6. Set `VETO_PROVIDER_ONBOARDING_BASE_URL` to the final onboarding HTTPS origin.
7. Verify the private-principal and onboarding signing secrets are different random values.
8. Run one dedicated read-only Binance or Bybit test connection.
9. Confirm the first portfolio snapshot, `last_sync_at`, and private connection card state.
10. Only then connect the MCP URL in ChatGPT Developer Mode / Apps review flow.

## Release gates

Do not call the stack production-ready until all of the following are true:

- Database migrations are applied and rollback is understood.
- GitHub CI actually starts runner steps and passes; a run failing with `steps=[]` is an infrastructure/account failure, not evidence that code tests ran.
- Onboarding `/readyz` is green.
- ChatGPT MCP is reachable over public HTTPS.
- No provider credentials appear in logs, tool output, browser error pages, Postgres connection records, or ChatGPT conversation state.
- Write-enabled provider credentials are rejected by live permission verification.
- A real read-only connection produces a fresh owner-scoped portfolio snapshot.
- Public requests remain public and never open the private portfolio path without verified principal metadata.
