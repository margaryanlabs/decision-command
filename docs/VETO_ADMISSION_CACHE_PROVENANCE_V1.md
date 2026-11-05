# VETO Admission Forecast — Aggregate Cache Provenance v1

**Safety status: proposed code only, not deployed to production.** This
additive draft PR instruments the existing empirical admission
forecaster. It does NOT alter entry thresholds, risk policy, trading
permissions, direction calculation, forecast economics or portfolio state.

## Exactly what is fingerprinted

On each successful refresh of the capped
`veto.admission_edge_training_facts` query (existing 20,000-row upper
bound), the worker now requests source materialization/label-boundary
metadata and hashes a canonical JSON representation of the aggregated
rows that were actually loaded into its cached coarse or cohort
bucket map.

Every subsequent `forecaster.lookup()` or `lookup_cohort()` carries
in its returned `to_dict()` **extra informational attributes**:

- `cache_aggregate_sha256` — digest of the resolved aggregate bucket
  data, row count, query UTC timestamp, source-resolution high-watermark
  and materialization high-watermark.
- `cache_refreshed_at_utc` — PostgreSQL's original refresh
  `statement_timestamp()`, not local browser time.
- `cache_source_fact_count` — bounded upstream source rows considered
  by the refresh query across buckets; NOT independent observations.
- `cache_latest_source_resolved_at_utc` and
  `cache_latest_source_materialized_at_utc` — time bounds of the
  facts seen by that source refresh.
- `forecast_lookup_at_utc` — explicit timezone-aware UTC marker
  attached when a cached forecast was looked up, not when the source
  facts were originally created.
- `cache_attestation_level` —
  `AGGREGATE_ONLY_RAW_FACTS_UNATTESTED` when a refreshed aggregate
  digest exists; otherwise `NOT_ATTESTED`.

The coherence check fails closed if the source resolution occurs after
materialization or materialization after the database refresh instant.
A cache lookup before any successful refresh remains visibly
`NOT_ATTESTED`. An empty matching bucket can carry the identity
of the inspected source cache, without inventing a forecast.

Coarse and cohort models each carry **their own** cache identity so
one does not accidentally claim an old cohort cache shares a newer
coarse-cache source snapshot. Existing cached results stay in place
after a failed/transient refresh instead of losing evidence.

## What the SHA does NOT prove

This digest fingerprints **aggregate bucket statistics, NOT the
source fact ID set or raw training examples**. Different source
populations may produce identical aggregates. It does not
independently verify original external market feeds, ensure
training inputs were truly available on each source-event's
historical timestamp, measure model predictive skill or eliminate
survivorship / retroactive replay bias.

To obtain stronger per-forecast provenance, a future reviewed
version must freeze a full but PRIVATELY HELD ordered source-fact
ID/hash manifest (or independently verifiable Merkle root) AS the
training query executes and bind it to the forecast's original
creation time. That must be checked before future source outcome
labels mature, without leaking customer/trading data.

## Validation

- `services/veto_intelligence/tests/test_admission_cache_provenance.py`
  checks deterministic hash despite aggregate row reorder, changes in
  buckets/source timestamps, missing or future-dated source metadata,
  correct source digest on eligible/unavailable forecasts and separate
  coarse/cohort identities. It also checks the original trading edge
  calculation remains bit-for-bit unchanged with or without metadata.
- The previously malformed test at
  `services/veto_intelligence/tests/test_admission_edge_forecast.py`
  had literal `\\n` strings in the middle of Python code and checked
  `id` ordering while the actual bounded query orders `replay_id`.
  This PR repairs that preexisting test issue.
- **Python CI has NOT been independently verified** on GitHub Actions
  in this repository: two P002 Actions attempts ended
  `startup_failure` before a single job existed. Do not confuse
  Vercel READY (frontend only) with passing Python runtime checks.

All new structured metadata should remain server/private unless a
higher-level guest route explicitly aggregates it. No live trade
permissions or sensitive source IDs are included in digest payloads.
