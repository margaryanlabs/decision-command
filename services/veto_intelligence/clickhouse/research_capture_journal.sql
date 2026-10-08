-- Research-only, future-only, optional schema. NOT applied to production.
-- Run only after a reviewed research-data/retention policy is in place.
-- A single immutable row holds a complete label + source-feature snapshot,
-- avoiding partial training examples from multi-table asynchronous inserts.
--
-- NOT an exactly-once storage engine. MergeTree can contain duplicate capture IDs.
-- Always verify sha256, deduplicate identical capture_id/payload hashes, and
-- REJECT conflicting repeats in the read path (belief_capture_journal.py).
--
-- Payload sha256 protects accidental corruption; it is NOT a signature or
-- proof a venue transmitted a message. Source lineage still must be verified.

create table if not exists research_belief_capture_journal (
    capture_id FixedString(64),
    payload_sha256 FixedString(64),
    instrument_id LowCardinality(String),
    horizon LowCardinality(String),
    episode_id String,
    event_observed_at DateTime64(3, 'UTC'),
    available_at DateTime64(3, 'UTC'),
    payload_json String codec(ZSTD(6)),
    inserted_at DateTime64(3, 'UTC') default now64(3, 'UTC')
)
engine = MergeTree
partition by toYYYYMM(available_at)
order by (instrument_id, horizon, available_at, capture_id)
ttl toDateTime(available_at) + interval 730 day delete;

-- The independently running, explicitly opted-in observer must persist a
-- frozen ResearchCapture object before attempting INSERT and replay the SAME
-- payload for retries. Rebuilding a capture with a later timestamp changes the
-- payload hash: conflicting instances become quarantined in the reader.
--
-- Never use INSERT into legacy versioned_feature_values/regime_history to
-- manufacture historical availability, and never substitute current data for
-- the original first-publication time.
