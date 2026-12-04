# AI-047 — release acceptance checkpoint
Parent a775d5f313883adca487b79e1812539b8e18d0dc. HOLD — no live preview or production release.

2026-11-29 read-only Render verification: existing model lab Node QA and macro Python QA still point to November 23 branches, autoDeploy off. Python QA build command runs only older suites and start serves docs. Worker and Private API still on ops/veto-genesis-render-acceptance-20261120. The available connector trigger_deploy only deploys the configured service branch; it cannot retarget branch or set build command, nor pin a commit. No deployment triggered. No new resources or billing changes.

Local execution: Node v22.16.0, TypeScript 5.8.3, Python 3.13.5. No initdb, psycopg or duckdb; DNS lookup for GitHub, Binance.US, npm and PyPI failed. Re-executed original AI-042/043 dialogue fixtures 10/10, AI-044 runtime gate fixtures 3/3, AI-046C memory projection fixture 1/1, exact tested blobs verified. These are isolated checks, not latest full checkout acceptance. Original dialogue module blob 3757ecafd2b3508a643dbc7698c9447b14348015 predates added history/candles; do not count it as current code. Runtime gate blob 47b5f73cc1370a904ca10ca5a615834e94f7fc1a, memory projection 08868be029fbe84a89f95d657c85a0158eb3c566. No independent live observations.

Extend disposable local-only database gate to apply proposed 006 after 001–005 and test two-actor isolation, reservation generation, terminal immutability, missing reply, no actor and worker access. Synthetic SQL tests authored, not executed. They do not substitute for actual concurrent API requests, migration review or live DB acceptance. Existing runtime-gate fixtures included in offline Python gate.

Release order:
1. Pin candidate on explicitly isolated QA ref only after reviewing Cloudflare/GitHub triggers. Retarget existing QA services from dashboard, verify build allowance, no production credentials or public doc exposure, use revision-pinned offline gate.
2. Run native Node and Python suites/build; disposable PostgreSQL 001–006 and concurrent dialogue API tests. Resolve migration numbering with parallel work.
3. Approved private acceptance environment only: verify exact API/worker commits, role grants, shared immutable storage, source approvals, independently captured consecutive closed hours for BTC/ETH/SOL, runtime smoke. Do not enable flags on old production runtime.
4. Browser end-to-end (operator auth, unauthorized denial, actual dialogue, history/delete, evidence chart, mobile Fold/iPhone and desktop, RU/EN Light/Dark). No release claim without receipts.
5. Integrate against then-current production lineage only after explicit owner approval. No new features before these gates.

No ref movement, production changes, source approval changes, migrations, deploy, paid build or trade execution.
