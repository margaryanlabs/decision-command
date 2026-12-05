# Q047E — release readiness / HOLD

Parent 7ae4b8e0c181dee2466f4c4088ac48803b0e13cb. Extends the research readiness layer without replacing Q013F, Q045A, platform release controls or worker. Ten required evidence categories are bound structurally to exact candidate commit, digest, scope and QA environment; missing/conflicting/failed/stale references block, and all syntactically acceptable references remain STRUCTURAL_ONLY. No receipt signature or external identity/source authentication. Even a complete fixture cannot authorize execution. Q045A window cannot be backdated.

Offline controlDiagnostic denies all new exposure/amendments: active kill switch, missing/stale controls, unsupported action/runtime, missing market source and absent position context are explicit reasons. Protective exit remains an independent review request even when kill switch is active or control is missing, if scoped position and fresh market data have acceptable shape; otherwise operator review without a quote or fill. No live control, order, actual protective exit or runtime gate implementation; server-side ownership, authorization and atomicity remain unverified.

53 assertions passed in JS isolate against GitHub readback of the gate and test. Native reproduction: node --test research/helix/q047e/release-gate.test.mjs. Prior 545 assertions not rerun. Parent Actions runs 47534699799 and 47534696320 both startup_failure; root cause not confirmed. No CI pass. QA last observed INACTIVE in Q047C, no fresh DB query or activation here.

Actual: NO_LOCKED_CANDIDATE, 0/10 structural gates accepted, 0 verified prospective days/events. No candidate lock, no scheduler/capture, no verified funding timeline, no transactional SQL acceptance or RLS proof. Existing V15 immutable stop and funding ledger gate unchanged. No changes to production, runtime, database, or resources.

## Acceptance sequence (Q048A next, not release)
1. Investigate startup_failure using GitHub run/job metadata, repository Actions configuration and runner availability. Do not assume billing or workflow syntax cause; don't create paid runner or change unrelated workflows. Run pinned native research suites and original test:helix in an authorized existing/local environment, record exact exit codes and test counts.
2. Build candidate manifest with exact source, policy, environment, executable simulator and source-admission hashes; no lock unless integration contract is actually complete. If Q045A's pre-pilot lock deadline passes, invalidate the old prospective schedule and preregister a new future window, not retrospective approval.
3. Authorized existing QA only: check actual schema, reconcile V6/V14/V15 and current migrations, execute rollback/concurrency/RLS/restart and protective-exit tests. No bypass of ledger gate.
4. Authenticate custody and funding schedule, implement and independently verify actual server control/kill switch and journal settlement, then forward observation and independent review under the preregistered protocol.
5. Separate owner approval for any future Paper execution; live trading remains disabled.

Q047E offline matrix implemented; Q047 PARTIAL, Q045 incomplete, release HOLD. No claim of independent alpha or profitability.
