# VETO ChatGPT App — Submission & Reviewer Package

Status: pre-production / submission preparation

## Product identity

**Name:** VETO — Decision Intelligence

**Category:** Financial decision-support / market intelligence

**One-line description:** VETO gives ChatGPT fresh, evidence-bounded market and portfolio decision intelligence, including readiness, event risk, cross-asset context, historical analogues, thesis stress tests, and read-only portfolio-aware pre-trade risk checks.

## Safety boundary

VETO is decision-support software. It does **not** place, modify, route, or execute trades. Private exchange connections are read-only and must pass a provider-permission verification step before activation. Trading, transfers, and withdrawals must be disabled.

The system should prefer `WAIT`, `VETO`, or `UNAVAILABLE` over fabricated certainty when evidence is stale, incomplete, conflicting, or unavailable.

## Reviewer demo path

1. Open the VETO app in ChatGPT.
2. Ask: `VETO, analyze BTC.`
3. Confirm the response contains evidence freshness/readiness rather than an unsupported buy/sell claim.
4. Ask: `VETO, what could invalidate this view?`
5. Ask: `VETO, run deep research on BTC.`
6. Ask: `VETO, what is the event risk?`
7. Ask: `VETO, explain the cross-asset context.`
8. Optional private demo: ask `VETO, check my private connection.`
9. If no private account is connected, confirm the product reports the private portfolio as unavailable rather than inventing holdings.
10. Optional reviewer-only exchange account: use a dedicated Binance or Bybit account/API key with read permissions only and zero withdrawal/trading permissions.

## Private connection reviewer flow

1. Ask ChatGPT to connect Binance or Bybit.
2. ChatGPT returns a short-lived HTTPS handoff URL.
3. Credentials are entered only on the VETO secure onboarding page, never in the ChatGPT conversation.
4. VETO verifies the signed onboarding session.
5. VETO stores the credential outside the application database using the configured secret store.
6. VETO queries provider permission metadata.
7. Any write/trading/withdrawal capability causes activation to fail closed.
8. A verified read-only connection is activated and receives its first portfolio snapshot.
9. ChatGPT receives only safe connection metadata and portfolio decision outputs, never API credentials.

## Public production URLs required before submission

Set these to real HTTPS URLs before review:

- App/MCP endpoint: `https://<app-domain>/mcp`
- Service readiness: `https://<app-domain>/readyz`
- Privacy policy: `https://<legal-domain>/privacy`
- Terms of service: `https://<legal-domain>/terms`
- Support/contact: `https://<legal-domain>/support`
- Secure provider onboarding: `https://<connect-domain>/connect/<provider>`
- Domain verification: `https://<app-domain>/.well-known/veto-domain-verification`

Do not submit placeholder URLs.

## Production environment contract

### ChatGPT MCP service

Required:

- `VETO_DB_URL`
- `VETO_MCP_PATH=/mcp`
- `VETO_MCP_ALLOWED_ORIGINS=<approved HTTPS origins>`
- `VETO_MCP_MAX_BODY_BYTES=1048576`
- `VETO_MCP_REQUESTS_PER_MINUTE=120`
- `VETO_MCP_MAX_CONCURRENCY=100`
- `VETO_MCP_KEEPALIVE_SECONDS=15`
- `VETO_MCP_GRACEFUL_SHUTDOWN_SECONDS=20`
- `VETO_DOMAIN_VERIFICATION_TOKEN=<deployment-specific token when required>`

### Provider onboarding service

Required:

- `VETO_DB_URL`
- `VETO_PROVIDER_ONBOARDING_SIGNING_SECRET=<strong secret>`
- `VETO_PROVIDER_ONBOARDING_BASE_URL=https://<connect-domain>`
- `VETO_PROVIDER_CREDENTIAL_DIR=<persistent encrypted/secret-backed mount>`

### Provider sync worker

Required:

- `VETO_DB_URL`
- `VETO_PROVIDER_CREDENTIAL_DIR=<same secret-backed mount>`
- `VETO_PROVIDER_SYNC_INTERVAL_SECONDS=60`

Never commit real credentials, signing secrets, reviewer credentials, database passwords, or API keys to GitHub.

## Privacy/data inventory for legal review

Potentially processed data:

- ChatGPT-authenticated owner/tenant binding used for authorization;
- requested symbols and tool inputs;
- market evidence and decision outputs;
- optional read-only portfolio balances/positions when explicitly connected;
- provider connection status and synchronization timestamps;
- operational request IDs and minimal service telemetry.

Sensitive provider API credentials must remain outside normal application tables and must never be rendered into ChatGPT tool output, widgets, logs, analytics events, or error responses.

The final privacy policy must accurately state actual production retention periods, subprocessors, hosting regions, deletion process, contact identity, and legal basis. Do not invent these before deployment choices are finalized.

## Financial-product disclosure copy

Recommended concise product disclosure:

> VETO provides market intelligence and decision-support, not guaranteed outcomes. Market data can be delayed, incomplete, or wrong. VETO may return WAIT, VETO, or UNAVAILABLE when evidence is insufficient. VETO does not execute trades. Users remain responsible for investment decisions and should independently verify material information.

Legal counsel should review jurisdiction-specific investment/advisory language before public launch.

## Reviewer test cases

### Public market path

- Fresh supported symbol -> evidence-bounded analysis.
- Unsupported symbol -> explicit unavailable/unsupported response.
- Stale evidence -> degraded/unavailable decision state.
- Conflicting evidence -> uncertainty is surfaced, not hidden.
- Event risk -> uncertainty increases rather than false precision.

### Private portfolio path

- No authenticated owner -> no private portfolio disclosure.
- Authenticated owner with no connection -> unavailable status.
- Expired connection -> not treated as fresh.
- Read-only provider key -> eligible for activation after verification.
- Trading-enabled provider key -> rejected.
- Withdrawal-enabled provider key -> rejected.
- Revoked connection -> excluded from synchronization.
- Cross-owner request -> denied/fails closed.

### Security path

- Tampered onboarding session -> rejected.
- Expired onboarding session -> rejected.
- Replayed onboarding session -> rejected.
- Oversized MCP request -> rejected.
- Disallowed browser origin -> rejected.
- Excess request rate -> throttled.
- Credential-like fields in UI payload -> removed before rendering.

## Submission release gate

Do not call the app production-ready or submit it for public review until all are true:

- migrations v102-v106 applied in production;
- market worker healthy;
- MCP `/healthz` and `/readyz` healthy;
- provider onboarding `/healthz` and `/readyz` healthy;
- provider sync worker running;
- production HTTPS domains configured;
- origin allowlist configured against the actual ChatGPT/OpenAI integration requirements in force at deployment time;
- privacy, terms, and support pages published with real operator/contact details;
- read-only Binance and/or Bybit smoke test completed using a dedicated test account;
- trading-enabled credential rejection demonstrated;
- credential rotation and revoke demonstrated;
- cross-owner isolation test passed;
- no secrets present in Git history, logs, MCP outputs, widgets, or screenshots;
- CI executes successfully on a working runner;
- rollback procedure tested;
- reviewer demo account/instructions prepared if required.

## Evidence to capture before submission

Keep a dated internal release packet containing:

- deployed commit SHA;
- migration version;
- service URLs;
- `/readyz` responses;
- smoke-test timestamps;
- screenshots of public analysis, unavailable state, connection card, and rejected write-enabled key;
- CI run URL/status;
- provider permission-verification evidence with all credential material redacted;
- privacy/terms/support URLs;
- rollback target SHA.

This document is an engineering/reviewer checklist, not a claim that OpenAI has approved VETO.
