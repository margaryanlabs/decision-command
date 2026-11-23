# VETO Research Lab

This directory is the promotion boundary between a plausible market hypothesis
and production decision authority.

## Status lifecycle

`IDEA -> RESEARCHING -> REJECTED | VALIDATED -> SHADOW -> PRODUCTION`

- **IDEA**: specified but not tested.
- **RESEARCHING**: data and experiment are being built.
- **REJECTED**: falsified, unstable, uneconomic, or unreproducible. Rejected
  results stay visible to prevent rediscovery and selection bias.
- **VALIDATED**: passed the recorded offline protocol. This does not grant
  decision authority.
- **SHADOW**: computed from live point-in-time data and stored, but cannot alter
  decisions, sizing, routing, execution, or public confidence.
- **PRODUCTION**: separately reviewed, versioned, monitored, reversible, and
  explicitly wired into the governed runtime.

## Required hypothesis record

Every experiment must record:

1. an economic hypothesis and falsification condition;
2. a mathematical definition and unit/range;
3. point-in-time datasets, availability timestamps, and provider lineage;
4. target horizon and outcome availability time;
5. a simpler baseline;
6. purged/embargoed walk-forward splits;
7. fees, spread, impact, latency, partial fills, and delistings where relevant;
8. parameter stability across assets, horizons, and regimes;
9. every attempted specification, not only the winner;
10. selection-adjusted statistics and multiple-hypothesis family;
11. calibration/coverage tests for any probability or interval;
12. failure modes, OOD behavior, compute budget, and operational latency;
13. an owner, immutable code/data versions, and promotion decision.

## Non-negotiable controls

- Split by event time, never by randomized rows.
- Fit scalers, covariance, labels, and feature selection inside each training
  fold.
- Join sources by `available_at`, not only by economic event timestamp.
- Quarantine revised macro/on-chain data unless the historical vintage is
  available.
- Compare incremental information against the current VETO decision, a naive
  persistence baseline, and a cost-aware no-trade baseline.
- Report all attempted variants. Apply Benjamini-Hochberg FDR at minimum; use
  block/bootstrap reality checks and Deflated Sharpe Ratio for selected trading
  policies.
- A bounded display transform is never a probability. Production probability
  labels require out-of-sample reliability curves, Brier/log score, conditional
  coverage, and documented recalibration.
- A SHADOW metric has `PRODUCTION_DECISION_AUTHORITY = false` and may not be
  imported by admission, allocation, routing, or execution modules.

## Initial implementation

`services/veto_intelligence/veto_intelligence/market_cognition.py` contains the
first shadow-only primitives. The corresponding hypothesis manifest is
`hypotheses/market-cognition-v1.json`.


## Market Fracture Energy extension (unvalidated)

The independent SHADOW module `services/veto_intelligence/veto_intelligence/market_fracture.py`
computes a **local, diagonal, capacity-constrained scenario surrogate**, not a
calibrated regime-break probability. `market_state_snapshot.py` builds content-hashed,
point-in-time multi-horizon payloads but **does not persist them**. See
[`MARKET_FRACTURE_ENERGY_DESIGN.md`](MARKET_FRACTURE_ENERGY_DESIGN.md) for the
mathematics, units, failure modes, no-fabrication conditions, and promotion gates.

## Multi-horizon Market Belief Engine (v1 research baseline, uncalibrated)

See [Market Belief Engine v1](MARKET_BELIEF_ENGINE_V1.md).
The additive SHADOW modules `market_belief.py`, `market_belief_graph.py`
and `belief_validation.py` fit earlier vintaged heuristic labels,
compute domain-capped relative model weights, first-exit Markov survival and
cross-horizon Jensen–Shannon disagreement, and score **future resolved**
label outcomes against a simpler baseline. All relative model weights and
horizon divergence are uncalibrated research indices and cannot modify
public confidence, trading decisions or live execution.

`shadow_state_repository.py` is an optional private append-once archive
writer; `market_state_snapshot.py` itself only serializes payloads. The SQL
migration is **not applied** and no automated worker integration exists.
CI must execute, provenance must be verified, and real historical outcome
studies must succeed before even an operator-only SHADOW deployment.


## Crash-safe capture and stronger validation (October 2026)

The optional atomic research journal is now paired with a SQLite
`CaptureOutbox` (persistent, explicitly provisioned **research** volume;
never the live trading filesystem). This freezes immutable captures before
network I/O and retries identical bytes after failure. Exact duplicate
capture IDs are deduplicated; changed publication timestamps or conflicting
payloads trigger quarantine. The older multi-table writer is disabled by
default. See [research capture runbook](ATOMIC_BELIEF_CAPTURE_RUNBOOK.md).

The purged `belief_walkforward.py` now compares the research model not just
with unconditional Markov priors but also with a stronger Markov baseline
conditioned on an **actually observed, available-at-t current regime label**.
No stronger-baseline result is reported unless known-current-label coverage
is complete. This prevents claiming skill for a complex model that simply
reproduces information already present in the original regime classifier.

**Status:** code in PR only; no schema deployment, continuous capture,
historical BTC training or verified end-to-end test result. Production
admission/risk/execution unchanged.
