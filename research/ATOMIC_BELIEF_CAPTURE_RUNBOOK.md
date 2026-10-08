# VETO Market Belief — future-only research capture runbook

**Status:** SHADOW prototype in PR #423. **Not deployed. Not activated.**

This procedure deliberately refuses to modify live decision admission,
position sizing, order routing, exchange execution, public confidence or risk
control. It must be run only by a separately reviewed research observer.

## Why this design

The existing ClickHouse `versioned_feature_values` and `regime_history`
schema lacks first-availability timestamps. Backfilling those with the event
time would create hindsight lookahead. Instead the new observer captures the
**first time it actually sees** a legitimate canonical snapshot.

`belief_capture_journal.make_research_capture` freezes a complete,
source-lineaged observation and regime label under one hash; an externally
mounted SQLite `CaptureOutbox` records it before HTTP submission;
`flush_research_capture_outbox` sends the same bytes to one ClickHouse table.
The reader checks hashes, deduplicates identical replay IDs and rejects
conflicting historical payloads.

## Current scope and limitations

- Supported capture input is a real `FeatureSnapshot` and matching
  `RegimeSnapshot`, accompanied by source-feature reference and explicit
  `FeatureAxis` mapping. Do not build test objects from fabricated venue data.
- Original `feature_value.lineage_refs` must contain genuine immutable source
  references. Missing lineage is not equivalent to verified provenance.
- An existing classifier's `primary` is a *heuristic regime label*, not a
  calibrated economic state. Regime samples follow the observer publication
  clock and retain original market event time separately.
- Each observer must freeze one original market event **once**; retries
  must replay the identical frozen outbox row. A resnapshot with the same
  logical identity but a later publication clock is a conflict and cannot
  silently overwrite the first observation.
- The previous two-table publisher remains for backwards test coverage but
  is disabled by default; it is not recommended for deployment.
- SQLite outbox must live on a restricted durable research volume,
  **not Railway's ephemeral filesystem**. Outbox stores no DB secrets.
- Source quality, licensing, quote continuity, stable timestamps, space limits,
  and duplicate-source policy still require an operational review.

## Activation checklist (manual; no automated deployment in PR)

1. Restore GitHub Actions execution. Run the complete Python test suite,
   type checks and security lint, then review PR #423. Current GitHub runs
   report `startup_failure`, not a genuine test pass.
2. Review the separately provisioned ClickHouse database, credentials, source
   terms and TTL. Apply the single-table schema
   `services/veto_intelligence/clickhouse/research_capture_journal.sql`
   using a research-only identity. **Do not apply unreviewed SQL in production.**
3. Provision a dedicated persistent volume for SQLite outbox and an
   isolated research identity restricted to INSERT into
   `research_belief_capture_journal`. Do not reuse bot execution secrets.
4. Review point-in-time capture against actual BTC data:
   `captured_at >= source observed_at`, bounded lag, original lineage
   nonempty, exact instrument, exact model version, true source event ID.
5. Start with **BTCUSDT / 5m** only, with a low, bounded collection cadence,
   positive operator toggle and *no trade/execution imports*. Record
   observed, rejected, stale and backlog counts. If quality degrades,
   stop collection—not the live market decision system.
6. Validate retry behavior: intentionally simulate writer downtime,
   confirm pending outbox rows survive a process restart, then replay the
   identical capture and verify one research sample after deduplication.
7. Use only the read-only `belief_readiness_cli.py` with an explicit
   `VETO_RESEARCH_CLICKHOUSE_*` credential set to quantify coverage.
   Research data must never be substituted with legacy current values.
8. Collect enough time-separated and regime-diverse vintaged history,
   pre-register train/holdout split, then run purged walk-forward against
   both unconditional and **known-current-state** Markov baselines.
9. Even a negative Brier improvement is a legitimate research result.
   No SHADOW promotion, public probability or real-money strategy may be
   claimed merely from code availability or synthetic test fixtures.

## Delivery failure modes

| Situation | Required behavior |
| --- | --- |
| Live source event predates observer start | Reject; no synthetic backfill. |
| Missing / unverifiable original source lineage | No sample; surface coverage loss. |
| Feature timestamp later than publication time | Reject. |
| Retry with identical frozen capture | At-least-once write; dedup on read. |
| Retry that regenerates a new publication time for the same event | Hard conflict; quarantine. |
| HTTP/ClickHouse offline | Leave frozen capture in durable PENDING outbox. |
| Outbox volume unavailable/full/corrupt | Stop research capture, alert; never delay trading decisions. |
| Uncalibrated or OOS-insufficient model | Retain SHADOW/UNAVAILABLE; no trading authority. |
| GitHub Actions startup failure | Full CI verification blocked; do not merge/promote. |

## Concrete measurement criteria (not yet achieved)

- 24h with no retroactively assigned data availability time.
- Unique source event IDs and no unresolved capture ID conflicts.
- Counted eligibility/quality coverage by feature and source.
- Simulated crash between HTTP insert and local acknowledgement recovered.
- At least two independent, properly purged rolling-origin holdout folds
  with suitable sample sizes and no future label leakage.
- Regime-weight calibration studied separately from returns/PnL.
- Review signoff before any operator-only SHADOW service launch.

**No running observer, actual live training data, research DB migration,
real-model out-of-sample result or bot execution change is implied by
this document or the PR code.**
