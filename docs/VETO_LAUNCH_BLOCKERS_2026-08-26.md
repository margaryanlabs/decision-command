# VETO launch blockers — 2026-08-26

This is the current release-state snapshot for the ChatGPT-facing VETO stack. It separates code-complete work from external configuration and live validation.

## Current code status

The VETO ChatGPT branch contains:

- public MCP decision-intelligence tools and ChatGPT cards;
- private owner-scoped Portfolio VETO;
- Binance/Bybit read-only provider lifecycle, permission verification and sync;
- encrypted provider credential persistence;
- secure provider onboarding;
- OIDC/JWKS Auth Gateway with public and authenticated modes on one `/mcp` endpoint;
- Railway service manifests and deployment runbooks;
- live auth-gateway smoke-test script.

Code verdict: `CONDITIONAL_READY_FOR_LIVE_VALIDATION`.

## GitHub Actions blocker

Fresh workflow runs for the current PR head still fail before any job step starts. The `python-core`, Docker build jobs and auth-gateway build all report no executed steps (`steps=[]`). This is not evidence of a Python or Docker test failure because checkout never begins.

Required action outside code:

1. Fix the GitHub Actions runner/account/workspace issue.
2. Re-run the latest PR workflow.
3. Require the complete unit-test suite and all production Docker images to pass before marking the PR ready.

## Existing Railway state observed

Workspace contains two projects named `VETO Intelligence`.

The older populated project currently has services including:

- `veto-intelligence-worker`
- `veto-intelligence-worker-live`
- `veto-web-production`
- `veto-web-v58-test`

Their latest recorded deployments are failed/stale from August 12–13. The most recent inspected worker failure was caused by Railpack reporting `No start command detected` before deployment.

Important: the service's current Railway configuration is newer than that stale failure and now points to:

- repository: `margaryanlabs/decision-command`
- root: `/services/veto_intelligence`
- Docker builder
- Dockerfile: `Dockerfile`
- start command: `veto-intelligence`
- readiness path: `/readyz`

Therefore the historical `No start command detected` log should not be treated as proof that the current service configuration still has the same defect. A new deployment is required to validate the current config.

## Do not deploy yet without operator confirmation

The next Railway deployment is intentionally not triggered by this audit. Deployment changes production state and should be performed only after explicit approval for a live deploy.

## Required Railway topology for launch

1. **VETO Auth Gateway — PUBLIC**
   - ChatGPT connects to `https://<gateway-domain>/mcp`.
   - OIDC/JWKS verification happens here.
   - No raw provider API credentials.

2. **VETO ChatGPT MCP — PRIVATE NETWORK ONLY**
   - no public domain;
   - receives signed VETO principal only from Auth Gateway;
   - requires `VETO_DB_URL`, principal signing secret and trusted gateway secret.

3. **Provider onboarding — PUBLIC HTTPS**
   - only public surface that accepts Binance/Bybit credential input;
   - credentials encrypted before DB persistence;
   - no credentials in ChatGPT conversation.

4. **Provider sync — PRIVATE WORKER**
   - same credential master key version as onboarding;
   - no order/transfer/withdraw functionality.

5. **Market intelligence worker**
   - canonical evidence publisher;
   - existing runtime/data-provider configuration.

## External configuration still required

- production Postgres reachable through `VETO_DB_URL`;
- migrations through `v107` applied after backup/target verification;
- OIDC provider selected and configured;
- OIDC issuer + API audience;
- `portfolio:read` scope/permission available in issued access tokens;
- `VETO_OIDC_TENANT_MODE=fixed` + stable fixed tenant for first consumer launch, or trusted org claim for B2B;
- independent strong secrets for principal signing, trusted gateway and onboarding session signing;
- 32-byte credential master key stored outside git;
- public HTTPS domain for Auth Gateway;
- public HTTPS domain for provider onboarding;
- raw MCP kept private;
- actual privacy-policy URL;
- actual terms URL;
- support contact;
- real retention/deletion policy and subprocessors/hosting-region disclosure.

## Live validation sequence

After explicit deployment approval:

1. deploy/update the market worker;
2. apply migrations through `v107`;
3. deploy private MCP;
4. deploy public Auth Gateway and verify `/healthz` + `/readyz`;
5. run `scripts/smoke_auth_gateway.py --gateway https://<gateway-domain>` for public MCP initialize;
6. obtain a real test OIDC access token with `portfolio:read`;
7. rerun smoke test with `--token`;
8. deploy provider onboarding + provider sync;
9. connect a dedicated read-only Binance or Bybit test key;
10. prove write-enabled key rejection;
11. prove encrypted-only credential row;
12. prove first portfolio snapshot + later scheduled refresh;
13. connect the public gateway MCP URL in ChatGPT Developer Mode/Apps flow;
14. run reviewer test cases;
15. only then move PR #118 out of draft and prepare public submission.

## Current launch decision

Do **not** call VETO production-ready today based only on repository state.

The architecture and implementation are substantially built. The remaining blockers are predominantly external/live: CI runner execution, Railway deployment, DB migrations, OIDC setup, real domains/secrets, legal URLs and end-to-end verification.
