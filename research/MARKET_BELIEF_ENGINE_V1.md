# VETO Market Belief Engine v1 — research only

**Status:** SHADOW / UNCALIBRATED / NOT CONNECTED TO LIVE TRADING

**Repository:** `margaryanlabs/decision-command` / PR #423.
This v1 research baseline expands the mathematical work described in
`docs/VETO_MARKET_COGNITION_AUDIT_2026-10-06.md`. It is not a new trading
algorithm and does not replace any existing production decision logic.

## What was built

| Component | Source | Meaning | Authority |
| --- | --- | --- | --- |
| Historical emission + transition fitting | `market_belief.py` | Fits fixed-horizon labelled-state Gaussian emission and Markov transition parameters only from a predeclared earlier training window | SHADOW |
| As-of regime belief | `market_belief.py` | Availability-aware domain-capped normalized regime model weights and entropy index | SHADOW |
| First-exit survival | `market_belief.py` | Markov first-exit trajectory mass and competing first exit destinations by horizon | SHADOW |
| Cross-Horizon Fracture | `market_belief_graph.py` | Jensen–Shannon disagreement of **comparable relative regime weights** | SHADOW |
| Horizon snapshot bridge | `market_belief_graph.py` | Converts an actually observed fresh research belief to a versioned state snapshot with missing-domain visibility | SHADOW |
| Shadow validation | `belief_validation.py` | Resolved future regime-label Brier/log loss, availability-adjusted coverage, descriptive reliability buckets, unconditional Markov comparison | SHADOW |
| Append-once persistence | `shadow_state_repository.py` / migration | Private, idempotent and point-in-time checked storage for future explicitly approved shadow collection | SHADOW / NOT DEPLOYED |

**The current deployed VETO still uses the existing heuristic regime system.**
The research engine is neither wired to its scorer nor to its admission/routing/
execution or live transport. The migration is code only; it has not been
applied to the running database. No production-probability or model calibration
claims are made.

## State and uncertainty mathematics

For each separately fitted horizon `h`:

```text
predicted_weight_h,t(z) = Σ_r previous_weight_h,t−1(r) T_h(r,z)
L_h,t(z) = Σ_domain mean_feature_in_domain {
    quality(feature) * [-1/2 * (ln var_h,z,feature +
                                 (x_feature - mean_h,z,feature)^2 / var_h,z,feature)]
}
model_weight_h,t(z) = softmax_z(log predicted_weight_h,t(z) + L_h,t(z))
H_index = −Σ_z model_weight(z) ln model_weight(z) / ln(number_regimes)
```

- `T` is a stationary first-order Markov transition **estimated on earlier,
  versioned heuristic primary-regime labels**.
- The emission model assumes conditional independent Gaussian features. To
  reduce (not eliminate) evidence redundancy, contributions are averaged
  within each semantic domain before combining domains.
- Mean, variance, shrinkage, priors and transitions are fitted inside an
  earlier training window only. State labels must be available by its cutoff,
  and every training feature must have explicit source lineage and an
  `available_at` no later than the state's observation time.
- Features unavailable, stale by **either** observation or publication timestamp,
  missing lineage or failing quality floors do not contribute.
- **No fresh observed evidence means no model weight, not a guessed regime.**
- `strength_index` and `model_entropy_index` are indices of this
  uncalibrated baseline. Even though model weights sum to one, they may **not**
  be advertised as verified regime probabilities.

A first-exit survival baseline computes
`S_h(k) = Σ_r model_weight_h(r) [T_h(r,r)]^k`,
with competing destination mass
`D_h,j(k)=Σ_(r≠j) model_weight_h(r)(1−T_h(r,r)^k)T_h(r,j)/(1−T_h(r,r))`.
It measures **first exit from the initial regime**, not merely whether the
terminal label differs. These are unvalidated model-implied weights.

## Cross-Horizon Fracture

For 2–6 horizons sharing the same as-of cutoff and the same **regime-label
taxonomy**, compare normalized weights with multi-distribution JS divergence:

```text
CHF = [H(mean_h model_weight_h) − mean_h H(model_weight_h)] / log(K)
```

`K` is the number of comparable regime labels. A high index says the
**separate horizon models disagree**; it is *not* proof of an imminent selloff,
nor a calibrated probability of regime transition. Comparison fails unavailable
when any requested horizon has no fresh evidence or label sets differ. It does
not force a 5m market view to agree with a 1d view.

The snapshot bridge labels entropy as `UNVALIDATED_*`, preserves source
observed/available times and missing domains, and refuses absent evidence.

## Experimental design and falsification

1. Create label vintages: `PRIMARY_REGIME` must record its **original**
   model version, point-in-time observation and label availability. Historical
   primary labels are not objective ground-truth economic regimes.
2. Train only on past windows and validate in subsequent purged/embargoed
   windows. Never randomize event rows, refit at the test observation, reuse
   revised data without its vintage, or tune on the test horizon.
3. Require a reliable minimum number of samples and transitions for **every**
   regime. All sequence transitions must be one actual horizon step apart
   within an explicit episode; long gaps never become instantaneous regime
   jumps.
4. Evaluate one-step forecasts against actual future *label outcomes* with
   the correct `outcome_available_at`; include non-scored/unavailable
   forecasts when measuring coverage. The `belief_validation.py` metrics
   are descriptive and do not themselves establish calibration.
5. Baselines: unconditional Markov prior, persistence-only, existing VETO
   heuristic scores, and a one-feature classifier. Record Brier/log, reliability
   curves, class balance, horizon/asset/venue holdouts and conditional coverage.
6. Pre-register parameters and trials. Use block-bootstrap confidence
   intervals, multiple-test correction and regime-stratified breakdowns;
   compare transition/cascade prediction against RV, spread and depth.
7. Reject the experiment if there is no stable incremental out-of-sample
   improvement, if missingness or label revisions dominate, or if the
   model cannot remain calibrated after a regime shift.
8. Even a positive label-prediction result is **not** evidence of trade PnL,
   causation, a validated regime-change probability, or authorization
   for the bot.

## Missing for a deployable live SHADOW workflow

- Historical vintaged labels and canonical feature-value/available-at/lineage
  join by decision time. The present primary regime classifier describes
  overlapping sigmoids; an exclusive primary label is only a provisional
  research target.
- An isolated research worker that loads **only genuine as-of evidence**,
  scores all requested horizon models, and writes signed/hashed snapshots
  per immutable decision ID. The earlier archive writer alone does not
  schedule or run collection jobs.
- Applied/reviewed SQL migration with runtime-role and RLS checks; no existing
  decision should be backfilled using current feature values.
- Clean test execution and an externally reviewed validation notebook/report;
  GitHub Actions must actually run (not simply show a deployment green check).
- Research registry, model artifact versions, schema/source coverage monitors,
  selective-risk and rollback governance before *any* production promotion.

## Explicitly not implemented

- A graph-conditioned nonlinear world model or identifiable causal market
  transmission.
- Cross-venue synchronized data fitting, latent collateral/liquidation states,
  or fractal crisis probabilities.
- Out-of-sample calibration of any model weight, cross-horizon divergence or
  first-exit weight.
- Any change to production score, public confidence, allocation, order
  transport, risk limits or execution.

**Scientific rule:** an advanced mathematical name does not give a metric
predictive ability. Each new candidate must outperform simpler, correctly
time-aligned baselines before it can inform a decision.


## Purged rolling-origin label validation (added after v1 baseline)

`services/veto_intelligence/veto_intelligence/belief_walkforward.py`
provides an offline, SHADOW-only runner for a genuinely versioned,
point-in-time dataset. It makes the following separation explicit:

- The **current label at t** is a past-known descriptive regime; it is
  *not* scored as its own predicted future.
- The **next outcome at t+h** is a distinct, later same-episode label, with
  its own `outcome_available_at` checked against the frozen evaluation cutoff.
- Every fold fits fresh Gaussian emissions, means, variances, empirical regime
  priors and Markov transition rows using **only training labels available
  before the purged training cutoff**.
- The regime label taxonomy and feature domain mapping are **provided before
  running folds**; selecting them using held-out future labels would leak.
- The original event timestamps of every contributing feature now remain in
  `LabelledState.feature_observed_at`, separately from first-publication
  time. Missing feature event times cannot be substituted with label times.
- Each fold reports model and naive Markov next-label Brier/log scores,
  forecast coverage and missingness. The aggregate Brier improvement is a
  weighted **descriptive research statistic**, not a calibration certificate,
  independent-trades estimator, alpha, return series or trading signal.
- Purging, rolling-origin fitting and validation are code, not evidence of
  market skill. Real verified venue data, regime label vintages, executed
  Python CI tests, walk-forward periods and holdout reports remain unavailable.

Next experimental milestone: run this against the optional atomic journal
after enough genuine cross-regime history exists, then compare the same time
splits against regime persistence and existing VETO classifier scores.
Do not report small backtest gains as deployable alpha without block-bootstrap,
cost/latency/venue stress tests and independent periods.
