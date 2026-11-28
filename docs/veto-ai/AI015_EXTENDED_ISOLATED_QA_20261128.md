# AI-015 — Extended isolated QA (2026-11-28)

Baseline 9f71dd5b7e9733b62e145f1b0b0c1ab548c13c04; fixes efec626fcb90e7444edb27cd968032f6f9a686af. Draft PR #964 only. No deployment, production, paid infrastructure, orders or migrations.

## Executed evidence (actual local Python 3.13 isolated process)
Exact copied Git blob hashes verified with git hash-object:
- financial_memory.py 4fa9c076acc6a55642b0e0e8da72d12dc64e4e47, test_financial_memory.py 4f0e24ffd29ac6af8b3444a341ac0601568cc0d7: 7/7 PASS, 0.039s.
- scenario_sentinel.py a9f43b04664863ed23b8e16df01fdbff3cfd890d, test_scenario_sentinel.py a6a88e3833b7bac418554b15e26ec43ae91972ec: 7/7 PASS, 0.026s.
- initial contextual_agent.py 44e358a3893991eaa529c6d5f7207d29a02c7111, test_contextual_agent.py decd2d6b651d22af68a0a2ea42be357f34b4ff44: 6/6 PASS, 0.027s.
- after hardening contextual_agent.py 34923c286126a6b7a73b9f116ca7d5b12b7a4e34, test_contextual_agent.py 343da71745a35ffa40e8e264c456c35458e1f723: 9/9 PASS, 0.015s.
- activation_benchmark.py 3ef205337f7486d0aed29ee235edd5bdb9e7c60a, finance_benchmark.py 1e0033fb6f471d72371bf8fda57e31b14167267e: executed actual CASES functions separately. 12 PASS, 0 FAIL, 1 SKIP (MACRO_AVAILABILITY). No full official integration report generated; no full PASS. Passed ARITHMETIC_3_ASSETS, UNFINISHED_CANDLE, INVALID_INPUT, CROSS_SCOPE, TIMEFRAME_CONFLICT, REBUILD_TAMPER, MEMORY_GAP, SENTINEL_GAP, MISSING_EVIDENCE, MALICIOUS_PLANNER, PRIVATE_PLANNER, FACT_MATCH_AND_LEAKAGE.

Local dependencies: exact market_brief and objects blobs as documented in AI014, extracted market normalization/hash functions (duckdb absent), prior manually transcribed market fixture, explicit NOT_CONFIGURED global_context shim, copilot PROVIDER/MODEL/configured_model extracted (not full Copilot). Synthetic inputs, mock DB and LLM transport, real local filesystem. Unit suites include overlapping invariants; do not sum as independent evidence of quality. No provider connection, actual user records, RLS, browser, training, or real data. 23 distinct unit test methods in these three final suites, 12 executed integration cases, one omitted. Timings local only.

## Reproduced defect and repair
Baseline agent answer() raised TypeError/KeyError for malformed tool results. Now checks individual result state/scope/receipt shape, canonical finite JSON, 64 KiB response bound and renderer prerequisites, isolates bad sections as UNAVAILABLE without suppressing other sections. External planner restricted to four public sections; explicit local routing handles Sentinel, no external selection of private tool. Rechecks planner return at dispatch boundary. New tests for malformed payload, cross-scope, invalid evidence identifier, non-finite/oversize, unsupported/private planner. This is a boundary check, not proof that every derived memory or macro claim is independently verified; those need original sources and runtime tests. No general personal-data classifier or external LLM certification.

## Remaining blockers
Native CI and PostgreSQL G1, actual Binance.US source G2, full macro parser and integration suite, external provider and real runtime remain unverified. Do not release until approved G0-G7 evidence. No new provider calls or infrastructure activated. HOLD.
