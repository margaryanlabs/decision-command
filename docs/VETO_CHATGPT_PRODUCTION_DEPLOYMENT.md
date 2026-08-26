# VETO ChatGPT production deployment

This runbook describes the current production topology for the ChatGPT-facing VETO stack. VETO remains read-only decision support and exposes no order-placement, transfer or withdrawal tool.

## Production services

1. `veto-intelligence` — canonical market/evidence worker.
2. `veto-auth-gateway` — **public** HTTPS/OIDC gateway. ChatGPT connects here.
3. `veto-chatgpt-mcp` — **private-network-only** Streamable HTTP MCP service.
4. `veto-provider-onboarding` — **public** HTTPS exchange credential-entry service.
5. `veto-provider-sync` — private long-running read-only portfolio sync worker.
6. PostgreSQL — private data plane; apply migrations through `db/migrations/20260826_v107_encrypted_provider_credentials.sql`.

## Network boundary

The only public ChatGPT MCP URL is:

```text
https://<gateway-domain>/mcp
```

The raw `veto-chatgpt-mcp` service must not have a public domain. On Railway the gateway should call it through private networking, for example:

```text
http://veto-chatgpt-mcp.railway.internal:8000
```

Plain HTTP upstream is accepted only for `*.railway.internal`; public upstreams must use HTTPS.

## Auth Gateway

Required variables:

```text
VETO_ENV=production
VETO_OIDC_ISSUER=https://<oidc-issuer>
VETO_OIDC_AUDIENCE=<api-audience>
VETO_OIDC_SCOPES_CLAIM=scope
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer
VETO_MCP_UPSTREAM_URL=http://veto-chatgpt-mcp.railway.internal:8000
VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET=<32+ random chars>
VETO_TRUSTED_GATEWAY_SHARED_SECRET=<different 32+ random chars>
```

`VETO_OIDC_JWKS_URL` may be left unset. The gateway then reads `/.well-known/openid-configuration`, requires the discovered issuer to match exactly, and uses the published HTTPS `jwks_uri`.

Behavior:

- no bearer token -> public VETO;
- valid bearer token with `portfolio:read` -> owner-scoped Portfolio VETO;
- invalid/expired bearer token -> `401`, never silent downgrade;
- client-supplied internal `x-veto-*` identity headers are stripped/rejected.

## Private ChatGPT MCP

Required variables:

```text
VETO_ENV=production
VETO_DB_URL=<postgres-url>
VETO_MCP_PATH=/mcp
VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET=<same principal secret as gateway>
VETO_TRUSTED_GATEWAY_SHARED_SECRET=<same gateway secret as gateway>
```

Recommended controls:

```text
VETO_MCP_MAX_BODY_BYTES=1048576
VETO_MCP_REQUESTS_PER_MINUTE=120
VETO_MCP_MAX_CONCURRENCY=100
VETO_MCP_KEEPALIVE_SECONDS=15
VETO_MCP_GRACEFUL_SHUTDOWN_SECONDS=20
```

The raw MCP receives private identity only after two checks: trusted gateway authentication and short-lived HMAC-signed VETO principal verification.

## Provider onboarding

Required variables:

```text
VETO_ENV=production
VETO_DB_URL=<postgres-url>
VETO_PROVIDER_ONBOARDING_SIGNING_SECRET=<independent 32+ random chars>
VETO_PROVIDER_ONBOARDING_BASE_URL=https://<onboarding-domain>
VETO_PROVIDER_CREDENTIAL_MASTER_KEY=<urlsafe-base64 32-byte AES key>
VETO_PROVIDER_CREDENTIAL_KEY_VERSION=v1
```

The onboarding page is the only surface where Binance/Bybit API credentials are entered. Credentials never enter the ChatGPT conversation.

On successful submission VETO verifies provider permissions first. Keys with trading, transfer or withdrawal capability must fail activation.

## Provider credential storage

Migration `v107` introduces `private.veto_provider_credentials`. It stores only:

- AES-GCM ciphertext;
- 12-byte nonce;
- credential reference/version;
- key version and lifecycle timestamps.

Plaintext provider API keys/secrets must never be persisted in Postgres, logs, MCP results or ChatGPT widget payloads. The master encryption key stays outside git and outside the MCP service.

## Provider sync worker

Required variables:

```text
VETO_DB_URL=<postgres-url>
VETO_PROVIDER_CREDENTIAL_MASTER_KEY=<same encryption key material as onboarding>
VETO_PROVIDER_CREDENTIAL_KEY_VERSION=v1
VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60
```

Allowed interval: 15–3600 seconds. The worker decrypts credentials only in memory for read-only provider requests.

## Database migration order

Before enabling private Portfolio VETO:

1. verify the target database/project;
2. take a backup/snapshot;
3. apply in order:
   - `20260826_v102_chatgpt_canonical_evidence.sql`
   - `20260826_v103_private_portfolio_boundary.sql`
   - `20260826_v104_private_provider_connections.sql`
   - `20260826_v105_provider_connection_lifecycle.sql`
   - `20260826_v106_provider_onboarding_sessions.sql`
   - `20260826_v107_encrypted_provider_credentials.sql`
4. verify expected private schemas/tables/grants/RLS;
5. never auto-apply migrations to an unidentified production DB.

## Deployment order

1. Restore Railway/account deployment capability or use an equivalent host.
2. Back up/verify production Postgres and apply v102-v107.
3. Deploy/update `veto-intelligence`.
4. Deploy private `veto-chatgpt-mcp`; verify internal `/healthz` and `/readyz`.
5. Deploy public `veto-auth-gateway`; verify `/healthz` and `/readyz`.
6. Run `veto-auth-smoke` without a token and prove public MCP initialize + private-boundary isolation.
7. Obtain a real short-lived OIDC access token with `portfolio:read` and rerun the smoke test through stdin.
8. Deploy public provider onboarding and private provider sync.
9. Connect one dedicated read-only Binance/Bybit test key.
10. Confirm permission verification, first snapshot and scheduled `last_sync_at` refresh.
11. Confirm an intentionally write-enabled test key is rejected.
12. Confirm `private.veto_provider_credentials` contains ciphertext only.
13. Restart/redeploy onboarding and sync independently and prove credential resolution still works.
14. Connect the public Auth Gateway MCP URL in ChatGPT Developer Mode / Apps review flow.
15. Run reviewer scenarios and UI card checks.

## One-command release gate

After services are configured, run:

```text
veto-release-preflight
```

A release candidate must fail closed if gateway, MCP, onboarding or sync production config is incomplete. With live URLs configured, preflight also executes the OIDC/gateway/MCP smoke path.

## Release gate

Do not move PR #118 out of draft or submit VETO publicly until all are true:

- current-head GitHub CI actually executes job steps and passes;
- production images build;
- migrations v102-v107 are applied to the verified DB;
- public Auth Gateway is reachable over HTTPS;
- raw MCP remains private-only;
- Auth Gateway and MCP `/readyz` checks are green;
- `veto-release-preflight` passes;
- read-only key acceptance and write-enabled key rejection are proven live;
- encrypted provider credential storage is verified;
- provider sync survives real service restarts;
- Decision Card and Private Connection Card render in ChatGPT;
- privacy policy, terms, retention/deletion policy, subprocessors/regions and support contact contain real operator information.
