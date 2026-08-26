# VETO ChatGPT Release Audit

Status vocabulary:

- `READY_IN_CODE` — implemented with explicit boundaries and test coverage in this PR.
- `NEEDS_LIVE_TEST` — code path exists but must be exercised against a deployed runtime.
- `NEEDS_EXTERNAL_CONFIG` — requires operator/platform configuration rather than more repository code.
- `BLOCKED_EXTERNAL` — cannot be completed from repository code alone.

## 1. Public market intelligence

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Implemented surfaces include capability discovery, analysis readiness, fresh market state, opportunity scanning, historical analogues, thesis stress tests, public scenarios, canonical pre-trade analysis, public sizing, exit review, decision autopsy, persisted counterfactuals, cross-asset causality, event risk, news-impact triage, deep research and immutable decision explanation.

Release condition: exercise representative tools through a real Streamable HTTP MCP connection and verify stale/missing evidence returns `DECISION_UNAVAILABLE` rather than synthesized values.

## 2. ChatGPT Apps UI

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Decision Card and private connection status card are registered as MCP App resources. Sensitive portfolio/provider fields are projected out before UI rendering.

Release condition: validate rendering in ChatGPT Developer Mode / supported MCP Apps client using the deployed resource URIs.

## 3. MCP HTTP boundary

Status: `READY_IN_CODE` / `NEEDS_EXTERNAL_CONFIG`

Implemented:

- `/mcp` Streamable HTTP transport
- `/healthz` liveness
- `/readyz` DB + config readiness
- request IDs
- body-size limits
- per-client request limiting
- concurrency limits
- configurable HTTPS origin allowlist
- graceful shutdown / keepalive bounds
- no-store/security response headers
- configurable domain-verification endpoint

Required external config:

- `VETO_DB_URL`
- `VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET`
- production HTTPS domain
- `VETO_MCP_ALLOWED_ORIGINS` once final ChatGPT origin requirements are confirmed
- optional `VETO_DOMAIN_VERIFICATION_TOKEN` only when an actual verification challenge is issued

## 4. Private identity and tenant boundary

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Private identity is accepted only through a server-signed principal envelope. Prompt arguments cannot self-assert owner or tenant identity. Owner-scoped portfolio queries bind portfolio ID, tenant ID and owner subject.

Release condition: adversarial live tests for tampered signature, expired principal, wrong tenant, wrong owner and public request fallback.

## 5. Private Portfolio VETO

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Authenticated canonical pre-trade can add deterministic portfolio effects including gross leverage, concentration and factor exposure. Public requests stay public. Stale/unavailable private state falls back safely rather than inventing portfolio data.

Release condition: seed a dedicated test portfolio, verify `MARKET ENTER + portfolio breach -> final VETO`, then verify public callers cannot observe private fields.

## 6. Binance / Bybit read-only connections

Status: `READY_IN_CODE` / `NEEDS_LIVE_TEST`

Implemented:

- provider connection lifecycle
- external credential reference/version model
- Binance and Bybit normalization
- read-only permission verification
- onboarding permission gate
- first snapshot sync
- scheduled refresh worker
- degraded-connection handling
- revoke/rotation foundations

Release condition: one dedicated test API key per provider with trading, transfer and withdrawal capabilities disabled. Confirm write-capable keys are rejected.

## 7. Secure credential onboarding

Status: `READY_IN_CODE` / `NEEDS_EXTERNAL_CONFIG`

Implemented:

- short-lived signed handoff session
- one-time replay prevention
- secure external form
- no credential entry in ChatGPT
- credential file store with restrictive permissions
- permission verification before activation
- success/rejection flow

Required external config:

- public HTTPS onboarding domain
- `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET`
- persistent secret volume mounted at `VETO_PROVIDER_CREDENTIAL_DIR`
- database migrations through v106

## 8. Provider sync worker

Status: `READY_IN_CODE` / `NEEDS_EXTERNAL_CONFIG`

The worker now validates production configuration before opening the DB or entering the scheduler loop. It requires canonical `VETO_DB_URL`, credential directory and a bounded sync interval.

Release condition: deploy as a long-running process with the same persistent credential volume as onboarding and confirm successful `last_sync_at` refresh.

## 9. Database migrations

Status: `NEEDS_EXTERNAL_CONFIG`

Migrations v102-v106 cover canonical ChatGPT evidence, private portfolios, provider connections/lifecycle and one-time onboarding sessions.

Release condition:

1. verify target database/project
2. take backup/snapshot
3. apply migrations in order
4. verify expected schemas/tables/indexes/grants
5. run public and private smoke tests

Do not apply migrations automatically to an unidentified or unverified production database.

## 10. Containers and Railway manifests

Status: `READY_IN_CODE` / `BLOCKED_EXTERNAL`

Images/manifests exist for market worker, ChatGPT MCP, provider onboarding and provider sync.

External blockers:

- Railway/account plan must permit service creation/deployments
- domains, volumes and service environment variables must be configured
- live build/runtime health must be observed

## 11. CI

Status: `BLOCKED_EXTERNAL`

Recent GitHub Actions runs on this branch have reported failures before job steps/checkouts execute (`steps=[]`). Until runners execute, GitHub-hosted CI cannot be claimed green even though test/build definitions exist.

Release condition: obtain at least one current-head run where checkout executes, then fix any actual code/test/build failures exposed by that run.

## 12. Privacy, terms and submission metadata

Status: `NEEDS_EXTERNAL_CONFIG`

Repository submission documents are prepared, but the following must use real operator information:

- privacy policy URL
- terms URL
- support contact
- data retention periods
- hosting region(s)
- subprocessors
- deletion/revocation procedure
- final production domain(s)

No placeholder legal facts should be submitted as if they were real.

## Current release verdict

**CODE VERDICT: CONDITIONAL READY**

The architecture and primary code paths are implemented far beyond prototype level, but VETO is **not yet release-ready** because live deployment, current-head CI execution, production database migration, legal/operator metadata and real MCP/ChatGPT runtime validation remain uncompleted external gates.

The next highest-value work is therefore deployment validation and blocker closure, not adding more analytics engines.
