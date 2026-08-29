# VETO OIDC provider contract

VETO's public Auth Gateway is intentionally provider-neutral. It accepts standards-based OIDC access tokens and maps only verified claims into a short-lived internal VETO principal.

## Required token properties

The token presented to the public `/mcp` gateway must be a signed JWT whose signature is verifiable from the configured OIDC issuer/JWKS metadata.

Required JWT claims:

- `iss` — exact configured issuer.
- `aud` — must contain `VETO_OIDC_AUDIENCE`.
- `sub` — stable user identifier from the identity provider.
- `iat` and `exp` — bounded validity timestamps.
- scopes claim — configured by `VETO_OIDC_SCOPES_CLAIM` (default: `scope`).

VETO whitelists only `portfolio:read` into its private principal. Extra upstream scopes are not forwarded.

## Tenant mapping modes

### `claim` mode

Use for B2B/multi-tenant deployments where the IdP emits an organization/tenant identifier.

```text
VETO_OIDC_TENANT_MODE=claim
VETO_OIDC_TENANT_CLAIM=tenant_id
```

The configured claim must exist in the verified token. Missing tenant identity fails closed.

### `fixed` mode

Use for a single consumer tenant where the IdP provides a stable `sub` but does not issue a custom tenant claim.

```text
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer
```

The fixed tenant value is server configuration, never supplied by the user or prompt. Owner isolation still uses the OIDC `sub` inside that tenant.

## Provider-neutral gateway environment

```text
VETO_OIDC_ISSUER=https://<issuer>
VETO_OIDC_AUDIENCE=<api-audience>
VETO_OIDC_JWKS_URL=
VETO_OIDC_SCOPES_CLAIM=scope
VETO_OIDC_TENANT_MODE=fixed
VETO_OIDC_FIXED_TENANT_ID=consumer
VETO_MCP_UPSTREAM_URL=http://veto-chatgpt-mcp.railway.internal:8000
VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET=<32+ random chars>
VETO_TRUSTED_GATEWAY_SHARED_SECRET=<different 32+ random chars>
```

Leave `VETO_OIDC_JWKS_URL` blank when the provider exposes a correct OIDC discovery document at `/.well-known/openid-configuration`. VETO verifies the discovered issuer and reads `jwks_uri` from that document. Pin the JWKS URL only when required operationally.

## Public vs private behavior

One MCP URL supports both modes:

- No `Authorization` header: request is forwarded as public VETO and no private identity headers are created.
- Valid Bearer token: gateway verifies OIDC, maps identity, signs a short-lived VETO principal and forwards authenticated private metadata to the internal MCP service.
- Malformed or invalid Bearer token: request returns authentication failure; it does not silently downgrade to public.

The client cannot inject `x-veto-principal`, `x-veto-principal-signature`, or `x-veto-gateway-secret`; the gateway strips those inbound headers and creates its own trusted values only after verification.

## Provider setup checklist

For Auth0, Clerk, Supabase Auth, Okta or another OIDC provider, configure the provider rather than changing VETO code:

1. Create an API/resource server audience for VETO.
2. Ensure access tokens are JWTs signed with an asymmetric key supported by the gateway (`RS256` or `ES256`).
3. Grant/emit the `portfolio:read` scope for private portfolio features.
4. Decide tenant mapping: custom claim for organizations or fixed tenant for consumer mode.
5. Put the provider issuer and audience into gateway environment variables.
6. Confirm discovery/JWKS metadata over HTTPS.
7. Test a valid token, expired token, wrong audience token and a token without `portfolio:read` before enabling private portfolio review.

## Deliberate non-goals

VETO does not implement the identity provider's login UI, password handling, MFA, authorization-code callback, refresh-token store or account-recovery system. Those belong to the selected OAuth/OIDC provider and the ChatGPT/App authorization flow. VETO only verifies bearer access tokens at the gateway and derives a minimal internal principal.
