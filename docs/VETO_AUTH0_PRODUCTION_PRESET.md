# VETO Auth0 production preset

Auth0 is the recommended first OIDC provider for the VETO ChatGPT launch because it exposes a standards-based issuer, OIDC discovery, JWKS, custom API audiences, and custom API scopes without changing VETO's gateway architecture.

## Auth0 dashboard setup

1. Create an Auth0 **API** named `VETO API`.
2. Set the API Identifier (audience) to a stable URI, for example:

```text
https://api.veto.ai
```

3. Use **RS256** signing.
4. Add the API permission/scope:

```text
portfolio:read
```

5. Create or select the Auth0 application used by the ChatGPT OAuth flow and authorize it to request the VETO API audience and `portfolio:read` scope.
6. Keep the Auth0 issuer/domain stable; do not use a preview domain that will later be replaced.

Auth0 custom API access tokens are JWTs when an API audience is requested. VETO verifies their signature through the Auth0 OIDC discovery/JWKS metadata and then maps only the minimum private scope into an internal short-lived principal.

## Recommended first-launch tenant mode

For the first consumer launch, use a fixed server-side tenant and isolate users by Auth0 `sub`:

```text
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer
```

Do not add a custom tenant claim until VETO needs true organizations/workspaces. For B2B later, switch to `claim` mode and emit an organization identifier from Auth0 Actions.

## Auth Gateway Railway variables

Replace the placeholders with real values and store all secrets only in Railway variables.

```text
VETO_ENV=production
VETO_OIDC_ISSUER=https://YOUR_TENANT.REGION.auth0.com
VETO_OIDC_AUDIENCE=https://api.veto.ai
VETO_OIDC_JWKS_URL=
VETO_OIDC_SCOPES_CLAIM=scope
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer

VETO_MCP_UPSTREAM_URL=http://veto-chatgpt-mcp.railway.internal:8000
VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET=<independent random 32+ character secret>
VETO_TRUSTED_GATEWAY_SHARED_SECRET=<different independent random 32+ character secret>
```

Leave `VETO_OIDC_JWKS_URL` blank. The gateway reads Auth0's `/.well-known/openid-configuration`, requires the discovered issuer to match `VETO_OIDC_ISSUER`, and then uses the published `jwks_uri`.

## Token requirements

The bearer access token presented to the VETO gateway must contain:

```text
iss = exact Auth0 issuer
aud = https://api.veto.ai (or the chosen API Identifier)
sub = stable Auth0 user subject
iat / exp = valid timestamps
scope includes portfolio:read for private Portfolio VETO
```

A valid token without `portfolio:read` remains authenticated but receives no private portfolio scope. VETO never forwards unrelated Auth0 permissions into the internal principal.

## Public and authenticated use through one URL

The public ChatGPT MCP URL remains the Auth Gateway URL:

```text
https://<public-veto-gateway-domain>/mcp
```

- No bearer token -> public VETO tools.
- Valid Auth0 bearer token -> owner-scoped private Portfolio VETO becomes available.
- Invalid or expired bearer token -> `401`; the gateway never silently downgrades it to public.

The raw MCP service must remain private-only on Railway.

## Smoke-test sequence

After deployment:

1. `GET /healthz` on the public gateway -> `200`.
2. `GET /readyz` -> `READY` and the expected Auth0 issuer.
3. Run `veto-auth-smoke` without a token -> discovery + gateway readiness + public MCP initialize check.
4. Obtain a short-lived Auth0 access token for the VETO API with `portfolio:read`.
5. Supply it to `veto-auth-smoke` through stdin; never commit it or put it into shell history.
6. Confirm authenticated MCP initialize succeeds.
7. Call `get_private_connection_status`; before Binance/Bybit onboarding it should be authenticated but have no ready portfolio.
8. Connect a dedicated read-only exchange key and confirm private portfolio state becomes ready.

## Production rules

- Do not use Auth0 Management API tokens as VETO user tokens.
- Do not use HS256 for the VETO API.
- Do not accept ID tokens in place of VETO API access tokens.
- Do not expose `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET` or `VETO_TRUSTED_GATEWAY_SHARED_SECRET` to Auth0, ChatGPT, browsers, or provider-onboarding pages.
- Do not make the internal raw MCP Railway service public.
