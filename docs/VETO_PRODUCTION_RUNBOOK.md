# VETO Production Runbook

This runbook is the operator path from code-complete offline readiness to controlled capital deployment. It does not authorize live trading by itself.

## 1. Source of truth

- `main` is the stable product branch.
- Execution hardening is integrated through the clean execution PR only.
- Historical Autopilot branches are research archives and must not be merged wholesale.
- No deployment claim is valid unless the matching readiness capability is `PRODUCTION_READY`.
- Static provider catalog state never proves runtime provider activation.

## 2. Non-live bootstrap

1. Set `VETO_RUNTIME_ENV` and explicit `VETO_EXECUTION_MODE=PAPER`.
2. Verify environment contract passes with zero browser-exposed server secrets.
3. Run unit, safety, chaos, routing, recovery and audit-chain tests.
4. Run mandatory recovery drills; required result is 100% pass.
5. Build the readiness manifest; PAPER may run with infrastructure blockers, live may not.
6. Confirm the global kill switch is clear.
7. Run runtime preflight in non-production mode.
8. Start PAPER runtime only.

## 3. Capability truth model

Every live-required capability must move to `PRODUCTION_READY` before live promotion. Typical offline states are:

- `IMPLEMENTED`: code exists;
- `TESTED`: deterministic local tests exist;
- `INFRA_BLOCKED`: service or managed secret infrastructure is not active;
- `SANDBOX_REQUIRED`: code is present but exchange/runtime verification is outstanding;
- `PRODUCTION_READY`: activation evidence is complete and no blocker remains.

The machine readiness manifest is the source of truth for this status. Marketing/UI must not claim live readiness from repository code alone.

## 4. Supabase activation

1. Select the exact production Supabase project.
2. Take a recoverable backup.
3. Review all pending migrations in timestamp order.
4. Apply migrations through an operator-controlled path.
5. Verify RLS and service-role isolation.
6. Verify browser/user roles cannot write execution truth, approvals, incidents, proof state or audit events.
7. Verify restart hydration and idempotency.
8. Persist audit events append-only and verify chain continuity after restart.
9. Promote storage capability statuses only after these checks pass.

## 5. ClickHouse activation

1. Create production ClickHouse service.
2. Apply analytical schema.
3. Configure TLS and scoped credentials.
4. Verify provider storage/retention rights before enabling raw retention.
5. Verify raw -> normalized -> feature lineage.
6. Backfill only approved historical ranges.
7. Validate freshness, gap detection and duplicate suppression.
8. Promote market-history capability only after queries and lineage checks pass.

## 6. Persistent worker activation

1. Deploy exactly one leased primary worker first.
2. Use server-only managed secrets.
3. Readiness must depend on leases, data freshness, provider health and storage connectivity, not process liveness alone.
4. Reboot the worker deliberately and verify restart recovery.
5. Kill the network path and verify stale-feed fail-closed behavior.
6. Verify no duplicate worker can acquire the same execution lease.
7. Run PAPER continuously before SHADOW.

## 7. Provider activation

A provider moves through runtime states only with evidence:

`CODE_ONLY -> CONFIGURED -> CONNECTED -> FRESH -> DECISION_ACTIVE`

For `DECISION_ACTIVE`, all must hold:
- adapter exists;
- config/secrets are present server-side;
- connection is healthy;
- freshness SLA passes;
- storage/data rights are cleared;
- required historical coverage is available;
- decision engine is explicitly configured to use the feed.

Never infer runtime activation from static provider catalog state. An unknown provider ID fails closed.

## 8. Runtime preflight

Before capital-bearing execution, preflight must be green:
- production readiness manifest has no blockers;
- mandatory recovery drills are green;
- kill switch is clear;
- audit-chain continuity is valid;
- environment contract is valid;
- requested execution mode matches the environment tier;
- required provider activation report is healthy.

If any of these fails, do not start or promote the live runtime.

## 9. SHADOW promotion

1. Set execution mode to SHADOW.
2. Keep all capital-bearing adapters disabled.
3. Simulate depth-aware fills using visible liquidity and explicit cost assumptions.
4. Record net outcomes after fees, slippage and funding.
5. Track MFE/MAE, expectancy, drawdown, win rate and calibration by regime/asset.
6. Run champion/challenger and edge-decay governance continuously.
7. Any revoked proof or DECAYED edge forces PAPER.

## 10. ASSISTED promotion

ASSISTED requires:
- valid proof firewall state;
- no active kill switch;
- healthy Capital Governor;
- Portfolio Circuit inside limits;
- safe venue route;
- unified execution admission not BLOCK/HOLD;
- environment contract valid for ASSISTED;
- operator approval with expiry and maximum notional;
- verified protective order plan;
- durable execution/audit storage.

Every assisted action must be attributable to an approval ID and audit-chain event.

## 11. LIVE_CANARY promotion

LIVE_CANARY is permitted only when every required capability is `PRODUCTION_READY` and all of the following are true:
- promotion is exactly one stage from ASSISTED;
- stable Champion strategy;
- no edge-decay warning that caps execution below canary;
- canary statistical gate passes;
- PAPER/SHADOW evidence is sufficient;
- provider feeds are `DECISION_ACTIVE`, fresh and rights-cleared;
- environment contract is exact `LIVE_CANARY`;
- runtime preflight is green;
- sandbox venue recovery drills reproduce expected safety actions;
- protective-order verification passes;
- reconciliation and restart drills pass;
- managed credentials are trade-only, no-withdrawal and appropriately restricted;
- operator explicitly approves the canary.

Start with minimum practical notional and one venue. Do not enable cross-venue live execution on the first canary.

## 12. Promotion authority

All stage changes must pass the machine Promotion Authority.

Rules:
- stage skipping is forbidden;
- ASSISTED and above require explicit operator approval;
- LIVE_CANARY and above require at least one healthy decision-active provider and zero provider activation blockers;
- environment-mode mismatch blocks promotion;
- failed runtime preflight blocks promotion;
- AUTONOMOUS is disabled by policy by default and requires a separate explicit policy enablement after sustained canary evidence.

## 13. Canary rollback

Automatically leave live capital when any hard condition occurs:
- reconciliation mismatch;
- position drift;
- missing protective stop;
- stale private execution stream;
- venue critical state;
- proof revoked/decayed;
- portfolio circuit breach;
- daily-loss/canary drawdown breach;
- unknown execution state;
- audit-chain integrity failure.

The system must either halt new risk, flatten exposure or roll back to PAPER according to incident severity. The global kill switch remains active until recovery is explicitly verified.

## 14. Cross-venue activation

Only after single-venue canary is stable:
1. Enable a second venue in SHADOW first.
2. Verify independent provenance and cost calibration.
3. Test partial-fill saga scenarios.
4. Test venue outage after first-leg fill.
5. Test compensation/hedge behavior.
6. Test orphan orders and overfill.
7. Test cross-venue reconciliation after restart.
8. Only then allow cross-venue canary routing.

Residual notional must be held rather than forced into an unsafe venue.

## 15. Incident closure

An incident is not closed because the process restarted. Closure requires:
- root condition no longer present;
- positions/orders reconciled;
- protective orders verified;
- provider freshness restored;
- audit-chain continuity verified;
- recovery drill or targeted reproduction passes;
- operator marks recovery verified;
- only then may the kill switch be cleared.

## 16. AUTONOMOUS promotion

AUTONOMOUS is intentionally not an initial launch target. It requires sustained live-canary evidence, operational reliability, explicit governance approval and a deliberate policy enablement. The Proof Firewall, Capital Governor, Portfolio Circuit, Execution Admission, runtime preflight, Promotion Authority, kill switch and audit trail remain mandatory in autonomous mode.
