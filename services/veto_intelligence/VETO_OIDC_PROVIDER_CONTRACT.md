# VETO OAuth/OIDC provider contract

This document defines the production identity contract for the public VETO Auth Gateway. It is provider-neutral: Auth0, Clerk, Supabase Auth, Okta or another standards-compliant OIDC provider may be used without changing VETO's private portfolio model.

## Required verified claims

The access token presented to the gateway must be a signed JWT accepted by the configured OIDC issuer/JWKS and contain:

- `iss` — exact configured issuer
- `aud` — includes `VETO_OIDC_AUDIENCE`
- `sub` — stable provider user identifier; becomes the VETO owner subject
- `iat` and `exp` — bounded token lifetime
- configured scopes claim — only `portfolio:read` is admitted into the VETO private principal

JWT signature, issuer, audience and time validity are verified before claims are mapped into VETO identity.

## Tenant modes

### `fixed` — recommended first consumer launch

Use when every authenticated consumer belongs to the same VETO product tenant while owner isolation is still per OIDC `sub`.

```text
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer
```

No custom tenant claim is required from the identity provider.

### `claim` — organization / B2B deployments

Use when the identity provider emits a trusted organization/tenant identifier.

```text
VETO_OIDC_TENANT_MODE=claim
VETO_OIDC_TENANT_CLAIM=tenant_id
```

The tenant value must come from the cryptographically verified token, never from a prompt, request body or arbitrary client header.

## Discovery and JWKS

Preferred configuration:

```text
VETO_OIDC_ISSUER=https://YOUR_ISSUER
VETO_OIDC_AUDIENCE=YOUR_API_AUDIENCE
```

The gateway loads `${issuer}/.well-known/openid-configuration`, requires an exact issuer match and uses its HTTPS `jwks_uri`.

`VETO_OIDC_JWKS_URL` may be set to pin the JWKS endpoint explicitly.

Accepted JWT algorithms are intentionally limited to RS256 and ES256.

## One public MCP endpoint

The ChatGPT-facing URL is the Auth Gateway `/mcp`, not the private raw MCP service.

- no bearer token -> public VETO tools
- valid bearer token -> authenticated owner-scoped Portfolio VETO
- invalid bearer token -> `401 authentication_failed`

The gateway strips client-supplied internal VETO identity headers. After successful authentication it creates a short-lived signed VETO principal and forwards it to the private MCP with a separate trusted-gateway secret.

## Required gateway environment

```text
VETO_OIDC_ISSUER=https://YOUR_ISSUER
VETO_OIDC_AUDIENCE=YOUR_API_AUDIENCE
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer
VETO_OIDC_SCOPES_CLAIM=scope
VETO_MCP_UPSTREAM_URL=http://veto-chatgpt-mcp.railway.internal:PORT
VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET=<independent 32+ char secret>
VETO_TRUSTED_GATEWAY_SHARED_SECRET=<different 32+ char secret>
```

For organization-aware B2B deployments replace fixed tenant configuration with `VETO_OIDC_TENANT_MODE=claim` and the provider's trusted organization claim.

## Provider-specific setup checklist

Whichever provider is selected must support:

1. OIDC discovery or an explicitly pinned HTTPS JWKS URL.
2. Signed access JWTs whose audience can be configured for the VETO gateway API.
3. Stable `sub` values.
4. A scope/permissions claim capable of carrying `portfolio:read`.
5. Authorization Code flow suitable for the ChatGPT/App authentication surface.
6. HTTPS redirect/callback URLs configured only after the real production ChatGPT callback URL is known; do not invent callback URLs in repository configuration.

## Launch recommendation

For the first consumer deployment use `fixed` tenant mode. It minimizes provider-specific claims while preserving owner isolation by stable OIDC `sub`. Move to `claim` mode when VETO introduces real B2B organizations/workspaces.

## Security boundaries

- OAuth credentials and provider API credentials are separate systems.
- Binance/Bybit keys are never OAuth tokens and never pass through ChatGPT messages.
- A valid OAuth identity cannot grant itself write/trading scope; VETO only admits `portfolio:read`.
- The internal MCP should not have a public domain in the Railway topology.
- Gateway and principal signing secrets must be independent.
