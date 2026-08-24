# VETO Execution Activation Contract

This document separates code-complete execution logic from infrastructure activation.

## Current safe boundary

The clean execution branch is intentionally non-live. It may calculate trade plans, apply the Capital Governor, manage positions, simulate PAPER/SHADOW fills, evaluate proof, decompose decision quality by factor, route across venues, classify incidents, run recovery drills and determine execution admission. It must not place unrestricted live exchange orders from this branch.

## Code that can be completed before paid infrastructure

- deterministic trade planning and hard VETO gates;
- Capital Governor NORMAL / REDUCED / HALTED modes;
- position management and thesis invalidation rules;
- idempotent paper execution;
- SHADOW depth-aware execution simulation;
- paper/shadow performance accounting;
- champion/challenger governance and edge-decay detection;
- Proof Firewall promotion caps;
- Proof-of-Edge reports with calibration, false-VETO and counterfactual accounting;
- factor-level decision attribution and factor drift/quarantine governance;
- Decision Quality Gate reducing/blocking authority when proof/factors degrade;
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
7. Proof Firewall.

A historically positive aggregate PnL cannot override a quarantined factor. If a previously edge-creating factor becomes edge-destroying, decision confidence/risk authority must be reduced or blocked until the factor is revalidated.

## Execution admission order

Every future capital-bearing execution must pass the gates in this order:

1. Decision / hard VETO policy.
2. Decision Quality Gate.
3. Proof Firewall.
4. Capital Governor.
5. Portfolio Circuit Breaker.
6. Cross-venue route and execution-cost ceiling.
7. Unified Execution Admission.
8. Permission / approval gate.
9. Venue adapter.
10. Protective-order verification.
11. Reconciliation, saga recovery, incident classification and continuous kill-switch supervision.
12. Append immutable-style audit event for every material transition.

A later layer cannot override a rejection from an earlier layer. `proof_valid=false` always blocks capital-bearing execution; SHADOW remains simulation-only. Residual notional that cannot be routed safely must be held rather than forced into an unhealthy or excessively expensive venue.

## Mandatory pre-live recovery drills

The offline readiness suite must pass 100% before any live-capital promotion. Standard drills currently cover:

- stale private execution stream;
- missing protective stop;
- position drift;
- reconciliation mismatch;
- venue outage;
- duplicate fill;
- degraded data quality;
- canary drawdown breach.

Any failed mandatory drill blocks live-capital promotion. A drill result is not a substitute for real exchange sandbox verification; the sandbox run must reproduce the same expected safety action before production activation.

## Infrastructure-gated activation

Do not mark these items production-live until the corresponding service exists and post-deploy checks pass.

### Supabase / Postgres

Required for durable execution ledger, approvals, reconciliation incidents, outcome history, proof state, factor-attribution history, factor-quarantine state, saga state, audit events and restart-safe state.

Activation steps:
1. Select the exact production project.
2. Take a recoverable backup.
3. Review and apply migrations in timestamp order.
4. Verify RLS and service-role boundaries.
5. Verify browser roles cannot write execution truth.
6. Run migration smoke queries and rollback rehearsal.
7. Persist audit-chain events append-only and verify chain continuity after restart.

### ClickHouse

Required for durable high-volume market/research history and proof-of-edge datasets.

Activation steps:
1. Create production ClickHouse service.
2. Apply repository analytical schema.
3. Configure TLS and scoped credentials.
4. Review TTLs against provider storage rights.
5. Verify raw -> normalized -> feature lineage.
6. Enable auxiliary venues one at a time.
7. Persist sufficient outcome/factor history for regime and factor attribution.

### Railway or equivalent persistent worker

Required for long-running market ingestion, outcome workers and future paper/shadow execution runners.

Activation steps:
1. Deploy one leased primary worker.
2. Configure server-only secrets.
3. Gate deploy health on readiness, not process liveness.
4. Verify restart recovery and lease behavior.
5. Verify stale-feed fail-closed behavior.
6. Run PAPER and SHADOW continuously before any live-capital stage.
7. Execute the mandatory recovery-drill suite against deployed workers and venue sandboxes.
8. Run proof/factor drift evaluation continuously before promotion.

## Promotion sequence

PAPER -> SHADOW -> ASSISTED -> LIVE_CANARY -> AUTONOMOUS

No stage may be skipped.

The Proof Firewall and Decision Quality Gate are mandatory promotion authorities:
- insufficient proof => SHADOW only;
- weak proof => capital execution blocked;
- quarantined factor => reduced authority until revalidated;
- revoked strategy proof or DECAYED edge => PAPER only;
- non-Champion strategy => SHADOW maximum and no capital execution;
- Champion under WATCH => ASSISTED maximum;
- Champion without canary evidence => ASSISTED maximum;
- stable Champion plus canary evidence may become LIVE_CANARY eligible.

Promotion requires both statistical and operational evidence. A profitable backtest alone is insufficient. A healthy runtime alone is insufficient.

Minimum evidence categories:
- decision sample size;
- net expectancy after fees/slippage/funding;
- drawdown and tail-loss behavior;
- false-VETO / false-approval analysis;
- calibration by regime and asset;
- regime/strategy attribution;
- factor-level edge attribution;
- factor drift and quarantine state;
- edge-retention / decay monitoring;
- champion/challenger independent evaluation;
- stale-feed and venue-failure drills;
- restart/reconciliation proof;
- protective-order coverage;
- kill-switch proof;
- cross-venue routing and cost-ceiling proof;
- portfolio-circuit proof;
- incident-classifier determinism;
- audit-chain continuity/tamper detection;
- 100% mandatory recovery-drill pass;
- credential-vault and no-withdrawal verification.

## Live-capital hard rule

Live exchange execution remains disabled until infrastructure activation, secret management, migration verification, paper/shadow evidence, Decision Quality Gate, Proof Firewall eligibility, portfolio/venue admission, reconciliation drills, audit-chain verification and explicit operator approval are all complete.
