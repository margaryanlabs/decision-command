# AI-017 — Live runtime acceptance / blocked pending isolated runtime

Read-only inventory, 2026-11-28. Baseline 88f81b25586abeb7581c5e147c1942333e404bcf. No Render writes, builds, DB connections/migrations, model calls, order calls, or production changes.

- Render LABS: 53 services, zero registered Workflows. Existing macro QA srv-dc1t4kks728c73dcoc40 (free), live deployment dep-dc1t6e2fngtc738jo6tg, commit 1d3dc0a8d4f7f85c67c9c3b54d40240a60c1aa98 (Nov 23); existing SEC QA srv-dc1sq5d6e07s73e9srlg, commit 482bf07cfcb86c7d9ff99990b7437b465b8fe3a0 (Nov 23). Both manually deployed, older branches; their start commands publish docs/veto-ai via HTTP. Do NOT redeploy activation branch with that start command; it contains internal QA documents. Build quota/cost not available from connector.
- Existing Genesis worker and API remain on 282dc720d56cc9d0ac3c6d36c77a2839bc65f969 (Nov 19), deploys dep-dbvntguk1f9s73fcanhg and dep-dbvntgflk1mc739v77ig. Neither is the activation branch.
- Render lists three available DBs: veto-genesis-accept-db-afl3, veto-helix-accept-db-afl3, veto-helix-execution-production-hve2. No dedicated new disposable G1 instance. Do not use any of these for new QA migrations.
- GitHub run 46124746290 startup_failure, zero jobs. No runner execution. Container Python 3.13.5, no duckdb/psycopg or PostgreSQL binaries; github.com, api.binance.us and api.bls.gov DNS all fail with EAI_AGAIN. No verified network-capable isolated runtime.

## Acceptance procedure (not executed)
Use an already available isolated Linux machine/runner with Python 3.12, Git checkout of this exact revision, network, PostgreSQL executables, no production secrets, and no extra paid capacity. Confirm source authorization and actual available build allowance before any hosted execution. Native activation workflow stays manual; new workflows need dispatch availability, not a production merge.

G0: run existing .github/workflows/veto-ai-activation-qa.yml commands from full clean checkout. G1: VETO_RUN_DISPOSABLE_PG_QA=true bash services/veto_research/scripts/qa_disposable_genesis_rls.sh, non-root. Existing SQL probe is still not a concurrency certificate.

G2: new local-only live_sequence_acceptance.py runs real Market Brief / Financial Memory pipeline with private FilesystemObjects. Two invocations only, consecutive real UTC closed-candle hours; wait for source settlement in each hour, use same clean checkout, same owner-only directory outside repository. Not a backfill or scheduled job. With approved Binance.US data usage:
```sh
export PYTHONPATH=services/veto_research
export VETO_MARKET_BRIEF_SOURCE_APPROVED=true
export VETO_GLOBAL_CONTEXT_SOURCE_APPROVED=false
python -m veto_research.live_sequence_acceptance --directory "$HOME/veto-g2-private"
# After the next actual hourly close and settlement, supply first receipt hash:
python -m veto_research.live_sequence_acceptance --directory "$HOME/veto-g2-private" --previous-receipt FIRST_RECEIPT_SHA256
```
FIRST_CAPTURED is not G2 completion. SEQUENCE_CAPTURED requires all BTC/ETH/SOL source-matched observations, actual prior publication before next close, contiguous memory lineage and immutable source/artifact reads. Receipts record hash IDs, latency/freshness and observed memory counts. No raw data uploaded/published automatically. Local system clock trust and trusted checkout/operator are assumptions. No statistical quality claim. G2 only tests local live source/analysis chain, not continuous worker DB persistence, Sentinel RLS, macro capture, or hosted service acceptance.

New Python source passed py_compile in container, local git blob 5b6c94d34e92ff4504783915e114737dadb9ee2f. No dependency import or real runtime tests possible here. Release HOLD; do not pretend first or second capture succeeded. No recurring tasks created.
