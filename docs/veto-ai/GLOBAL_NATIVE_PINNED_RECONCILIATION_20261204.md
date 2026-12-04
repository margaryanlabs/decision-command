# Global / Native / Pinned Level reconciliation — 2026-12-04

Global baseline 052f4d2bb02697065211cbaa4d97d5aa7646984c; Native #1058 8e289caa8ac0cbc039b4bd5f02a80308ca42a045; pinned #1039 827a6eecdb7bef29aa547873861516b99bd10006. Comparison base 1ea382c57a163847e753d213e43e9aa6c2538ca1.

## Portfolio — integrated selectively
Commit d32ec047b71929b00d03afd96cdc31e8f25a7f2d imports the Native runtime guards for non-array input, null rows and non-string instrument identity. Global's stricter capital conservation (min of half cent and scaled floating-point noise), finite return checks, public ticker allowlist and overflow-safe fee multiplication remain intact. The Native fee patch was already equivalent; its larger one-basis-point capital tolerance was deliberately not adopted. Regression commit 38eddbf6a22e7681be8baad2fdecaa621bef9c82: 84 assertions across nine mathematical groups using exact retrieved source with TS annotations erased in V8, not native Node; existing filesystem contract excluded. No full build.

## Pinned chart level — source rehearsal only
Incoming changes across context panel and analyst tools: 10 hunks, 5 uniquely context-matched, 5 requiring reconciliation (3-line context). Analyst tools: 4/5 matched; missing context is imports of scenario watch and Candle beside existing scenario-challenge imports. Context panel: 1/5 matched; four unresolved hunks are pin state and reset, submit signature, baseline invocation and quick-prompt controls.

Required security and correctness conditions before integration:
- Scope pinned state to copilotOwnerKey, symbol, interval, replay and source; synchronously reject stale scope even before effects run. Upstream #1039 resets pin on market/timeframe/replay but does not include the Global owner key.
- Tag pin-derived local answers with owner scope, including the existing local-answer branch of submit. Global currently filters fusionOwner and archiveOwner, not every ordinary local turn.
- Preserve existing Fusion branch and evidence reveal, challenge and archive/replay guards. Explicit pin questions must remain local and not accidentally dispatch to archive or external inference.
- Verify pin origin revision, exact instrument/source and both consecutive closed candles. Run existing scenario watch chronology regressions against integrated version. Do not claim current/live proof from stale snapshots or authorize trades.
- Add #1039 regression fixtures to integrated test gate after resolving imports and parent wiring; test owner switch, market change, timeframe change, replay transition and stale origin.
No pinned implementation merged in this audit. No production deployment, new infrastructure or department branch changes. Release HOLD.
