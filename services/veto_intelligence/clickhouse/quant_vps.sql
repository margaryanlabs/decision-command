CREATE TABLE IF NOT EXISTS quant_shadow
(
    kind Enum8('SEED'=1,'HOUR'=2,'DECISION'=3,'REPORT'=4),
    end_ms Int64,
    received_ms Int64,
    payload String CODEC(ZSTD(6)),
    row_digest FixedString(64),
    written_ms Int64 MATERIALIZED toUnixTimestamp64Milli(now64(3))
)
ENGINE = MergeTree
ORDER BY (kind, end_ms, received_ms, row_digest);

CREATE TABLE IF NOT EXISTS quant_macro
(
    provider LowCardinality(String),
    series String,
    received_ms Int64,
    period_ms Nullable(Int64),
    status LowCardinality(String),
    value Nullable(Float64),
    unit LowCardinality(String),
    reason String DEFAULT ''
)
ENGINE = MergeTree
ORDER BY (provider, series, received_ms);
