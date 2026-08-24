# VETO Execution Activation Contract

This document separates code-complete execution logic from infrastructure activation.

## Current safe boundary

The clean execution branch is intentionally non-live. It may calculate trade plans, apply the Capital Governor, manage positions, simulate PAPER/SHADOW fills, evaluate proof, route across venues, classify incidents, run recovery drills, validate environment/provider state, build a readiness manifest and determine execution admission/promotion. It must not place unrestricted live exchange orders from this branch.

## Code that can be completed before paid infrastructure

- deterministic trade planning and hard VETO gates;
- Capital Governor NORMAL / REDUCED / HALTED modes;
- position management and thesis invalidation rules;
- idempotent paper execution;
- SHADOW depth-aware execution simulation;
- paper/shadow performance accounting;
- champion/challenger governance and edge-decay detection;
- Proof Firewall promotion caps;
- global execution kill switch;
- portfolio circuit breaker;
- cost-aware cross-venue routing with health, calibration, latency, liquidity and concentration gates;
- unified execution admission across proof, capital, portfolio and venue-route state;
- cross-venue saga/recovery for partial fills and compensating actions;
- deterministic execution-incident classification;
- hash-chained execution audit-trail contracts;
- recovery-drill framework and readiness scoring;
- machine-readable capability/readiness manifest;
- runtime preflight gate;
- runtime provider-activation overlay distinct from static adapter catalog;
- environment/secret activation contract;
- machine promotion authority that forbids stage skipping;
- execution lifecycle and reconciliation contracts;
- assisted approval contracts;
- canary eligibility and rollback logic;
- exchange adapter contracts and protocol tests;
- CI/unit/chaos tests that do not require live secrets.

## Execution admission order

Every future capital-bearing execution must pass the gates in this order:

1. Decision / hard VETO policy.
2. Proof Firewall.
3. Capital Governor.
4. Portfolio Circuit Breaker.
5. Cross-venue route and execution-cost ceiling.
6. Unified Execution Admission.
7. Permission / approval gate.
8. Venue adapter.
9. Protective-order verification.
10. Reconciliation, saga recovery, incident classification and continuous kill-switch supervision.
11. Append immutable-style audit event for every material transition.

A later layer cannot override a rejection from an earlier layer. `proof_valid=false` always blocks capital-bearing execution; SHADOW remains simulation-only. Residual notional that cannot be routed safely must be held rather than forced into an unhealthy or excessively expensive venue.

## Readiness truth model

The system must distinguish code existence from production activation. Required capability states are machine-readable. A live-capital promotion is blocked until every required capability is `PRODUCTION_READY` with no explicit blocker.

Provider runtime state is separate from the static provider catalog:

`CODE_ONLY -> CONFIGURED -> CONNECTED -> FRESH -> DECISION_ACTIVE`

A provider may be marked `DECISION_ACTIVE` only when connection, freshness and data/storage-right checks pass and the decision engine is explicitly configured to consume it. Static catalog labels never prove runtime health.

## Runtime preflight

Before any capital-bearing runtime starts, preflight must verify:
- production readiness manifest has no blockers;
- mandatory recovery drills are ready;
- global kill switch is clear;
- audit-chain continuity is valid when prior events exist;
- environment contract passes with no missing server config or browser-exposed secrets;
- required provider activation state is healthy for the requested promotion stage.

PAPER/SHADOW may run under an explicitly non-production preflight policy while infrastructure capabilities remain blocked. This exception never authorizes real capital.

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

Required for durable execution ledger, approvals, reconciliation incidents, outcome history, proof state, saga state, audit events and restart-safe state.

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

## Promotion sequence

PAPER -> SHADOW -> ASSISTED -> LIVE_CANARY -> AUTONOMOUS

No stage may be skipped. The machine Promotion Authority must approve exactly one forward transition at a time.

The Proof Firewall is a mandatory promotion authority input:
- revoked strategy proof or DECAYED edge => PAPER only;
- non-Champion strategy => SHADOW maximum and no capital execution;
- Champion under WATCH => ASSISTED maximum;
- Champion without canary evidence => ASSISTED maximum;
- stable Champion plus canary evidence may become LIVE_CANARY eligible.

Additional promotion requirements:
- ASSISTED and above require explicit operator approval;
- LIVE_CANARY and above require at least one healthy `DECISION_ACTIVE` provider and no provider activation blockers;
- LIVE_CANARY requires exact environment-mode alignment;
- AUTONOMOUS is disabled by policy by default even if technical checks pass; it requires a separate explicit policy enablement after sustained canary evidence.

Promotion requires both statistical and operational evidence. A profitable backtest alone is insufficient. A healthy runtime alone is insufficient.

Minimum evidence categories:
- decision sample size;
- net expectancy after fees/slippage/funding;
- drawdown and tail-loss behavior;
- false-VETO / false-approval analysis;
- calibration by regime and asset;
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
- provider runtime activation/freshness proof;
- environment/secret-boundary proof;
- credential-vault and no-withdrawal verification.

## Live-capital hard rule

Live exchange execution remains disabled until infrastructure activation, secret management, migration verification, paper/shadow evidence, Proof Firewall eligibility, readiness manifest, runtime preflight, provider activation, environment validation, portfolio/venue admission, reconciliation drills, audit-chain verification, promotion-authority approval and explicit operator approval are all complete.
