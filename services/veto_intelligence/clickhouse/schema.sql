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
ttl event_ts + interval 90 day delete;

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
ttl event_ts + interval 90 day delete;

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
ttl event_ts + interval 30 day delete;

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
ttl event_ts + interval 180 day delete;
