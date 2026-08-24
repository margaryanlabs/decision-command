# VETO Production Runbook

This runbook is the operator path from code-complete offline readiness to controlled capital deployment. It does not authorize live trading by itself.

## 1. Source of truth

- `main` is the stable product branch.
- Execution hardening is integrated through the clean execution PR only.
- Historical Autopilot branches are research archives and must not be merged wholesale.
- No deployment claim is valid unless the matching readiness capability is `PRODUCTION_READY`.

## 2. Non-live bootstrap

1. Set `VETO_RUNTIME_ENV` and explicit `VETO_EXECUTION_MODE=PAPER`.
2. Verify environment contract passes with zero browser-exposed server secrets.
3. Run unit, safety, chaos, routing, proof, factor-attribution, regime-governance, recovery and audit-chain tests.
4. Run mandatory recovery drills; required result is 100% pass.
5. Build the readiness manifest; PAPER may run with infrastructure blockers, live may not.
6. Confirm the global kill switch is clear.
7. Start PAPER runtime only.

## 3. Supabase activation

Persist execution truth, approvals, incidents, proof state, factor quarantine, regime/model versions and audit-chain state only after RLS/service-role checks and rollback rehearsal.

## 4. ClickHouse activation

Use ClickHouse for high-volume market/research history, Proof-of-Edge datasets, factor attribution and regime-specific evidence. Validate freshness, gap detection, duplicate suppression and raw -> normalized -> feature lineage before promoting any feed to decision-active.

## 5. Persistent worker activation

Start exactly one leased primary worker. Readiness must depend on leases, data freshness, provider health and storage connectivity, not process liveness alone. Reboot deliberately and verify restart recovery, stale-feed fail-closed and duplicate-lease prevention.

## 6. Provider activation

A provider moves through runtime states only with evidence:

`CODE_ONLY -> CONFIGURED -> CONNECTED -> FRESH -> DECISION_ACTIVE`

Never infer runtime activation from static provider catalog state.

## 7. Decision proof and factor governance

Before any strategy can advance toward capital execution:
1. Build Proof-of-Edge from outcomes and counterfactuals.
2. Verify sample size, net expectancy after costs, ECE calibration and false-VETO rate.
3. Attribute outcomes by regime and strategy.
4. Attribute decision quality by registered factors such as liquidity, derivatives, macro, regime, event risk, execution cost and portfolio context.
5. Compare recent factor performance with baseline.
6. Move degrading factors to WATCH or QUARANTINE.
7. Apply Decision Quality Gate.
8. Only then evaluate Champion/Challenger and Proof Firewall authority.

A positive aggregate PnL cannot override a quarantined factor.

## 8. Regime-specific model governance

Maintain separate evidence and production weights for TREND, RANGE, CRISIS, EVENT and LIQUIDITY_STRESS.

Rules:
- proof from one regime cannot authorize another regime;
- one production weight version cannot be shared across multiple regimes;
- an unknown/unbound regime fails closed;
- unproven target regime after transition becomes SHADOW_ONLY;
- BLOCKED target regime halts new risk;
- ASSISTED target regime receives a 0.50 risk multiplier;
- even a canary-capable target regime is reduced while transition evidence is revalidated.

Default promotion ceilings:
- TREND: LIVE_CANARY maximum;
- RANGE: LIVE_CANARY maximum;
- EVENT: ASSISTED maximum;
- CRISIS: ASSISTED maximum;
- LIQUIDITY_STRESS: SHADOW_ONLY maximum.

These are ceilings, not automatic permissions.

## 9. Adaptive weight promotion

Adaptive factor weights are challenger-only until all conditions pass:
- bounded proposal within hard min/max and maximum step;
- same-regime SHADOW evaluation;
- sufficient sample;
- VALID/STRONG challenger proof;
- no quarantined factors;
- no unacceptable calibration regression;
- measurable net-edge improvement;
- explicit operator approval;
- immutable version with integrity hash and parent link.

Direct self-learning into production is prohibited. Every production weight change must be rollback-capable.

## 10. SHADOW promotion

1. Keep all capital-bearing adapters disabled.
2. Simulate depth-aware fills using visible liquidity and explicit costs.
3. Record net outcomes after fees, slippage and funding.
4. Track MFE/MAE, expectancy, drawdown, calibration and false-VETO by regime/asset.
5. Run champion/challenger, edge-decay, factor attribution and factor drift continuously.
6. Build separate Proof-of-Edge reports for every active regime.
7. Do not reuse proof from one regime for another.

## 11. ASSISTED promotion

ASSISTED requires valid proof for the active regime, Decision Quality Gate approval, regime policy allowing ASSISTED, no active kill switch, healthy Capital Governor, Portfolio Circuit inside limits, safe venue route, durable execution/audit storage, operator approval and verified protective-order plan.

## 12. LIVE_CANARY promotion

LIVE_CANARY is permitted only when every required capability is `PRODUCTION_READY`, the active regime policy permits LIVE_CANARY, same-regime proof is STRONG, provider feeds are DECISION_ACTIVE and fresh, sandbox recovery drills pass, protection/reconciliation/restart drills pass, credentials are trade-only/no-withdrawal and the operator explicitly approves the canary.

Start with minimum practical notional and one venue. Do not enable cross-venue live execution on the first canary.

## 13. Canary rollback

Automatically leave live capital on reconciliation mismatch, position drift, missing protection, stale private stream, critical venue state, proof/factor decay, regime-policy downgrade, regime transition into an unproven state, portfolio/daily-loss breach, unknown execution state or audit-chain integrity failure.

## 14. Cross-venue activation

Only after stable single-venue canary: enable a second venue in SHADOW first, verify provenance and cost calibration, test partial-fill saga/outage/hedge/orphan/overfill/restart scenarios, then permit cross-venue canary routing.

## 15. Incident closure

An incident is not closed because a process restarted. Closure requires reconciled orders/positions, restored freshness, verified protective orders, revalidated proof/factor/regime state, valid audit chain, successful targeted recovery reproduction and explicit recovery verification before clearing the kill switch.

## 16. AUTONOMOUS promotion

AUTONOMOUS is not an initial launch target and remains disabled by policy by default. It requires sustained live-canary evidence, operational reliability, explicit governance approval and no unresolved material incidents. All proof, factor, regime, risk and audit controls remain mandatory.
