# VETO Execution Activation Contract

This document separates code-complete execution logic from infrastructure activation.

## Current safe boundary

The clean execution branch is intentionally non-live. It may calculate trade plans, apply the Capital Governor, manage positions, simulate PAPER/SHADOW fills, evaluate proof, decompose decision quality by factor, govern regime uncertainty, evaluate position thesis state, evaluate portfolio-thesis concentration/shocks, propagate bounded cross-asset systemic shocks, route across venues, classify incidents, run recovery drills and determine execution admission. It must not place unrestricted live exchange orders from this branch.

## Code that can be completed before paid infrastructure

- deterministic trade planning and hard VETO gates;
- Capital Governor NORMAL / REDUCED / HALTED modes;
- position management and deterministic thesis lifecycle;
- immutable thesis versioning, amendment revalidation and re-entry governance;
- portfolio-thesis clustering by shared macro/liquidity/risk drivers;
- portfolio thesis concentration REDUCE/BLOCK rules;
- cross-position thesis shock propagation and pre-trade portfolio thesis admission;
- directed cross-asset dependency graph with bounded first/second-order shock propagation;
- systemic cross-asset ALLOW / REDUCE / BLOCK admission based on propagated adverse impact;
- idempotent paper execution;
- SHADOW depth-aware execution simulation;
- paper/shadow performance accounting;
- champion/challenger governance and edge-decay detection;
- Proof Firewall promotion caps;
- Proof-of-Edge reports with calibration, false-VETO and counterfactual accounting;
- factor-level decision attribution and factor drift/quarantine governance;
- Decision Quality Gate reducing/blocking authority when proof/factors degrade;
- regime-specific proof authority and isolated weight versions;
- multi-detector regime consensus, confidence thresholds and transition hysteresis;
- UNKNOWN / TRANSITION execution restrictions and regime transition risk cuts;
- global execution kill switch;
- portfolio circuit breaker;
- cost-aware cross-venue routing with health, calibration, latency, liquidity and concentration gates;
- unified execution admission across proof, capital, portfolio and venue-route state;
- cross-venue saga/recovery for partial fills and compensating actions;
- deterministic execution-incident classification;
- hash-chained execution audit-trail contracts;
- recovery-drill framework and readiness scoring;
- execution lifecycle and reconciliation contracts;
- assisted approval contracts;
- canary eligibility and rollback logic;
- exchange adapter contracts and protocol tests;
- CI/unit/chaos tests that do not require live secrets.

## Decision evidence order

Before capital execution, decision evidence must be evaluated in this order:

1. Outcome and counterfactual history.
2. Proof-of-Edge verdict.
3. Evidence authority (shadow/challenger/champion eligibility).
4. Factor attribution by liquidity / derivatives / macro / regime / event-risk / execution-cost / portfolio-context or other registered factors.
5. Factor drift assessment against baseline.
6. Decision Quality Gate.
7. Regime consensus / confidence / hysteresis state.
8. Regime-specific proof authority.
9. Proof Firewall.

A historically positive aggregate PnL cannot override a quarantined factor. If a previously edge-creating factor becomes edge-destroying, decision confidence/risk authority must be reduced or blocked until the factor is revalidated.

## Decision thesis lifecycle

Every capital-bearing position must have a structured thesis with machine-readable conditions and weighted importance. The thesis state is deterministic:

- THESIS_INTACT => HOLD eligibility;
- THESIS_WEAKENING => REDUCE by default;
- THESIS_INVALIDATED => EXIT.

A hard-invalidation condition may force EXIT even when the aggregate failure score is below the normal invalidation threshold. Missing critical thesis evidence fails closed rather than being treated as neutral.

Thesis conditions are not mutable after entry. Any amendment must:

1. create a new thesis version;
2. preserve thesis and decision identity;
3. link to the parent version;
4. carry a content integrity hash;
5. record an amendment reason;
6. require explicit revalidation before it can regain authority.

A no-op amendment is rejected. A changed thesis cannot silently overwrite the original decision evidence.

Re-entry after THESIS_INVALIDATED requires a new decision cycle and a new thesis. Reusing the same decision ID is BLOCKED. A new decision without valid same-regime proof is SHADOW_ONLY. Capital eligibility returns only after the new decision/thesis has its own valid same-regime evidence.

## Portfolio thesis governance

Asset diversification does not imply thesis diversification. Positions are clustered by shared thesis tags such as risk_on, liquidity, macro, real_yields or other registered drivers.

Portfolio thesis rules:
- cluster concentration above the configured reduce threshold reduces new risk;
- cluster concentration above the configured block threshold blocks additional exposure;
- duplicate position identity or missing thesis tags fail closed;
- a proposed position is blocked when its required thesis driver is already invalidated;
- a proposed position is reduced when its driver is under active stress;
- multiple assets sharing one driver are treated as correlated thesis exposure even if instruments differ.

Thesis shocks propagate across all linked open positions. A severe shock or invalidated critical driver may force synchronized REDUCE/EXIT actions before individual price stops are reached.

Portfolio-thesis admission is evaluated before the conventional Portfolio Circuit Breaker so hidden common-driver concentration cannot be masked by nominal asset diversification.

## Cross-asset systemic contagion

VETO models directed dependencies between macro drivers, asset classes and instruments. Each dependency edge has a polarity and bounded weight. Shock propagation is bounded by depth and minimum-impact thresholds; cycles cannot recursively re-enter the same propagation path.

Examples of relationships the graph can encode include DXY -> BTC, BTC -> ETH, real yields -> gold and Nasdaq stress -> crypto beta. The graph is a risk dependency model, not a claim that these relationships are permanently causal; production edges must be versioned and validated from evidence.

Systemic contagion rules:
- adverse propagated impact below the reduce threshold does not change authority;
- medium adverse impact reduces risk according to the bounded systemic multiplier;
- large adverse impact blocks new risk in the affected asset;
- second-order contagion is explicitly identified in reason codes;
- positive propagated impact never overrides an earlier risk rejection;
- systemic BLOCK overrides an otherwise clean local portfolio-thesis concentration assessment.

The systemic contagion gate is evaluated before the conventional Portfolio Circuit Breaker and venue execution. It cannot increase risk above the authority granted by proof, regime, thesis or Capital Governor layers.

## Regime-specific model governance

Proof and factor weights are scoped to the active market regime. Governance regimes are TREND, RANGE, CRISIS, EVENT and LIQUIDITY_STRESS.

Evidence from one regime cannot authorize another regime. TREND proof cannot be reused to authorize CRISIS, EVENT or LIQUIDITY_STRESS execution.

Each regime owns an isolated production factor-weight version. A single production weight snapshot cannot be shared across multiple regimes. Unknown or unbound regimes fail closed.

Regime detection itself must be governed. Multiple healthy detector sources are combined through weighted consensus; unhealthy, low-confidence or duplicate sources cannot silently define the active regime. Detector disagreement produces no confirmed regime.

Regime hysteresis rules:
- confidence below threshold => UNKNOWN;
- a normal candidate change requires repeated consecutive confirmations;
- candidate flips reset confirmation progress;
- large observation gaps reset pending transitions;
- transition cooldown prevents TREND/RANGE-style flip-flopping;
- only an explicitly configured extreme-confidence observation may bypass normal confirmation/cooldown.

Execution authority during uncertainty:
- UNKNOWN => SHADOW_ONLY, no capital-bearing execution;
- TRANSITION => reduced risk by default (0.35 multiplier) while awaiting confirmation;
- no confirmed active regime => HALT_NEW_RISK;
- CONFIRMED => regime-specific proof/weight/policy rules may be evaluated.

On a confirmed regime transition:
- an unproven target regime becomes SHADOW_ONLY;
- a BLOCKED target regime halts new risk;
- an ASSISTED target regime receives a 0.50 risk multiplier;
- even a LIVE_CANARY-capable target regime is reduced during revalidation after transition.

Default policy ceilings are conservative:
- TREND: LIVE_CANARY maximum;
- RANGE: LIVE_CANARY maximum;
- EVENT: ASSISTED maximum;
- CRISIS: ASSISTED maximum;
- LIQUIDITY_STRESS: SHADOW_ONLY maximum.

These are ceilings, not entitlements. Statistical proof, runtime readiness, provider freshness, capital/portfolio admission and operator approval remain mandatory below the ceiling.

## Adaptive model-weight governance

Adaptive weights may only move through a controlled challenger path:

1. Build factor attribution and drift evidence.
2. Generate bounded challenger weights with hard min/max and maximum version step.
3. Keep challenger weights out of production.
4. Evaluate the challenger in SHADOW using evidence for the same regime.
5. Require VALID/STRONG proof, non-regressing calibration, measurable net-edge improvement and no quarantined factors.
6. Require explicit operator approval.
7. Create an immutable normalized version with integrity hash and parent link.
8. Promote only into the matching regime weight registry.
9. Preserve deterministic rollback to the verified parent version.

Direct self-learning or self-modifying production weights are prohibited.

## Execution admission order

Every future capital-bearing execution must pass the gates in this order:

1. Decision / hard VETO policy.
2. Decision Quality Gate.
3. Regime consensus / uncertainty gate.
4. Regime-specific authority and policy cap.
5. Proof Firewall.
6. Capital Governor.
7. Portfolio thesis concentration / shock / proposed-driver admission.
8. Cross-asset systemic contagion gate.
9. Portfolio Circuit Breaker.
10. Cross-venue route and execution-cost ceiling.
11. Unified Execution Admission.
12. Permission / approval gate.
13. Venue adapter.
14. Protective-order verification.
15. Continuous thesis lifecycle, portfolio-thesis shock and systemic-dependency supervision for open positions.
16. Reconciliation, saga recovery, incident classification and continuous kill-switch supervision.
17. Append immutable-style audit event for every material transition.

A later layer cannot override a rejection from an earlier layer. `proof_valid=false` always blocks capital-bearing execution; SHADOW remains simulation-only. Residual notional that cannot be routed safely must be held rather than forced into an unhealthy or excessively expensive venue.

## Mandatory pre-live recovery drills

The offline readiness suite must pass 100% before any live-capital promotion. Standard drills currently cover stale private execution stream, missing protective stop, position drift, reconciliation mismatch, venue outage, duplicate fill, degraded data quality and canary drawdown breach.

Any failed mandatory drill blocks live-capital promotion. A drill result is not a substitute for real exchange sandbox verification; the sandbox run must reproduce the same expected safety action before production activation.

## Infrastructure-gated activation

Do not mark these items production-live until the corresponding service exists and post-deploy checks pass.

### Supabase / Postgres

Required for durable execution ledger, approvals, reconciliation incidents, outcome history, proof state, factor-attribution history, factor-quarantine state, regime/model versions, thesis versions/assessments, portfolio-thesis clusters/shocks, systemic graph versions/shock events, saga state, audit events and restart-safe state.

### ClickHouse

Required for durable high-volume market/research history and proof-of-edge datasets, including enough history to validate regime/factor evidence and cross-asset dependency edges.

### Railway or equivalent persistent worker

Required for long-running market ingestion, outcome workers and future paper/shadow execution runners, including continuous regime detector consensus, hysteresis state, proof/factor drift evaluation, thesis evaluation, portfolio-thesis shock propagation, systemic graph shock propagation and transition guards.

## Promotion sequence

PAPER -> SHADOW -> ASSISTED -> LIVE_CANARY -> AUTONOMOUS

No stage may be skipped. AUTONOMOUS remains disabled by policy by default.

The Proof Firewall, Decision Quality Gate and Regime Authority are mandatory promotion authorities:
- insufficient proof => SHADOW only;
- weak proof => capital execution blocked;
- UNKNOWN regime => SHADOW_ONLY;
- TRANSITION regime => reduced risk and no authority inheritance from the old regime;
- detector disagreement => no confirmed regime;
- quarantined factor => reduced authority until revalidated;
- proof from another regime => no authority transfer;
- CRISIS / EVENT => ASSISTED maximum by default;
- LIQUIDITY_STRESS => SHADOW_ONLY maximum by default;
- revoked strategy proof or DECAYED edge => PAPER only;
- non-Champion strategy => SHADOW maximum and no capital execution;
- Champion under WATCH => ASSISTED maximum;
- Champion without canary evidence => ASSISTED maximum;
- stable Champion plus same-regime canary evidence may become LIVE_CANARY eligible only if the regime policy permits it.

Open-position governance is independent of promotion status. A live-capable strategy must still REDUCE or EXIT if its current position thesis weakens/invalidates, if a shared portfolio thesis driver suffers a severe shock or if systemic dependency propagation reaches a hard adverse threshold.

Promotion requires both statistical and operational evidence. A profitable backtest alone is insufficient. A healthy runtime alone is insufficient.

## Live-capital hard rule

Live exchange execution remains disabled until infrastructure activation, secret management, migration verification, paper/shadow evidence, confirmed regime consensus, same-regime proof, Decision Quality Gate, regime policy, Proof Firewall eligibility, portfolio-thesis admission, systemic contagion admission, portfolio/venue admission, reconciliation drills, audit-chain verification and explicit operator approval are all complete.
