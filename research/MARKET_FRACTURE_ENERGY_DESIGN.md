# VETO Market Fracture Energy — research specification (SHADOW only)

## What the first implementation means

The original concept asks for the least shock that raises the probability of a
regime transition above a fixed threshold:

```text
min Δq' Λ Δq
subject to P(R[t+h] != R[t] | B[t], do(Δq)) >= α
```

This formula is a **research target**, not an identified system today.
VETO currently has neither a causally identified `do(Δq)` response model nor
out-of-sample calibrated transition probabilities. Reporting a number such as
"BTC breaks after $23M selling" on the basis of today's heuristics would be
misleading. Do not imply this pressure can or should be applied in the market.

The incremental SHADOW implementation is an explicitly weaker **local
scenario surrogate**. Its inputs are a versioned dimensionless regime-separation
margin `m_t`, a boundary `b_t`, per-channel *estimated* local adverse flow
sensitivity `s_i` (margin units per USD), quadratic impact coefficients
`λ_i` (USD impact cost per USD² flow), fresh observed L2-derived capacities
`cap_i` (USD), one common BUY/SELL shock side, timestamps and horizon.

```text
gap = max(0, m_t - b_t)
min_{0<=q_i<=cap_i} Σ_i λ_i q_i²
subject to Σ_i s_i q_i >= gap
```

For diagonal strictly positive impact costs and nonnegative sensitivities, the
global convex optimum has `q_i=min(cap_i, μ*s_i/λ_i)`. A monotone bisection
solves for `μ`. Results give an optimal *hypothetical* local pressure allocation
and its quadratic cost conditional on the supplied model. They are **not**
observed market-break thresholds, manipulable trade recommendations, calibrated
probabilities or forecasts of actual sell volume.

If observed capacity cannot cover the required linear margin shift, the output
is `UNREACHABLE_WITH_OBSERVED_CAPACITY` with **no fabricated pressure number**.
If the evidence is stale it is `UNAVAILABLE_STALE_EVIDENCE`. Other statuses are
`ALREADY_AT_BOUNDARY` and `ESTIMATED_LOCAL_SURROGATE`. All outputs retain
`SHADOW` authority.

## Design safeguards

- Everything stays in `services/veto_intelligence/veto_intelligence/market_fracture.py`.
- No admission, allocation, execution, transport, or confidence import.
- `available_at` cannot be in the future; evidence age has a hard cap.
- Only fresh observed capacity belongs in `cap_i`; volume/OI proxies **cannot**
  supply the cap. Loss of a venue means unavailability or excluded coverage.
- The shock is single-sided. This version omits cross-venue covariance,
  endogenous liquidation reflexivity and nonlinear state response.
- Unit labels matter: estimated notional `USD`, cost `USD`, separation margin
  `dimensionless`; no probability or percentage is produced.
- Call it **Market Fracture Energy** in research only. Elsewhere in VETO
  **MFE** already denotes *Maximum Favorable Excursion*: keep names separate.

## Multi-horizon prerequisite

`market_state_snapshot.py` defines versioned, content-hashed, point-in-time
SHADOW payloads for `30s/5m/1h/4h/1d/1w`. Missing domains stay visible and
future-available values are rejected. There are **no DB writes yet**. The next
separately reviewed work must add a durable, append-only, idempotent snapshot
record next to each decision ID, preserve source-version lineage, and replay
the exact state at the time the decision was created.

## Validation gates before showing this to any trader

1. Produce synchronized, historical L2 books, trades, actual slippage,
   liquidation events, and timestamps for each claimed asset/venue.
2. Fit `s_i`, `λ_i` and regime boundary from *past* folds only; quantify
   parameter uncertainty. Do not interpret observational responses as causal.
3. Use purged/embargoed event-time walk-forward, asset and venue holdouts,
   outages, multiple-hypothesis correction, and block-bootstrap intervals.
4. Compare with realized volatility, spot depth, OI shock, and a naive
   lower-dimensional state margin; require stable out-of-sample gains for
   transition ranking *and* execution-cost error, not merely a backtest PnL.
5. Estimate calibration curves and horizon-specific Brier/log scores if and only
   if a downstream model predicts a precisely defined event probability.
6. Run live SHADOW ingestion, persistence, and outcome resolution; report
   incomplete evidence and abstention rate separately.
7. Require research review, production impact analysis, and an independent
   approval before changing any UI decision, bot gate, or sizing logic.

A true non-diagonal, nonlinear fracture engine requires a separately trained
and validated state-response map, cross-market impact operator, observed
collateral flows and competing-risk survival model. It must not be inferred from
the present research surrogate.

## Research persistence and independent-evidence ledger (2026-10-08 extension)

The additive migration
`supabase/migrations/20261008173000_shadow_market_state_snapshot_archive.sql`
creates `veto.shadow_market_state_snapshots`, a private table tied to
`veto.decision_records`. It has one immutable-by-contract snapshot per decision
and schema version. The SQL trigger verifies the source decision, the original
feature snapshot reference and a pre-decision `as_of` timestamp.
`shadow_state_repository.persist_shadow_market_snapshot` is the opt-in Python
writer with deterministic replay and collision rejection. **Neither the migration
nor an automated writer hookup has been applied to the running database; this
is proposed code in PR #423 until the migration is deployed.** Never backfill
historical decision snapshots by reading current state at a later time.

`evidence_error_correlation.estimate_error_independence` estimates a complete
overlap historical forecast-error correlation matrix for one outcome horizon
and one stable set of model versions. It explicitly filters by outcome
availability, uses shrinkage to an identity matrix, and returns
`INSUFFICIENT_OVERLAP` or `DEGENERATE_ERRORS` instead of inventing an
independent evidence count. No model agreement is converted into a probability
or used to change confidence. The market-cognition covariance validator now
requires the complete matrix to be PSD, not just a few chosen probes.

Before pilot activation: apply/review the migration, restore GitHub Actions,
run the complete Python and frontend suites, verify runtime DB role permissions,
supply real per-decision horizon states (not default-filled proxies), validate
feature/source availability, and enable **only an opt-in isolated shadow
capture**. Outcome evaluation and admission promotion are separate future work.
