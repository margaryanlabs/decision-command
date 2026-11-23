# VETO Market Belief — point-in-time evidence readiness (2026-10-08)

**Scope:** existing `margaryanlabs/decision-command`, audit PR #423.
**This is a repository-level schema/code inspection, NOT a live query of production ClickHouse or Supabase.**

## Confirmed in existing source

| Historical data | Existing columns relevant to replay | Critical gap |
| --- | --- | --- |
| `services/veto_intelligence/clickhouse/schema.sql:versioned_feature_values` | `observed_at`, `calculation_version`, `lineage_refs`, `quality` | No per-feature `available_at` / ingestion vintage. An event-time row cannot by itself prove what was available to a decision then. |
| `regime_history` | `observed_at`, `primary_regime`, `model_version`, `source_feature_snapshot` | No first-publication `available_at`. A retroactively generated regime label may leak future data. |
| `raw_observations` / `normalized_observations` | `provider_ts`, `ingestion_ts`, `fingerprint`, `raw_reference` | Valuable source-level audit trail, but feature-to-native-row mapping and calculation-time lineage cannot be inferred without original join/processing records. |
| `feature_snapshots` | `event_ts`, `horizon`, `features_json` | Not a leak-free model training record without time-of-availability and per-feature source lineage. |
| `market_storage.py:write_versioned_features` | Appends rows with `lineage_refs` and `observed_at` | Does not currently persist original feature publication times. Some legacy features have empty `lineage_refs`. |
| `regime.py:classify_regimes` | Deterministic, overlapping sigmoid state scores + highest-score primary label | Neither an empirically calibrated hidden-state posterior nor a stable economic ground-truth regime taxonomy. |

These facts are about code and schema only. They **do not establish**
that any particular live venue is enabled, any amount of history is present,
or that a trained model performs above baseline.

## Changes in PR #423

1. **Dataset validation:** `belief_data_contract.py` joins explicitly
   timestamped research feature/regime vintages as they were known *before
   each historical state*. Rejects missing source lineage, later revisions,
   low-quality/superseded features, timestamp conflicts, mixed regime
   model versions and cross-episode interpolation.
2. **Optional append-only schema:** `clickhouse/research_belief_schema.sql`
   introduces `research_feature_vintages` and `research_regime_vintages`
   with independent `observed_at` and `available_at` fields, original source
   references and version identifiers. It is deliberately **not installed
   or auto-populated**.
3. **Exact-scope reader:** `belief_vintage_reader.py` reads only these new
   vintage tables with a frozen, parameterized `instrument_id`, `horizon`
   and training cutoff. It explicitly refuses silent fallback to the old
   unprovenanced tables. Excess row counts fail closed instead of truncating.
4. **Evaluation repair:** `belief_validation.py` requires unique event and
   instrument/episode/forecast-time identities. The old synthetic test
   inadvertently repeated the same prediction across 35 apparent cases;
   replacing that synthetic setup does **not** constitute market validation.
5. **Inherited safeguards:** existing uncalibrated regime belief, cross-horizon
   disagreement, capacity-constrained fracture surrogate, private snapshot
   archive and error-dependence research remain SHADOW-only.

## Why we should not claim BTC/ETH/SOL model readiness yet

The existence of code for Bybit/Binance/OKX/Deribit or raw ClickHouse
storage does not imply synchronized, legally available, sufficiently long
point-in-time historical records. Before market-belief fitting there must be
a versioned source-to-feature mapping proving both observation time and
first-availability time for every input used. Historical features lacking
that proof must remain **ineligible**, not be backfilled with fake timestamps.

## Next activation gates (none marked complete)

1. Review/deploy the optional ClickHouse vintage schema only after a data
   retention and privacy/rights review.
2. Implement a **future-only, opt-in** publisher from the canonical ingestion
   and feature computation path with original provider/ingestion timestamps
   and full feature lineage. Never infer availability from `observed_at`.
3. Start by observing one named asset and one horizon; check 24h of snapshots
   for complete lineage, duplicates, stale/future events, source synchronization,
   NULL provenance and actual observed-count coverage.
4. Fit a fixed rolling-origin model only after a useful sample of resolved
   regimes and all historical training vintages exist. Evaluate against
   persistence, naive Markov and current VETO baselines out of sample.
5. Restore GitHub Actions (currently `startup_failure`, reported as account
   billing/spending restriction). Require complete Python test/build and
   review before merging PR #423. No green Vercel deploy check substitutes
   for the missing Python test result.
6. Run a separate operator-only, non-authoritative research release review;
   **do not** alter public confidence, position size or live trade transport.

## Explicit status

- `main`: unchanged by this research work.
- New training schema: **proposed SQL only**.
- New read/assembly/validation modules: **code in PR, not executed live**.
- Historical point-in-time model dataset: **not established**.
- Out-of-sample market skill: **unmeasured**.
- Real-money bot authority: **none**.


## Future-only publisher (subsequent implementation)

`services/veto_intelligence/veto_intelligence/belief_vintage_publisher.py`
now implements an **opt-in** research-only publication function consuming
actual `FeatureSnapshot` / `RegimeSnapshot` objects. The publisher:

- Requires `enabled=True`, an explicit observer `started_at`, bounded
  capture lag, source feature lineage and matching source-regime timestamps.
- Skips unavailable/unprovenanced/qualitative feature values. If all features
  are missing, it does not produce a misleading regime training label.
- Publishes to only two dedicated research tables, first features then label.
  There is no implicit runtime import, service launch or production deployment.
- Defines the **research sample observation timestamp as first joint evidence
  availability at publication**. The original source event time remains in
  each feature vintage's `observed_at` and the regime source reference;
  the research label is a delayed as-of evaluation of that original regime.
  This distinction is necessary for the strict `available_at <= label
  observed_at` training join. The delay is bounded and cannot be interpreted
  as the original source event time.
- Does **not** backfill legacy market history. No guarantee that existing
  `FeatureSnapshot` objects have nonempty, trustworthy `lineage_refs`.
- Uses two ClickHouse inserts with no cross-table transaction. Failed label
  insertion is surfaced, not swallowed; replay requires careful duplicate
  quarantining and should use a controlled idempotent observer cursor.

**NOT YET COMPLETED:** registering/running a separate observer, applying SQL,
checking actual feed data, running tests in CI, and training on observed BTC
events. Code existence alone does not mean data is being collected.


## Atomic capture journal and read-only readiness workflow

The earlier two-table `belief_vintage_publisher.publish` prototype has a
cross-table partial-insert risk and is **not** the recommended path for new
research collection.

An additive single-row atomic alternative is now implemented:

- `belief_capture_journal.py` freezes one independent-source,
  future-only market-label capture with canonical SHA-256 content checksum,
  immutable event/availability timestamps, source lineage and model version.
  Identical duplicate writes are deduplicated on read; conflicting repeated
  capture identifiers are **quarantined by raising an error**, never counted
  as extra observations. SHA-256 is an integrity checksum, **not**
  proof of venue authenticity or a cryptographic signer.
- `clickhouse/research_capture_journal.sql` defines the optional
  `research_belief_capture_journal` table, a single MergeTree row
  containing a labelled state and all features. The SQL is **not applied**.
- `belief_vintage_publisher.prepare_atomic_capture` and
  `publish_frozen_atomic_capture` freeze a source snapshot and submit
  exactly one research-only ClickHouse INSERT. A caller must durably
  preserve the same frozen `ResearchCapture` for retries; regenerating
  a capture with a new publication time triggers conflict quarantine.
- `belief_vintage_reader.fetch_atomic_capture_window` reads only the
  new journal, verifies checksums and exact scopes, then projects the
  already timestamped feature/label vintages into the strict PIT join.
  It never falls back to legacy histories.
- `belief_readiness_cli.py` provides an explicit **read-only**
  readiness and opt-in offline fit command that requires separate research
  ClickHouse environment variables (not silently inherited live database
  credentials). Even a fitted model is marked `TRAINED_SHADOW_UNVALIDATED`.

Example once a separately authorized research journal actually exists:

```bash
python -m veto_intelligence.belief_readiness_cli \
  --instrument BTCUSDT --horizon 5m \
  --since 2026-10-10T12:00:00Z --cutoff 2026-10-15T12:00:00Z \
  --label-model-version regime-prob-v1 \
  --feature oi_delta_pct:derivatives \
  --feature order_flow_imbalance:flow
```

The command does **not** import or activate the production trading runtime,
never places orders and never grants trading authority. Adding
`--attempt-fit --horizon-seconds 300` requests exploratory offline fitting
only after strict completeness/diversity gates pass; it never certifies
out-of-sample performance or calibration.

**Local isolated test:** 13 capture journal test cases were executed in
a Python sandbox and passed. This is **not** equivalent to running the full
repository test suite. GitHub Actions remains blocked by startup failure.
The other added unit and integration tests are committed but unverified in CI.

**Activation remains blocked:** No ClickHouse journal table or separate
observer has been deployed; no live BTC/ETH/SOL research collection,
training history or backtest result is established.


## Research-only walk-forward command (not yet run on historical VETO data)

The optional `--walk-forward` path uses original per-feature event timestamps
and exactly labelled future regime outcomes, not the current label as its own
outcome. It purges a training horizon, fits one separate model per earlier
training window and scores non-overlapping later windows against a frozen naive
Markov prior. Regime taxonomy is **pre-registered via `--regime-label`**, not
discovered from the held-out future.

```bash
python -m veto_intelligence.belief_readiness_cli \
  --instrument BTCUSDT --horizon 5m \
  --since 2026-10-10T12:00:00Z --cutoff 2026-10-15T12:00:00Z \
  --label-model-version regime-prob-v1 \
  --feature oi_delta_pct:derivatives \
  --feature order_flow_imbalance:flow \
  --walk-forward --regime-label TREND --regime-label RANGE_CHOP \
  --horizon-seconds 300 \
  --wf-minimum-training-rows 100 --wf-test-rows 40 \
  --wf-purge-seconds 600
```

Regime names here are examples; the supplied taxonomy must exactly match the
research labels in the frozen history. Otherwise the experiment fails closed.
The command remains READ-ONLY and `SHADOW`. No Brier/log result from this
command proves causation, financial returns, statistical calibration or
production strategy readiness.

No legitimate full-market replay can run until actual future-only, source
lineaged BTC captures accumulate and the schema/observer are separately
reviewed. Full repository Python tests are still blocked by CI startup failure.
