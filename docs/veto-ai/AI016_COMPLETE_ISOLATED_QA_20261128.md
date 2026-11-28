# AI-016 — Complete isolated activation suite (2026-11-28)

Baseline 0a7826e776f277f3dc00fc4997758a9bf1d8de54; no source edits in this evidence-only commit. Full selected local regression run: 57 of 58 discovered methods executed, 57 PASS, 0 FAIL in 0.382s. The private FastAPI auth/approval/quota test was excluded because the native dependency stack is not present. This is not the full repository test suite.

| Suite | Passed / executed |
|---|---|
| Evidence Storage | 3/3 |
| Market Brief | 8/8 |
| Financial Memory | 7/7 |
| Sentinel | 7/7 |
| Contextual Agent | 9/9 |
| Continuous Market | 5/5 |
| Global Context | 7/7 |
| Observatory | 5/5 |
| Chart Integration | 6/6 |

Actual isolated Python 3.13.5 execution with mocked HTTP and DB, real temporary filesystem. All 13 activation_benchmark CASES now executed via actual CLI, 13/13 PASS. The previously skipped macro case now passes using the real global_context.py and copied original parser functions; no live source calls. Report: AI016_ACTIVATION_BENCHMARK_ISOLATED.json. Original local report SHA256 b2df4077988a6e5c94407ac48ca1282687be03a07e056eceb84a9543178ebc90. Report generated 08:11:44 UTC. Local latency is not production latency. This synthetic benchmark is not blind, independent, or proof of predictive quality.

## Exact-source scope and deviations

Newly copied and verified exact Git blob hashes:
- chart_integration.py 35c1598c5a6278b02af26b2bd560052db76c70e6; test_chart_integration.py fc4a5c1609ef13a256446ca16d033418cf849817.
- continuous_market.py 2c56b6edec0ba434049ffdb2416fb9410fb0d5d8; test_continuous_market.py 61fde9ab9a92e44146ea544ecf45e9faf67b0606.
- observatory.py 9e619d678d60743ebea4fdc7e5e2dea6e827b63b; test_observatory.py e9b6814b1cb70549f7673ff1796222d46ad9b852.
- global_context.py 2c4d4bf1ce783ca3df597c8ecda2ceb9b8e9d6eb; test_global_context.py ed6d03d91b693dde2c3a8405af632e8c1bb53896.
- prior copied exact market_brief, objects, financial_memory, scenario_sentinel, contextual_agent, finance_benchmark, activation_benchmark, respective tests as in AI-013/015. The locally transcribed test_market_brief.py remains non-identical as previously disclosed (current local Git blob cdfd89b8719f7984d7930de2eac7fa24c69b72b5). Partial dependency modules: market normalization/hash extracts; copilot provider/model/approval extracts; db.session deliberately raises, no DB connection; official_macro_evidence and sec_pit_benchmark copied prefixes through source parsers (not full files). Local prefix SHA256 359b8d8cc6739fe98b9b5d39e2a1e71282b72b2618fa6c3079f40e165c779ef6 and f8ba6d00277f7bfe79bca7f855810143db6a4793b292398035edfab8fd1dbdd3. No full checkout or native CI certification.

## Stop condition / next acceptance
DNS resolution retested for github.com, api.binance.us, api.bls.gov: gaierror -3. psql, initdb and pg_ctl absent. G0 isolated regression complete within stated scope, native API, TypeScript and full CI remain open. G1 disposable actual PostgreSQL RLS probe and concurrency, G2 real BTC/ETH/SOL observations, actual macro captures and deployment remain blocked by environment. Do not keep adding synthetic functionality as a substitute for those gates. Next execution needs a separately authorized isolated runtime with network and PostgreSQL, without production credentials or additional paid resources. Check Render LABS existing QA capacity and CI recovery before any build or deploy; do not repurpose production, invoke a paid job or enable external planner without approval. G7 HOLD.

No real orders, database mutations, deployed service changes, paid calls or added infrastructure.
