-- P0 candidate. Manual maintenance only. Do not run via transactional migration.
CREATE INDEX CONCURRENTLY IF NOT EXISTS signal_observations_tactical_recent_idx
ON veto.signal_observations (model_version, created_at DESC, id DESC)
WHERE signal_type = 'tactical_shadow';

CREATE INDEX CONCURRENTLY IF NOT EXISTS feature_snapshots_valid_price_ts_idx
ON veto.feature_snapshots (symbol, event_ts DESC)
INCLUDE (mid_price)
WHERE mid_price IS NOT NULL;
