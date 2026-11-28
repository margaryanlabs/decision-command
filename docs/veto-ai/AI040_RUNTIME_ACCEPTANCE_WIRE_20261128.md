# AI-040 — Runtime acceptance, offline wire contract

Baseline f09704ff3ae72a6179eab9214f28d8b86fb2424e; PR #964 remains draft and HOLD. Two Actions runs 46146990094 and 46146985756 returned completed/startup_failure; check-runs list empty. No rerun or workflow/billing changes. Cause not independently verified. Local git ls-remote failed DNS (github.com); full checkout and npm dependencies unavailable; duckdb and psycopg missing.

## Evidence recorded in this step
- Actual Python calculation modules on visible synthetic raw depth/OI/funding JSON, in-memory object replay, paired derivative receipts, synthetic synchronized close series, hypothesis and financial reasoning. Serialize across Python subprocess boundary to real six TypeScript domain modules. Six new wire tests PASS.
- Local repeat: 42/42 Node tests (36 existing plus 6 wire), 15/15 server regression, strict tsc on six domain modules PASS. Node 22.16.0, Python 3.13.5, tsc 5.8.3. Isolated local copies; not full checkout or HTTP/API integration. New tested blobs: Python 085bf839076f6d9f01059fd9b877bd20c9aa63cc; JS 7100294eca00a47e2f116e3031907dcee2398469.
- No actual exchange requests, hosted DB reads/writes, paid inference, training or deployment. Source approval flags in fixture isolated via patch.dict; infrastructure untouched.

## Reproduce from clean checkout
```sh
node --experimental-strip-types --test tests/veto-ai-wire-contract.integration.mjs
PYTHONPATH=services/veto_research python -m veto_research.intelligence_benchmark --revision "$(git rev-parse HEAD)" --output intelligence-regression.json
```
Wire test explicitly invoked, not added to generic frontend-only test scripts. Requires Python and Node; no external provider requests.

## Release checklist
- PASS (isolated): AI-033–038 domain arithmetic, raw replay, evidence expiry, nested identity, scoped hypothesis, abstention, Python-to-TypeScript serialization.
- BLOCKED: exact full checkout, npm build, project-wide typecheck, full Python dependency suite; native Actions startup failure.
- NOT RUN: authenticated API/DB/worker/storage, browser (desktop/mobile/Fold), real approved source acquisition and consecutive observations, production latency/cost, independent blind evaluation. No release readiness or commercial performance claim.
- Review stacked base #937 and related pending PRs before merge. Owner approval and verified environment required before resource or deployment changes.
