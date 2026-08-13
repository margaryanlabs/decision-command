# VETO Institutional Audit — V78

Date: 2026-08-13  
Scope: product positioning, decision logic, data integrity, portfolio controls, UX contract, operational readiness, and institutional fit.

## Executive verdict

VETO already has a credible institutional **risk-decision architecture**, but it is not yet an institution-ready trading system and it must not be sold as one.

The strongest product is not another crypto dashboard and not an execution platform. The defensible wedge is:

> **VETO is a pre-trade decision firewall that decides whether capital should be admitted under the exact market, portfolio, behavioral, and execution conditions of a proposed trade.**

The current intelligence service is materially stronger than the published experience suggested. It contains bounded inputs, independent evidence coverage, uncertainty shrinkage, explicit execution-cost hurdles, hard governors, calibration and validation infrastructure, champion/challenger controls, walk-forward evidence, model promotion gates, and revocation incidents. The main failure was the connection between that engine and the user decision flow.

V78 closes the first critical product gap by making Trade Admission a first-class read model and combining it with fresh Market Safety, observed portfolio context, risk policy, and venue preflight into four explicit states:

- `ALLOW` — all required evidence and local controls pass; paper execution only.
- `WAIT` — evidence is missing, stale, directionally insufficient, or timing is poor.
- `MODIFY` — the idea survives but size, leverage, structure, or concentration must change.
- `VETO` — a hard market, event, portfolio, infrastructure, or policy governor rejects the trade.

## What is real and working

### Decision mathematics

- No single unbounded feature can dominate the result; noisy z-like inputs use bounded transforms.
- Evidence families have explicit coverage weights and missing families reduce confidence instead of becoming fake zeroes.
- Confidence is reduced by calibration error, evidence coverage, and degraded market data.
- The admission hurdle includes spread, expected slippage, and a policy risk premium.
- Data quality, venue health, time integrity, event risk, portfolio risk, drawdown, concentration, and correlated exposure can independently veto a trade.
- Market-level public intelligence cannot issue final capital permission without observed portfolio context.

### Model governance

- Shadow models and champion/challenger evaluation are separated from production admission.
- Walk-forward evaluation, outcome replay, calibration, promotion review, and model revocation are represented as explicit contracts.
- Live execution remains disabled. This is correct until edge and operational controls are independently proven.

### Portfolio and execution preflight

- Read-only account normalization and consolidated cross-venue risk are implemented.
- Proposed trades are projected into portfolio exposure before paper execution.
- Venue quality, routing degradation, concentration, margin utilization, gross leverage, and duplicate directional exposure are visible to the gate.
- Decision Memory stores evidence available before the outcome, reducing hindsight contamination.

### V78 integrity fixes

- The frontend now consumes the actual Trade Admission contract instead of substituting a separate visual score.
- A market feed is only labeled `LIVE` after both full REST context and streaming prices are observed.
- REST failure no longer silently returns demo context under a live-provider label.
- Observed raw metrics and derived scores have explicit provenance.
- The firewall shows the strongest counterargument, conditions for reversal, and deterministic alternatives for entering now, reducing risk, or waiting.
- Policy tests assert fail-closed behavior and hard-governor precedence.

## What is not proven or not institution-ready

### No proven commercial edge yet

Passing unit tests proves implementation consistency, not profitable predictive edge. VETO still needs locked forward evidence across regimes with sufficient sample size, post-cost expectancy, confidence intervals, drawdown, calibration error, false-veto rate, and data-snooping controls. Until that evidence clears governance, any edge number is research evidence rather than a promise of return.

### Data coverage is not yet a licensed institutional fabric

The system can represent macro, positioning, flows, events, derivatives, venue context, and microstructure. That does not prove every production feed is licensed, complete, fresh, redundant, or under an SLA. Missing families must continue to lower coverage. Narrative impact, prediction-market probabilities, causal factors, and on-chain flows should not ship as authoritative modules before provider contracts and historical validation exist.

### Account connectivity is not yet enterprise tenancy

Current read-only connectors are useful for a controlled pilot, but institutions will require per-tenant secret isolation, KMS-backed credential storage, RBAC, SSO/SAML, immutable audit exports, maker/checker approvals, IP and session policy, incident response, data residency decisions, and a documented threat model.

### No OMS/FIX production control plane

Paper execution is appropriate for V78. Production firms will require FIX/OMS integrations, idempotent order intent, reconciliation, kill switches, limit hierarchies, partial-fill handling, clock synchronization, deterministic audit IDs, venue outage playbooks, and independently tested disaster recovery.

### Causal exposure is not yet justified

Correlation, consolidated exposure, and concentration are real today. A “causal exposure graph” is not real merely because factor labels can be generated. It requires a documented factor model, stable loadings, residual diagnostics, scenario definitions, and validation across regimes. Until then, VETO should call the feature exposure decomposition, not causal inference.

## Feature decision

| Feature | Decision | Reason |
|---|---|---|
| Pre-Trade Decision Firewall | Build now | Clear wedge between market intelligence and execution. |
| Trade Admission evidence in terminal | Built in V78 | Closes the largest engine-to-UX gap. |
| “This trade becomes acceptable if…” | Built in V78 | Actionable without pretending certainty. |
| Deterministic size/leverage alternatives | Built in V78 | Uses observed equity and stop risk; auditable. |
| “Why am I wrong?” | Built in V78 | Exposes the dominant adverse evidence instead of confirmation bias. |
| Thesis contract and kill conditions | Next | High behavioral value; needs structured condition authoring and monitoring. |
| Institutional Decision Memory | Next | Strong moat once outcomes and pre-trade evidence are immutable and sufficiently sampled. |
| Hidden factor exposure | Next, with model documentation | Valuable, but must start as validated factor decomposition. |
| Firm-wide convergence alerts | After tenancy/RBAC | Requires organization, desk, strategy, and permission boundaries first. |
| Crowded trade detector | After licensed positioning feeds | Funding and OI alone are insufficient to claim consensus percentiles. |
| Narrative impact engine | After event providers and calibration | Headlines are not probability updates without a validated event model. |
| Prediction-market sensor | Later | Useful as one probability source, never as ground truth. |
| “10,000 paths” counterfactual EV | Do not ship yet | False precision without a calibrated conditional return distribution. |
| Autonomous live execution | Reject for current stage | Evidence, controls, tenancy, and operational resilience are not ready. |

## Required path to an institutional pilot

1. Keep execution paper-only and run the firewall with a small set of design partners.
2. Apply V78 read-model migration and operate the intelligence worker with measurable freshness and uptime SLOs.
3. Capture immutable pre-trade inputs, state, reasons, reversal conditions, and later outcomes.
4. Lock model versions and forward-test across trend, range, high-volatility, event, and liquidity-contraction regimes.
5. Publish a model card: inputs, transformations, coverage policy, cost assumptions, failure modes, calibration, and prohibited uses.
6. Add tenant isolation, SSO/RBAC, KMS-backed connector secrets, audit export, and maker/checker workflow.
7. Build thesis contracts and personal/desk Decision Memory from real samples, not demo histories.
8. Add a documented factor model and firm-wide convergence only after organization boundaries exist.
9. Integrate one OMS/FIX pilot behind an independent kill switch and reconciliation service.
10. Seek production capital only after locked post-cost evidence and operational controls pass separate governance reviews.

## Commercial assessment

VETO can reach a product that professional traders pay for, but the buyer is initially more likely to be a sophisticated individual trader, small prop team, family office, or crypto-native fund running a controlled pilot than a global bank or top-tier multi-manager.

The near-term paid promise should be narrow and honest:

> **Before you commit risk, VETO checks whether the trade, timing, size, portfolio, and route satisfy your evidence and policy contract — and tells you exactly what must change when they do not.**

The long-term moat is not the dashboard. It is the calibrated history of pre-trade decisions, evidence states, interventions, and realized outcomes by strategy, regime, trader, and organization — with strict privacy and governance boundaries.

