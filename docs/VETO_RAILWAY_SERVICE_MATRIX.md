# VETO Railway Service Matrix

This document is the config-as-code map for deploying the ChatGPT-facing VETO stack on Railway. Secrets belong in Railway variables or another external secret manager, never in git.

## Network boundary

The production ChatGPT URL is the **auth gateway**, not the raw MCP service.

- `veto-auth-gateway` is public HTTPS and exposes `/mcp`, `/healthz`, `/readyz`.
- `veto-chatgpt-mcp` has no public Railway domain. It is reachable only over Railway private networking.
- The gateway strips all caller-supplied internal VETO identity headers. If a Bearer token is present it verifies OIDC/JWT, maps verified claims to the minimal VETO identity, signs a short-lived principal, authenticates itself to MCP with a second independent gateway secret, then forwards the request.
- Requests without a Bearer token remain public VETO requests and are proxied without private identity.

This prevents an internet client from directly injecting `x-veto-principal`, `x-veto-principal-signature` or `x-veto-gateway-secret` into the trusted private-auth path.

## Credential storage boundary

Provider API credentials are encrypted with AES-GCM before persistence in `private.veto_provider_credentials`. Postgres stores ciphertext, nonce and key version only. The 32-byte credential master key is supplied out-of-band as a Railway secret variable to provider-onboarding and provider-sync, and never to the auth gateway or ChatGPT MCP service.

## 1. Market intelligence worker

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile`
- Railway config: `railway.toml`
- Public HTTP: health/readiness only if operationally required
- Required runtime: canonical market database and existing worker variables
- Trade execution: disabled

## 2. ChatGPT MCP — private upstream

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.chatgpt`
- Railway config: `railway.chatgpt.toml`
- Public domain: **none**
- Private endpoint example: `http://veto-chatgpt-mcp.railway.internal:8000/mcp`
- Required variables:
  - `VETO_DB_URL`
  - `VETO_ENV=production`
  - `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET` (>=32 random characters; same value injected into auth gateway)
  - `VETO_TRUSTED_GATEWAY_SHARED_SECRET` (>=32 random characters; different from principal secret)
  - `VETO_MCP_PATH=/mcp`
- Optional controls:
  - `VETO_MCP_MAX_BODY_BYTES=1048576`
  - `VETO_MCP_REQUESTS_PER_MINUTE=120`
  - `VETO_MCP_MAX_CONCURRENCY=100`
  - `VETO_DOMAIN_VERIFICATION_TOKEN=<verification-token-when-issued>`
- No provider API credentials or credential master key are present in this service.

## 3. OAuth/OIDC auth gateway — public ChatGPT endpoint

- Root directory: `services/veto_intelligence`
- Dockerfile: `Dockerfile.auth-gateway`
- Railway config: `railway.auth-gateway.toml`
- Public endpoint: `https://<chatgpt-domain>/mcp`
- Required variables:
  - `VETO_OIDC_ISSUER=https://<trusted-issuer>`
  - `VETO_OIDC_AUDIENCE=<veto-api-audience>`
  - `VETO_OIDC_JWKS_URL=https://<issuer-jwks>` (optional only if issuer supports the configured default JWKS path)
  - `VETO_OIDC_TENANT_CLAIM=tenant_id` or the actual verified tenant claim
  - `VETO_OIDC_SCOPES_CLAIM=scope` or the actual verified scope claim
  - `VETO_MCP_UPSTREAM_URL=http://veto-chatgpt-mcp.railway.internal:8000`
  - `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET=<same principal secret as MCP>`
  - `VETO_TRUSTED_GATEWAY_SHARED_SECRET=<same gateway secret as MCP>`
- The two VETO secrets must be distinct.
- JWT algorithms are restricted to RS256/ES256 and issuer/audience/iat/exp/sub are verified before private identity is emitted.
- Only whitelisted VETO private scopes are propagated; currently `portfolio:read`.

## 4. Provider onboarding web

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

## 5. Provider sync worker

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
3. Deploy the market intelligence worker and confirm its readiness.
4. Deploy `veto-chatgpt-mcp` with **private networking only** and no public domain.
5. Generate distinct principal-signing and trusted-gateway secrets and inject both into MCP and auth gateway.
6. Configure the real OIDC issuer, audience and JWKS endpoint.
7. Deploy `veto-auth-gateway`, set `VETO_MCP_UPSTREAM_URL` to the MCP Railway private address and require `/readyz` = 200.
8. Generate a 32-byte random provider credential master key outside the repository and store it only for provider-onboarding/provider-sync.
9. Deploy provider onboarding and require `/readyz` = 200.
10. Deploy provider sync with the same credential master key and key version.
11. Set `VETO_PROVIDER_ONBOARDING_BASE_URL` to the final onboarding HTTPS origin.
12. Connect ChatGPT Developer Mode / Apps review to the **auth gateway** public `/mcp`, never to raw MCP.
13. Verify an unauthenticated request remains public.
14. Verify an authenticated OAuth request becomes owner-scoped private VETO.
15. Verify direct access to raw MCP from the public internet is impossible.
16. Run one dedicated read-only Binance or Bybit test connection and confirm encrypted credential persistence, first snapshot and scheduled refresh.

## Release gates

Do not call the stack production-ready until all of the following are true:

- Database migrations are applied and rollback is understood.
- GitHub CI actually starts runner steps and passes; a run failing with `steps=[]` is an infrastructure/account failure, not evidence that code tests ran.
- Auth gateway, onboarding and MCP readiness checks are green.
- The ChatGPT-facing `/mcp` is the auth gateway public HTTPS URL.
- Raw MCP has no public domain and is reachable only through private networking/trusted infrastructure.
- A caller cannot inject VETO internal identity headers directly.
- Invalid issuer, audience, signature, expiry and malformed Bearer tokens fail closed.
- Public calls without OAuth remain public and cannot access owner-scoped portfolio state.
- No provider credentials appear in logs, tool output, browser error pages, Postgres connection records or ChatGPT conversation state.
- `private.veto_provider_credentials` contains ciphertext only and no plaintext provider secret material.
- Write-enabled provider credentials are rejected by live permission verification.
- A real read-only connection produces a fresh owner-scoped portfolio snapshot and a later scheduled refresh.
