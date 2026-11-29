# AI-041 - Continuous worker publication integrity

QA parent ef22e311109cfa131d91d037b4be1ba1e4a47f93. Existing Render Node and P3 Python QA still target old branches; no new builds. Local DNS github.com, api.binance.us, pypi.org failed; duckdb and psycopg missing. Canonical live captures remain blocked.

The manual live-sequence gate already validated persisted capture bytes and recomputed memory/evolution. Continuous worker now shares that helper (moved to capture_integrity.py; only comment changed), reloads stored source, checks length/hash, replays Market Brief, compares core facts, validates required derived receipts and recomputes lifecycle before marking DB complete. Reservation and no-retry semantics unchanged; no additional provider network call. Extra object read/compute latency not benchmarked.

Selected actual Python functions with mocked store/DB/replay: 12/12 pass in 0.016s: six current capture tests and six worker tests. Original helper Git blob 0a28577a91706067c713c4e77fd7fab00de4d858, worker selected functions blob 061e6fc64f0f58001e183b04fa94f269f3782a3e, worker test blob 4009bf687867140c5f4d30b34674debd848bf559, moved-helper test blob c0aeed34f9cf56f243ed1489f16f3860f8682552. AST extraction dependency injection emitted package metadata deprecation warnings. Full module import, original continuous worker regression, real DB/RLS/source/scheduler/UI not executed. Runner now includes both new worker tests and original test_continuous_market.

HOLD. No production merge, trade, source flag, service, billing, migration or workflow changes. No deploy triggered.
