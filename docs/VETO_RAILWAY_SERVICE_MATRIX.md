# VETO Railway Service Matrix

This document is the config-as-code map for deploying the ChatGPT-facing VETO stack on Railway. Secrets belong in Railway variables or another external secret manager, never in git.

## Critical Railway storage constraint

Railway volumes are service-attached rather than a shared writable filesystem between independent services. VETO therefore does **not** rely on a shared filesystem for provider credentials in the production Railway topology.

Provider API credentials are encrypted with AES-GCM before persistence in `private.veto_provider_credentials`. Postgres stores ciphertext, nonce and key version only. The 32-byte credential master key is supplied out-of-band as a Railway secret variable to provider-onboarding and provider-sync, and never to the ChatGPT MCP service.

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
  - `VETO_DOMAIN_VERIFICATION_TOKEN=<verification-token-when-issued>`
- No provider API credentials or credential master key are present in this service.

## 3. Provider onboarding web

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.provider-onboarding`
- Railway config: `railway.provider-onboarding.toml`
- Public routes: `/connect/{provider}`, `/healthz`, `/readyz`
- Required variables:
  - `VETO_DB_URL`
  - `VETO_ENV=production`
  - `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET` (>=32 random characters)
  - `VETO_PROVIDER_ONBOARDING_BASE_URL=https://<onboarding-domain>`
  - `VETO_PROVIDER_CREDENTIAL_MASTER_KEY=<urlsafe-base64 encoded 32-byte key>`
  - `VETO_PROVIDER_CREDENTIAL_KEY_VERSION=v1`
- This is the only public service that accepts provider credential input.
- Credentials are encrypted before they are written to Postgres; plaintext API key/secret values are not stored.
- Access logging remains intentionally disabled for the onboarding app.

## 4. Provider sync worker

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.provider-sync`
- Railway config: `railway.provider-sync.toml`
- Public HTTP: none
- Required variables:
  - `VETO_DB_URL`
  - `VETO_PROVIDER_CREDENTIAL_MASTER_KEY=<same key as onboarding>`
  - `VETO_PROVIDER_CREDENTIAL_KEY_VERSION=v1`
  - `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60`
- Provider access is read-only; no order/transfer/withdraw endpoint belongs in this process.
- The sync worker decrypts a credential only in memory for the duration of a provider request.

## Credential key rotation

Do not overwrite the active master key in-place. Introduce a new `VETO_PROVIDER_CREDENTIAL_KEY_VERSION`, re-encrypt active credential rows under the new key in a controlled rotation job, verify provider sync, and only then retire the old key. A row encrypted under a different key version fails closed rather than being guessed or decrypted with the wrong key.

## Railway deployment order

1. Back up the intended database and verify the target project.
2. Apply DB migrations through `20260826_v107_encrypted_provider_credentials.sql`.
3. Deploy the market intelligence worker and confirm its existing readiness endpoint.
4. Generate a 32-byte random credential master key outside the repository and store it as a Railway secret for provider-onboarding and provider-sync only.
5. Deploy provider onboarding and require `/readyz` = 200.
6. Deploy provider sync with the same credential master key and key version.
7. Deploy ChatGPT MCP and expose HTTPS `/mcp`.
8. Set `VETO_PROVIDER_ONBOARDING_BASE_URL` to the final onboarding HTTPS origin.
9. Verify the private-principal, onboarding-signing and credential-master secrets are distinct values.
10. Run one dedicated read-only Binance or Bybit test connection.
11. Confirm the database credential row contains ciphertext only, then confirm the first portfolio snapshot, `last_sync_at`, a subsequent scheduled refresh and private connection card state.
12. Restart/redeploy onboarding and sync independently and confirm credentials still resolve from encrypted database storage.
13. Only then connect the MCP URL in ChatGPT Developer Mode / Apps review flow.

## Release gates

Do not call the stack production-ready until all of the following are true:

- Database migrations are applied and rollback is understood.
- GitHub CI actually starts runner steps and passes; a run failing with `steps=[]` is an infrastructure/account failure, not evidence that code tests ran.
- Onboarding `/readyz` and MCP `/readyz` are green.
- ChatGPT MCP is reachable over public HTTPS.
- No provider credentials appear in logs, tool output, browser error pages, Postgres connection records, or ChatGPT conversation state.
- `private.veto_provider_credentials` contains ciphertext only and no plaintext provider secret material.
- Write-enabled provider credentials are rejected by live permission verification.
- A real read-only connection produces a fresh owner-scoped portfolio snapshot and a later scheduled refresh.
- Independent onboarding/sync restarts do not break credential resolution.
- Public requests remain public and never open the private portfolio path without verified principal metadata.
