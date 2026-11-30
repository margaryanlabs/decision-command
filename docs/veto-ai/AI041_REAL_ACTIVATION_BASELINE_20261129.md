# AI-041 — Integration and real activation baseline

Date 2026-11-29. Owner instruction: no unauthorized spending, production merge or trade execution.
Baseline fd1d464b90de659d7fdaecb5534a83bf619a5769. QA parent 5d6c99ce5fdcaa6704a2828e488d4d053598e6af. Release base 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553 unchanged at review.

## P0 release lineage

All PRs open/draft/not merged: #923 (00344b2da188192280fab4acce1e74235223ff34) nonmergeable against release; #933 (fe0ef99e24e51e402d7325cf4d08cf1fa2553785), #937 (d554ae2ac2a76746a4d5d64e392132306b48e92b), #964 (fd1d464b90de659d7fdaecb5534a83bf619a5769) mergeable against immediate parents. QA branch qa/veto-ai-rc-20261128 pinned to 5d6c99ce5fdcaa6704a2828e488d4d053598e6af before this evidence-only update. Complete recursive tree review: 3566 release blobs, 3732 candidate blobs, 179 changed paths = 166 additions + 13 modifications, zero deleted; zero .github changes; no paths outside AI/research/AI tests/docs. No automatic merge. This preserves release-base files, not proof of integration with newer independent Chart/HELIX development branches.

Six overlapping paths were previously manually reconciled:
- services/veto_research/veto_research/api.py: combined financial API and Council endpoints; optional context isolation.
- src/routes/api.veto-synapse.ts: strict gateway with Council and archive.
- src/components/ai/veto-synapse.tsx: AI panels plus Global Council/Eye entry.
- src/components/ai/veto-synapse.css: merged AI/Council styles; visual acceptance pending.
- src/routes/veto-ai.tsx: AI workspace plus public fallback.
- tests/veto-synapse-gateway.test.mjs: combined tests, full original regression pending.
Additional strict shared parser src/domain/veto-synapse-request.ts preserved in QA.

## P0 deployed service truth

Render LABS read-only:
- veto-intelligence-research-worker-afl3 live deploy dep-dbvntguk1f9s73fcanhg, commit 282dc720d56cc9d0ac3c6d36c77a2839bc65f969, finished 2026-11-19T22:57:47Z. 25 sequential research_worker_heartbeat messages 2026-11-29 03:48:34–04:12:48 UTC; process heartbeat confirmed independently of chat. Deployed worker source lacks continuous_market and capture_heartbeat; not the new financial worker.
- veto-intelligence-private-api-afl3 live deploy dep-dbvntgflk1mc739v77ig, same old commit, finished 2026-11-19T22:58:14Z. Deployed source only /health, /v1/workspace, /v1/research/jobs, /v1/copilot; no new Market Brief/Sentinel/Contextual endpoints. No app logs returned for checked interval, no direct health/API invocation.
- Genesis PostgreSQL veto-genesis-accept-db-afl3 available per metadata, Postgres 17. Read-only catalog query failed because external IP allowlist empty; do not open allowlist. RLS and schema remain unverified.
- Existing Node QA and P3 Python QA still on old branches, autoDeploy off, last live November 23. No build started. Connector cannot change service branch/build command or pin deploy SHA.
- Local DNS github.com, api.binance.us, pypi.org failed; duckdb and psycopg unavailable. Browser web fetch of Binance.US three klines URLs inaccessible. No approved Binance.US receipt acquired.

## Auxiliary actual market data, not canonical activation

Acquired and preserved 300 actual closed hourly Binance Spot connector rows (100 per symbol; 2026-11-25 00:00 to 2026-11-29 04:00 UTC). Checked 1h contiguous aligned times, decimal text, OHLC ordering and volume. Structured connector rows reserialized in docs/veto-ai/evidence/20261129_BINANCE_SPOT_AUXILIARY_CLOSED_BARS.json; NOT raw Binance.US HTTP receipts, NOT VETO AI Evidence Passport, no original transport byte hash. No source approval flags or provider configuration changed. Calculations are separate JS descriptive rules mirroring selected Market Brief/Regime logic; not execution of server pipeline. Both adjacent slices are retrospective from same retrieved dataset; no prospective proof.

| Symbol | Close 03:00 UTC | Close 04:00 UTC | Change | 24h | Regime | Volatility | 4h/24h |
| --- | ---: | ---: | ---: | ---: | --- | --- | --- |
| BTCUSDT | 59352.01 | 59293.03 | -0.0994% | -1.2264% | MIXED | CONTRACTING | CONFLICT → ALIGNED |
| ETHUSDT | 1645.78 | 1643.49 | -0.1391% | -1.3505% | MIXED | CONTRACTING | CONFLICT → ALIGNED |
| SOLUSDT | 70.48 | 70.36 | -0.1703% | -1.8963% | MIXED | CONTRACTING | ALIGNED → ALIGNED |

All three decreased over last hour; 4h and 24h direction now aligned downward, recent realized volatility contracting vs prior 24h. Descriptive only; no causal claim or calibrated forecast. WAIT. No live Hypothesis Book, Financial Memory, canonical evidence, database writes or second prospective observation. No claim of model training.

## Next required actions

1. Retarget only existing Node QA and P3 Python QA in dashboard to the isolated QA ref and exact revision-gated runner. Check build minutes, no production credentials, safe publish/start path, no provider egress before running. Full build and original regressions pending.
2. Authorized internal disposable DB QA: apply reviewed proposed migrations only in isolated environment, prove two-actor RLS and immutable object replay. Do not expose Genesis database externally.
3. Test new private API/worker using exact approved QA commit and Binance.US access. Capture first real closed observation per BTC/ETH/SOL, persist original evidence and derived Regime/Challenge/Book/Memory; later capture independently following hourly boundary; compare prospectively. Verify server restart/heartbeat and UI read. Do not manufacture past publication.
4. Only after P0 passes, evaluate P1 multi-source context, microstructure, macro, benchmark, Contextual Ask, Chart/HELIX contracts. Prediction Data is a future source with provenance and timestamp policy, not a new implementation.

HOLD. No production merge, trade, migration, deploy, spending action, source flags or Actions settings changed. This commit only adds audit and auxiliary market evidence.
