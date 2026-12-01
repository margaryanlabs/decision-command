# ADV-013J — LABS runtime observation coverage (log-level acceptance)

Base 29371549a651b21ba38318e860beb4a230ceb020. Existing Render LABS research worker srv-dbvnhvff3r2c73cqhco0, read-only access. Fixed window 2026-11-30T10:00:00Z inclusive to 2026-12-01T10:00:00Z exclusive, 24 aligned hours x BTCUSDT/ETHUSDT/SOLUSDT = 72 expected slots. Queried app logs filtered by market_observation_complete, financial_memory_receipt, and market_observation_failed separately; each response hasMore=false. No external API acquisition was initiated by this audit.

Completion log audit: 72 records, 72 distinct symbol/hour slots, 0 missing, 0 duplicate slots, 0 invalid records under the checks performed (symbol, aligned hour, window, digest syntax, freshness, bar bounds and timestamp ordering). All 72 artifact IDs and all 72 evidence IDs distinct; 99 reported bars each (overlapping history, not 7128 independent observations). First completion log 2026-11-30T10:01:54.533925495Z; last 2026-12-01T09:02:55.625047616Z. Logged acquisition requests 72; logged LLM calls 0; logged training runs 0. Mean elapsed_ms 1985.9643, max 2916.85. These are reported worker measurements, not end-to-end client latency.

| Symbol | Completed | Mean freshness ms | Min ms | Max ms |
| --- | ---: | ---: | ---: | ---: |
| BTCUSDT | 24 | 107331.3333 | 92873 | 120838 |
| ETHUSDT | 24 | 139440.625 | 125109 | 152839 |
| SOLUSDT | 24 | 171478.7083 | 156550 | 184989 |

72 memory receipt logs, 24 per symbol; max reported gaps 0 for each. Summed resolved counts BTC 27, ETH 22, SOL 21; last active counts 1, 6, 7 respectively. Resolved counts are lifecycle events, not wins, unique independent forecasts or trading results. No matching market_observation_failed logs in this window.

Source cross-check: worker deployment history previously reported c489ceac664d068e5bafd8ce1a8429440ffebcbb (deactivated) and afeb0219214bc839104d109578fba94e0820f70d (live as of previous audit). Both revisions contain identical continuous_market.py blob c992a056c84236e4f0291431eb855bce613381f1. Source performs verify_worker_capture before completing observation: re-reads source, checks checksum, recomputes market facts and validates capture receipts. This corroborates intended meaning of completion logs; does not independently prove storage bytes or deployed image integrity.

Gate status: observed runtime capture coverage PASS (log-level only). Independent ADV013I report execution and raw replay HOLD: internal DB not reachable externally (empty IP allowlist), raw object bytes unavailable, new research branch not deployed. No claim of comparative model skill, live trading edge, authenticated provenance, or production release. No new code/unit tests executed in this step; previous local test counts not rerun. No production or Render configuration changes, no new infrastructure or provider calls initiated. Next: authorize and perform bounded internal replay on reviewed exact revision using existing private network; keep raw archives internal, return only report status and checksum. No public DB access or enabling external models.
