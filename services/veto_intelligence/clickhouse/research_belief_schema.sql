-- OPTIONAL FUTURE-ONLY research data plane. NOT part of the live scoring path.
-- DO NOT backfill historical available_at from observed_at or the present clock:
-- legacy versioned_feature_values and regime_history lack sufficient
-- publication-time lineage for leak-free retrospective training.
--
-- These are append-only vintages: never use ReplacingMergeTree here because
-- a later provider correction must not erase what was actually knowable at t.
-- Operations must be explicitly approved before this schema is deployed.

create table if not exists research_feature_vintages (
    instrument_id LowCardinality(String),
    horizon LowCardinality(String),
    episode_id String,
    feature_name LowCardinality(String),
    domain LowCardinality(String),
    feature_value Nullable(Float64),
    observed_at DateTime64(3, 'UTC'),
    available_at DateTime64(3, 'UTC'),
    lineage_reference String,
    calculation_version LowCardinality(String),
    quality_index Float32,
    collected_at DateTime64(3, 'UTC') default now64(3, 'UTC')
)
engine = MergeTree
partition by toYYYYMM(observed_at)
order by (instrument_id, horizon, episode_id, feature_name, observed_at, available_at, lineage_reference)
ttl toDateTime(observed_at) + interval 730 day delete;

create table if not exists research_regime_vintages (
    instrument_id LowCardinality(String),
    horizon LowCardinality(String),
    episode_id String,
    primary_regime LowCardinality(String),
    observed_at DateTime64(3, 'UTC'),
    available_at DateTime64(3, 'UTC'),
    model_version LowCardinality(String),
    feature_snapshot_reference String,
    collected_at DateTime64(3, 'UTC') default now64(3, 'UTC')
)
engine = MergeTree
partition by toYYYYMM(observed_at)
order by (instrument_id, horizon, episode_id, observed_at, available_at, model_version)
ttl toDateTime(observed_at) + interval 730 day delete;

-- Caller guarantees that "available_at" is FIRST verifiable publication
-- to VETO and is no later than the original decision if used as evidence.
-- collected_at is an audit timestamp, NOT retroactive evidence availability.
-- Read only with exact instrument+horizon and a frozen cutoff. Do not use
-- unversioned "argMax(value, observed_at)" joins or fill absent features 0.
