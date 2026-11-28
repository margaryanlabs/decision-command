# AI-013 — Master integration and release gate (2026-11-28)

Baseline 46ee5c1db5f1882e69e1a5910e040ddfc8920fca, draft PR #964, 14 commits / 43 changed files. Inventoried entire PR diff and inspected core modules, test fixtures, API, gateway, worker, database grants and smoke contract; not a complete line-by-line certification.

CI receipt: GitHub run 46123260444 event push completed startup_failure; jobs endpoint total_count=0. Check-runs only showed Vercel Preview Comments success (not QA). Root cause not established; manual activation workflow has not been dispatched. Native checkout attempted in isolated runtime, git ls-remote failed DNS github.com; duckdb and psycopg unavailable. No new CI service or paid runs requested.

Corrected concrete release risks: bounded content-addressed reads for new agent, prior Market Brief and macro snapshots before loading into memory; macro accepted receipts rebuilt from raw bytes and recomputed facts, reject even a rehashed altered manifest; prior Market Brief recomputed from immutable raw candles before compare/memory; finite memory outcome return. Legacy object reads remain backward compatible and are not globally bounded; actual API storage credentials still require least-privilege review. Extra object reads increase storage requests when prior or macro context exists, exact billing not measured. Macro missing or bad evidence must not be shown as valid; optional macro failures remain unavailable. Added regression tests; no native CI execution claimed.

Release requirements (all mandatory, no production mutation):
- G0 exact branch checkout, dependencies, native Python/TS tests and activation report, not merely mergeable or preview comment.
- G1 disposable PostgreSQL with reviewed 002–005 schema and actor A/B role tests, concurrent admission/cancel/reservation; migration numbering/role audit with parallel Council. No real database yet.
- G2 isolated source permission and actual BTC/ETH/SOL two sequential observations, raw and artifact checksums, no backfill of prospective hypotheses; measure freshness and latency.
- G3 evidence-source permissions, storage quota and read-only API credentials; worker scheduler starvation/restart and rate-limit acceptance.
- G4 Sentinel owner isolation, admission/cancel/overdue, no trading or unsolicited external delivery; UI remains pending.
- G5 macro snapshots licensed/approved, actual source availability and original-vintage limitations; external planner optional and separate consent; no live LLM quality claim.
- G6 standalone RU/EN dark/light physical Fold QA; separate Chart team integration with explicit exact/reference handling; no cross-venue levels.
- G7 actual billing, source costs, full benchmark, risk firewall and release approval. No deployment or paid changes without owner authorization.

Current recommendation HOLD / not commercial release ready. Existing Render worker heartbeat proves process liveness only. No production branch, Chart branch, service configuration, database, order or billing changed.

## Executed isolated storage QA

Exact Git blob hashes verified locally with git hash-object before running: objects.py 3beb0537627dbc83738ae8c6b6c6a300280a1cda; test_objects_bounds.py 4fc091ea2c2f1a8c764a6c056a5c31543fd6218d. Python unittest discover: 3/3 PASS in 0.006s (filesystem size/checksum, S3 ContentLength early rejection and close, S3 missing/false metadata bounded read and close). Only market.digest was extracted unchanged into a minimal shim to bypass unavailable duckdb. S3 transport mocked, local filesystem real. Not native full checkout, not actual S3/provider/DB, not full regression or activation benchmark. Baseline commit under test ec12959dd4e2baa986f176207db423b6cd57c7c3; subsequent doc-only commit does not change tested blobs.
