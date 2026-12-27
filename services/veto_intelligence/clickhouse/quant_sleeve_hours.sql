-- Immutable, content-addressed cross-venue panels. Do not put modeled
-- availability timestamps in the live normalized_observations journal.
CREATE TABLE IF NOT EXISTS quant_sleeve_hours
(
    dataset FixedString(64),
    end_ms Int64,
    available_ms Int64,
    received_ms Int64,
    clock_mode LowCardinality(String),
    payload String CODEC(ZSTD(6)),
    row_digest FixedString(64)
)
ENGINE = ReplacingMergeTree
ORDER BY (dataset, end_ms, row_digest);
