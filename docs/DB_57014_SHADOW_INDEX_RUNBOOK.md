# VETO production database P0 — PostgreSQL 57014

**Status: candidate / NOT EXECUTED.** No database changes in this PR.

## Evidence (11 October 2026 UTC)

Production Supabase `iabqsmenoiksrnyoxabz` served anonymous PostgREST HTTP 500 with SQLSTATE 57014 statement timeout on multiple small public read models, including `veto_data_core_catalog`, `veto_market_state_latest`, `veto_runtime_health_latest`. A point-in-time DB process inspection saw 21 active sessions, 7 in I/O wait.

A separate auto-explain log showed a **33,354 ms** shadow-outcome batch from `services/veto_intelligence/veto_intelligence/shadow.py` for `tactical-v0.1`. Its recent-records subquery scans an index on `model_version,created_at`, filters `signal_type='tactical_shadow'` *afterward*, and needs incremental sort on `id`. EXPLAIN estimated around 897,823 matching rows. The same statement repeatedly probes `veto.feature_snapshots` for non-null prices. This is one observed load source, **not proof of the sole root cause**; concurrent worker jobs also contribute.

## Proposed safe maintenance

`ops/sql/20261011_tactical_shadow_concurrent_indexes.sql` is a proposal for two selective indexes. **Do not autoapply via a transactional migration runner.** With DBA approval and sufficient capacity, execute each `CREATE INDEX CONCURRENTLY` using a direct SQL client with autocommit ON in a low-load maintenance window, one at a time. Concurrent indexes can still cause significant I/O pressure. Verify disk size, existing DDL, privileges and available resources first.

Before: capture `EXPLAIN` without `ANALYZE`, query latency, 57014 errors, disk queue and backlogs. After: verify index `indisvalid`, check that planner uses the index, confirm 500/57014 drops over a sustained interval, inspect source freshness and test public guest/mobile routes. If create fails, inspect invalid-index state before retrying. Do not remove prior indexes until formally reviewed. Do not kill workers, suppress scientific logs or relax risk gates.

Until proven, issue #542 **remains OPEN**. PR #543 limits client-side read load and provides manual ChatGPT bridge, but it does not fix all DB worker contention.
