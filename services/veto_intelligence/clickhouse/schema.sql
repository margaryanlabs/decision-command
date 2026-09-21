create table if not exists raw_trades (
  venue LowCardinality(String),
  symbol LowCardinality(String),
  event_ts DateTime64(3, 'UTC'),
  received_ts DateTime64(3, 'UTC'),
  price Float64,
  size Float64,
  side LowCardinality(String),
  notional_usd Float64
)
engine = MergeTree
partition by toYYYYMM(event_ts)
order by (symbol, venue, event_ts)
ttl toDateTime(event_ts) + interval 90 day delete;

create table if not exists raw_liquidations (
  venue LowCardinality(String),
  symbol LowCardinality(String),
  event_ts DateTime64(3, 'UTC'),
  received_ts DateTime64(3, 'UTC'),
  price Float64,
  size Float64,
  liquidated_side LowCardinality(String),
  notional_usd Float64
)
engine = MergeTree
partition by toYYYYMM(event_ts)
order by (symbol, venue, event_ts)
ttl toDateTime(event_ts) + interval 90 day delete;

create table if not exists raw_orderbooks (
  venue LowCardinality(String),
  symbol LowCardinality(String),
  event_ts DateTime64(3, 'UTC'),
  received_ts DateTime64(3, 'UTC'),
  best_bid Float64,
  best_ask Float64,
  bid_depth_usd_10bps Float64,
  ask_depth_usd_10bps Float64,
  depth_imbalance Float64,
  spread_bps Float64,
  microprice Float64,
  levels_json String codec(ZSTD(6))
)
engine = MergeTree
partition by toYYYYMM(event_ts)
order by (symbol, venue, event_ts)
ttl toDateTime(event_ts) + interval 30 day delete;

create table if not exists feature_snapshots (
  symbol LowCardinality(String),
  event_ts DateTime64(3, 'UTC'),
  horizon LowCardinality(String),
  source_venues Array(LowCardinality(String)),
  mid_price Float64,
  data_quality_score Float64,
  market_integrity_score Float64,
  features_json String codec(ZSTD(6))
)
engine = MergeTree
partition by toYYYYMM(event_ts)
order by (symbol, horizon, event_ts)
ttl toDateTime(event_ts) + interval 180 day delete;

-- Provider-native payloads are kept out of Postgres.  Retention can be replaced
-- with object-storage export for licensed sources whose terms allow it.
create table if not exists raw_observations (
  provider LowCardinality(String),
  venue LowCardinality(String),
  instrument_id LowCardinality(String),
  provider_symbol LowCardinality(String),
  asset LowCardinality(String),
  quote_currency LowCardinality(String),
  market_type LowCardinality(String),
  observation_type LowCardinality(String),
  provider_ts DateTime64(3, 'UTC'),
  ingestion_ts DateTime64(3, 'UTC'),
  sequence_id String,
  fingerprint FixedString(64),
  raw_reference String,
  raw_payload_json String codec(ZSTD(9)),
  schema_version LowCardinality(String),
  quality_flags Array(LowCardinality(String))
)
engine = ReplacingMergeTree
partition by toYYYYMM(provider_ts)
order by (instrument_id, observation_type, provider, provider_ts, fingerprint)
ttl toDateTime(provider_ts) + interval 30 day delete;

create table if not exists normalized_observations (
  provider LowCardinality(String),
  venue LowCardinality(String),
  instrument_id LowCardinality(String),
  observation_type LowCardinality(String),
  provider_ts DateTime64(3, 'UTC'),
  ingestion_ts DateTime64(3, 'UTC'),
  sequence_id String,
  fingerprint FixedString(64),
  values_json String codec(ZSTD(6)),
  schema_version LowCardinality(String),
  quality_flags Array(LowCardinality(String))
)
engine = ReplacingMergeTree
partition by toYYYYMM(provider_ts)
order by (instrument_id, observation_type, provider_ts, provider, fingerprint)
ttl toDateTime(provider_ts) + interval 180 day delete;

create table if not exists versioned_feature_values (
  instrument_id LowCardinality(String),
  observed_at DateTime64(3, 'UTC'),
  feature_name LowCardinality(String),
  feature_value Nullable(Float64),
  feature_text Nullable(String),
  lookback LowCardinality(String),
  calculation_version LowCardinality(String),
  source_inputs Array(LowCardinality(String)),
  lineage_refs Array(String),
  quality Float32,
  schema_version LowCardinality(String)
)
engine = ReplacingMergeTree
partition by toYYYYMM(observed_at)
order by (instrument_id, feature_name, calculation_version, observed_at)
ttl toDateTime(observed_at) + interval 730 day delete;

create table if not exists regime_history (
  instrument_id LowCardinality(String),
  observed_at DateTime64(3, 'UTC'),
  primary_regime LowCardinality(String),
  probabilities_json String codec(ZSTD(3)),
  evidence_json String codec(ZSTD(3)),
  confidence Float32,
  model_version LowCardinality(String),
  source_feature_snapshot String
)
engine = ReplacingMergeTree
partition by toYYYYMM(observed_at)
order by (instrument_id, model_version, observed_at)
ttl toDateTime(observed_at) + interval 730 day delete;

create table if not exists capital_regime_history (
  observed_at DateTime64(3, 'UTC'),
  primary_regime LowCardinality(String),
  probabilities_json String codec(ZSTD(3)),
  evidence_json String codec(ZSTD(3)),
  confidence Float32,
  model_version LowCardinality(String),
  source_snapshot_ids Array(String)
)
engine = ReplacingMergeTree
partition by toYYYYMM(observed_at)
order by (model_version, observed_at)
ttl toDateTime(observed_at) + interval 730 day delete;
