# VETO Execution Activation Contract

This document separates code-complete execution logic from infrastructure activation.

## Current safe boundary

The clean execution branch is intentionally non-live. It may calculate trade plans, apply the Capital Governor, manage positions, simulate PAPER fills, run depth-aware SHADOW execution, evaluate champion/challenger strategy evidence, detect edge decay, enforce the Proof Firewall and trip the global kill switch. It must not place unrestricted live exchange orders from this branch.

## Code that can be completed before paid infrastructure

- deterministic trade planning and hard VETO gates;
- Capital Governor NORMAL / REDUCED / HALTED modes;
- position management and thesis invalidation rules;
- idempotent paper execution;
- depth-aware shadow fills and first-touch outcome resolution;
- paper/shadow performance accounting;
- champion/challenger governance;
- edge-decay detection;
- Proof Firewall execution-stage caps;
- global kill switch with recovery verification before reset;
- execution lifecycle and reconciliation contracts;
- assisted approval contracts;
- canary eligibility and rollback logic;
- exchange adapter contracts and protocol tests;
- CI/unit/chaos tests that do not require live secrets.

## Infrastructure-gated activation

Do not mark these items production-live until the corresponding service exists and post-deploy checks pass.

### Supabase / Postgres

Required for durable execution ledger, approvals, reconciliation incidents, outcome history, strategy-proof state and restart-safe state.

Activation steps:
1. Select the exact production project.
2. Take a recoverable backup.
3. Review and apply migrations in timestamp order.
4. Verify RLS and service-role boundaries.
5. Verify browser roles cannot write execution truth.
6. Run migration smoke queries and rollback rehearsal.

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

## Promotion sequence

PAPER -> SHADOW -> ASSISTED -> LIVE_CANARY -> AUTONOMOUS

No stage may be skipped.

The Proof Firewall is authoritative for promotion. A strategy that is REJECTED, has materially DECAYED edge, is not CHAMPION, or lacks canary evidence is automatically capped below LIVE_CANARY.

Promotion requires both statistical and operational evidence. A profitable backtest alone is insufficient. A healthy runtime alone is insufficient.

Minimum evidence categories:
- decision sample size;
- net expectancy after fees/slippage/funding;
- drawdown and tail-loss behavior;
- false-VETO / false-approval analysis;
- calibration by regime and asset;
- champion/challenger independent evaluation;
- recent-vs-baseline edge retention;
- stale-feed and venue-failure drills;
- restart/reconciliation proof;
- protective-order coverage;
- kill-switch activation and verified recovery proof;
- credential-vault and no-withdrawal verification.

## Live-capital hard rule

Live exchange execution remains disabled until infrastructure activation, secret management, migration verification, paper/shadow evidence, Proof Firewall eligibility, reconciliation drills and explicit operator approval are all complete.
