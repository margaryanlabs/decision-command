# AI-040 — Integrated RC gateway acceptance

Candidate under test: 2bc12740310bae033d225582c5b589afaeff9473, parent approved-release-lineage snapshot 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553. This is an unreferenced candidate, not PR #964 HEAD and not a deployment.

## Executed checks

- GitHub full recursive tree: checked the seven manually reconciled files for quoted local alias imports; no missing target paths detected. Python API declares 16 distinct HTTP routes (including /health), retaining Council, archive and new AI routes. This is a static path/route check, not an import execution or full build.
- Exact isolated source files verified against candidate Git blob identities: gateway 0e091cb1cf1a9813bdabbd4250b9ebf68cd58082, strict envelope eab8c4642fdc46923659b35c0e2ace2ef290f4b4.
- Node 22.16.0, TypeScript 5.8.3: transpiled actual gateway, executed actual GET/POST handlers with injected router, authentication, paper evidence, data projections and fetch. 11/11 tests PASS, 0 failed, repeated in repository-relative layout (728.716 ms entire Node test run, not production latency). Test blob 45ad1ab6e09a944c3abae65dd87f6d9ab08ac91f.
- Cases: disabled/unauthorized, six private read routes and no-store, ambiguous query and invalid symbols, five research actions and actor boundary, forged paper receipts, malformed/oversized envelope, disabled Council/history, enabled Council server-generated projection, archive fields, invalid origins, upstream failures. Network and provider calls mocked; zero real external calls or paid inference. No actual FastAPI, Supabase, or model execution.
- Reproduce from candidate checkout with installed TypeScript: node --experimental-strip-types --test tests/veto-ai-rc-gateway.integration.mjs

## Remaining release blockers

Local clone failed DNS (github.com), duckdb and psycopg missing. Full project typecheck, original combined gateway suite, React/browser and Python runtime not executed. Mocked Council source functions are not validation of actual macro providers or paid model behavior. Need exact candidate checkout, dependency installation, authenticated owner-isolation/API/DB/worker/storage acceptance, actual approved market sequence, browser/Fold and production performance evidence. GitHub Actions remains under owner control. No workflow files, refs, production, billing, Chart or HELIX changes. HOLD.
