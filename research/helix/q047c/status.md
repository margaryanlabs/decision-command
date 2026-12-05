# Q047C — atomic capital reservation and stop contract / HOLD

Parent ad8ce777427c6155153f80fe7e850798b689451d. Supabase project metadata confirmed exact existing veto-charts-release-qa is INACTIVE on 2026-12-05 (first account permission denied; linked LABS2 returned metadata). No SQL query, project restoration, schema modification, resource creation, scheduler, deployment or production access. Local environment has Node v22.16.0 but no psql/postgres; no native Node suite executed. No assertion about effective QA schema, grants or data.

Implemented transaction-oracle.mjs in research only. Reserve intent uses V15 reference formula and original per-run hard limits, owner revision and expected run sequence, count, notional and risk limits. A synthetic $10k account with a 400 USD position and 20.80 USD modeled reservation within 25 USD budget rejects a stale second request, then rejects it after refresh because aggregate risk exceeds budget. A different owner may have an independent synthetic budget. This tests a serial reference model, NOT database lock behavior, RLS or authentic account identity. Run sequence fields are supplied by caller; actual CAS must compare locked database rows. Floating point micro-USD rounding is illustrative, not exact decimal settlement proof.

Stop intent binds scope, owner/run/decision, sequence, owner revision, old stop, fresh quote and prior evidence hash syntax. Long may only raise stop and short only lower stop; old-stop crossing takes protective-exit priority. Full original modeled risk and notional remain reserved, including a stop past entry. No quantity change or authority. No stop amendment actually applied; current V15 immutable position trigger remains intact. No release or CLOSE settlement implementation in this oracle. Evidence hash is shape-only, no source attestation.

53 assertions passed against exact GitHub readback in JS isolate (reserve, dual CAS, owner separation, risk/gross/count caps, LONG/SHORT tightening, old-stop priority, stale quotes, malformed/future evidence, immutable reserve). Earlier 438 checks not rerun. Native reproduction command: node --test research/helix/q047c/transaction-oracle.test.mjs. Q047 remains PARTIAL/HOLD.

## Required actual acceptance after QA becomes available
- Inspect effective functions/triggers, RLS, grants and migration lineage before applying any review SQL.
- Test two independent connections to the authorized QA: same owner concurrent entry requests, stale run/owner revisions, atomic rollback on budget violation, different owners, duplicate retry and forged receipt, RLS with two synthetic accounts, protective close even when new entry disabled.
- Specify and review actual STOP_AMEND transaction with locked run and budget, immutable exact replay digest and journal/head atomic update. Verify rollback, loss of worker response and recovery, plus unchanged original reservation until actual CLOSE. Do not weaken V15 to make a test pass.
- Validate actual funding timeline and atomic reconciliation, verified source receipts, native CI and independent prospective evaluation before any release. Q045 candidate not locked, no forward collection initiated.

No economic superiority, paper/live execution authorization or production readiness asserted.
