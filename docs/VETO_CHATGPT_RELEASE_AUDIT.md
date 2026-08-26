# VETO ChatGPT Release Audit

Status vocabulary:

- `READY_IN_CODE` — implemented with explicit boundaries and tests in this PR.
- `NEEDS_LIVE_TEST` — code exists but must be exercised against a deployed runtime.
- `NEEDS_EXTERNAL_CONFIG` — requires operator/platform configuration.
- `BLOCKED_EXTERNAL` — cannot be completed from repository code alone.

## 1. Public market intelligence

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Capability discovery, readiness, market state, opportunity scanning, historical analogues, thesis stress tests, scenarios, pre-trade analysis, sizing, exit review, autopsy, counterfactuals, causality, event risk, news-impact triage and deep research are implemented with fail-closed evidence semantics.

Release condition: exercise representative live tools and verify stale/missing evidence returns `DECISION_UNAVAILABLE` rather than synthesized values.

## 2. ChatGPT Apps UI

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Decision Card and private connection status card are registered as MCP App resources. Sensitive provider/portfolio fields are projected out before rendering.

Release condition: verify both resources in a real ChatGPT Developer Mode / Apps client.

## 3. Public Auth Gateway

Status: `READY_IN_CODE` / `NEEDS_EXTERNAL_CONFIG` / `NEEDS_LIVE_TEST`

Implemented:

- one public `/mcp` endpoint;
- OIDC discovery and HTTPS JWKS verification;
- issuer/audience/iat/exp/sub validation;
- RS256/ES256 only;
- fixed-tenant and trusted-claim tenant modes;
- public mode without bearer token;
- authenticated mode with minimum `portfolio:read` scope mapping;
- stripping of client-supplied internal VETO identity headers;
- streaming MCP proxy to the private upstream.

Required external config: real OIDC issuer/audience, public HTTPS gateway domain, private MCP upstream, independent principal/gateway secrets, and tenant mapping. Auth0 preset is prepared for the first launch.

## 4. Private MCP HTTP boundary

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

The raw MCP is intended to remain private-network-only. It has `/healthz`, `/readyz`, body/request/concurrency limits, request IDs, security headers and graceful shutdown. Private identity requires both trusted gateway authentication and a short-lived HMAC-signed principal.

Release condition: prove the raw service is not publicly exposed and adversarially test missing gateway secret, bad principal signature, expiry, wrong tenant and wrong owner.

## 5. Private Portfolio VETO

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Authenticated pre-trade analysis can add deterministic portfolio effects such as gross leverage, concentration and factor exposure. Public requests stay public; unavailable private state never creates synthetic portfolio data.

Release condition: prove a market-positive setup can become final `VETO` because of portfolio risk, while public callers see no private fields.

## 6. Binance / Bybit read-only connections

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Implemented provider lifecycle, normalization, permission verification, first sync, scheduled refresh, degradation handling and revoke/rotation foundations.

Release condition: accept a dedicated read-only key and reject an intentionally write-enabled/trading/withdrawal-capable key.

## 7. Secure credential onboarding

Status: `READY_IN_CODE` / `NEEDS_EXTERNAL_CONFIG` / `NEEDS_LIVE_TEST`

Implemented short-lived signed handoff, one-time replay prevention, secure external form and permission verification before activation. API credentials never need to be typed into ChatGPT.

Required external config: public HTTPS onboarding domain, independent onboarding signing secret, `VETO_DB_URL`, encrypted credential master key and key version.

## 8. Encrypted credential persistence

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Migration `v107` adds `private.veto_provider_credentials` with AES-GCM ciphertext, nonce and key-version metadata. Plaintext provider secrets are not intended to be persisted in normal provider/portfolio tables.

Release condition: after live onboarding, inspect the DB and logs and prove no plaintext API key/secret material is present. Restart onboarding/sync and prove encrypted credential resolution still works.

## 9. Provider sync worker

Status: `READY_IN_CODE` / `NEEDS_EXTERNAL_CONFIG` / `NEEDS_LIVE_TEST`

The worker validates production config before opening the DB or scheduler loop, decrypts credentials only in memory and uses a bounded 15–3600 second interval.

Release condition: prove a later scheduled sync advances `last_sync_at` and revoked connections stop syncing.

## 10. Database migrations

Status: `NEEDS_EXTERNAL_CONFIG`

Migrations **v102-v107** cover canonical ChatGPT evidence, private portfolio isolation, provider lifecycle, one-time onboarding sessions and encrypted provider credentials.

Release condition: verify the target DB, back it up, apply all six migrations in order, verify schemas/tables/indexes/grants/RLS, then run public/private smoke tests. Never migrate an unidentified production database.

## 11. Containers and deployment manifests

Status: `READY_IN_CODE` / `BLOCKED_EXTERNAL`

Images/manifests exist for market worker, Auth Gateway, private MCP, provider onboarding and provider sync. The deployment runbook now requires public gateway + onboarding only; raw MCP stays private.

Current external blocker: the connected Railway workspace has an expired trial, so new live deployment/service creation is not currently available. Equivalent hosting remains possible.

## 12. Release validation tooling

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

- `veto-auth-smoke` checks OIDC discovery, gateway readiness, public MCP initialization, public/private isolation and authenticated private boundary when a token is supplied.
- `veto-release-preflight` checks production config for Auth Gateway, MCP, onboarding and sync, then runs live smoke when live URLs are configured.

Release condition: both must pass against the actual production endpoint.

## 13. CI

Status: `BLOCKED_EXTERNAL`

Current GitHub Actions runs still fail before job steps/checkouts execute (`steps=null`). Until runners actually execute checkout/tests/builds, GitHub-hosted CI cannot be claimed green.

Release condition: obtain a current-head run with real executed steps and fix any genuine code/test/build failure it exposes.

## 14. Privacy, terms and submission metadata

Status: `NEEDS_EXTERNAL_CONFIG`

Real operator data is still required for privacy URL, terms URL, support contact, retention/deletion periods, hosting regions, subprocessors and final production domains. No placeholder legal facts should be submitted as real.

## Current release verdict

**CODE VERDICT: CONDITIONAL READY FOR LIVE VALIDATION**

The architecture and primary code paths are substantially built. VETO is not yet release-ready because current-head CI execution, live deployment, production DB migration, OIDC/domain/secret configuration, real provider tests, legal metadata and ChatGPT runtime verification remain external gates.

The next highest-value work is live deployment validation and blocker closure, not adding more analytics engines.
