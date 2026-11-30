# AI-CORE-02 — continuous intelligence, hosted sequence and extended replay

2026-11-30. Render LABS worker srv-dbvnhvff3r2c73cqhco0, live revision c489ceac664d068e5bafd8ce1a8429440ffebcbb. Direct Render log queries covering 06:00–13:00 UTC (including separate 07:00–07:10 query): 24 unique completed observations, 8 per BTCUSDT/ETHUSDT/SOLUSDT; each 99 closed bars; first NO_PREVIOUS_OBSERVATION then COMPARED; all memory receipts gaps=0, active count 1 through 8 per symbol, resolved=0. Each completion reported provider_requests=1 llm_calls=0 training_runs=0. Repeated bars across rolling windows are not unique candles. The worker heartbeat continued past 13:40 UTC. No predictive skill or trading performance established.

At 07:37:24.413470599 UTC the actual worker log emitted VETO_AI_PERSISTED_SEQUENCE_GATE, status PERSISTED_SEQUENCE_PASS: first 1796018400000, second 1796022000000, cutoff 1796023020000, capture revision a9ddd0f1a50f255d3276fb8a2e5f0904dfa7e851, replay revision c489ceac664d068e5bafd8ce1a8429440ffebcbb, database role veto_genesis_research_login. All three symbol evidence IDs matched corresponding completion logs. This is the existing hosted read-only replay receipt, not a new shell execution. Browser_verified=false, quality_claim=NOT_ESTABLISHED.

13:00 UTC evidence identifiers:
- BTC a239d0c8b319fe0ca69a701b5b228eb85cb8c9b26630cdbd79a394531efcf7a4
- ETH c3f43e46d5bd8ac13e43e77b78b6c4b13f12dba84639968c0f1371144c10ef83
- SOL 4f225132a538c4d76239092e90d25bb9a0873613292445303438edb2ac925908

CORE-02 extends the existing sequence_gate rather than introducing a new engine. The bounded chain replay verifies the first memory bootstrap, each adjacent transition, unique evidence/artifact/raw hashes across the entire per-symbol window, exact approved per-hour revision, publication before the next close and all expected hours. It reuses existing verify_observation and compare_memory. The fixed historical hosted runner uses the restricted worker role, repeatable read/read only, no new provider calls and no grant expansion. Expected capture revisions 06–07 a9ddd0f1, 08–13 c489ceac (based on actual deployment history); mismatch must HOLD, not silently accept. No changes to runtime startup or production.

Local Python subset: 3 unittest methods passed, including 8 fault subcases plus bootstrap/comparison failure propagation; the newly authored verify_chain function and equivalent tests were copied to an isolated local Python file with mocked verification callbacks. Full repository Python suite not run. The extended 24-observation PostgreSQL/object replay runner is authored, not executed against hosted storage. Existing connector does not expose an interactive worker shell; do not restart the live worker merely to run it. The first two persisted observations PASS; remaining six hours per asset are supported by worker logs, not independent full replay.

Next: run extended gate in approved existing worker runtime without interruption when available; CORE-03 improve evidence-bound change explanations, contradiction/uncertainty and durable rejected-hypothesis presentation. No paid resources, deploy, migrations or trade authority changes.
