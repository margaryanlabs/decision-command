# VETO Charts V176 — Paper risk-halt incident and staging acceptance
**2026-11-14 · Independent audit · READ-ONLY production investigation**

## Scope and evidence
Consumer Charts LABS2 Supabase (institutional VETO Intelligence is out of scope).
All SQL queries executed for this report were `SELECT` only.
The evidence is one publicly observable modeled Paper run, not a real trade and not an allegation of exchange misconduct.

### Confirmed defect
At **2026-11-14 04:21:01.4 UTC**, the public `MOMENTUM` run entered `RISK_HALTED`
with a **positive open virtual quantity**.
At that time its `veto_chart_paper_fills` record had `action='BUY'`,
whereas the paired `veto_chart_paper_ticks` on the *same persisted slot* had
`decision='HALT'`. This is **one execution/decision mismatch among
385 recorded fills** for that run at investigation time.
`BASELINE_DCA` and `VETO_GUARDED` had zero such mismatches.
The UI's public run JSON was independently verified to carry an identical
timestamp string in the two rows: `2026-11-14T04:21:00+00:00`.

### Root cause in installed SQL
1. `veto_chart_paper_worker_record` inserts the BUY fill, computes the post-fee
   equity and may trigger a portfolio drawdown halt. The original guard then
   **overwrites** `v_decision='BUY'` to `HALT`, so a real modeled BUY fill
   exists without the corresponding BUY decision tick.
2. `veto_chart_paper_worker_list` omits all `RISK_HALTED` runs, including
   the ones still holding an open virtual long. `worker_record` rejects them
   too, so the position no longer receives new modeled valuations or an exit.
3. The resulting last mark is historical and **cannot** be presented as current
   equity or a current risk-management success.

### Accounting cross-check
Across the three public runs, aggregated recorded fees and realized modeled
PnL match agent totals to **six decimal places**. The account equity identity
reconciles to within **0.00001 USD**. No zero/negative prices, negative
fees, duplicate fill slots, or future observation timestamps were found.
This verifies internal bookkeeping, NOT market-data authenticity, strategy
profitability, owner A/B isolation or an independent execution archive.
Historical audit-chain rows cover **less than all** old ticks/fills, and no
missing signatures should be fabricated or retroactively rewritten.

## Fixes in draft PR #808
- Show an explicit historical mark, halted-open warning and last UTC
  observation time in Paper Bot and Account panels, rather than a "live"
  balance or an implied protective close.
- Show an audit-provenance notice when the **same observed slot** has a
  BUY/CLOSE fill but a different decision. Only compare rows that exist
  in both bounded RPC windows; missing old history is not a proven mismatch.
- A reproducible, **read-only** ledger audit SQL records the mismatch,
  correct sums and the limits of historic audit coverage.
- Stage-only SQL proposal
  `docs/charts-release/sql-proposals/V175_RISK_HALTED_FORWARD_EXIT_STAGING_ONLY.sql`:
  * veto entries when modeled entry costs would cross the portfolio drawdown
    boundary **before creating a fill**;
  * **retain BUY or CLOSE** in the decision tick even when the status becomes
    `RISK_HALTED`; use standalone `HALT` only if there was no execution;
  * permit only halted runs with *positive* virtual quantity through the
    worker list; prioritize their protective exits;
  * on the **next real fresh observation** force a modeled SELL with adverse
    slippage and fees, keep status `RISK_HALTED`, never permit a new BUY;
  * reject null/malformed signals and the existing future/stale timestamps.
- The current V140 Decision Chain RPC excludes `HALT` ticks, so the old
  `HALT`+BUY mismatch could not be investigated in that detailed view.
  A separate **unexecuted staging** SQL proposal
  `docs/charts-release/sql-proposals/V176_V140_HALT_FILL_VISIBILITY_STAGING_ONLY.sql`
  includes a `HALT` tick **only when an actual fill exists on the exact
  persisted slot**, preserving the original owner-or-public-observer checks.
  The client parser is extended to accept `HALT` **only** as
  `JOIN_MISSING_OR_MISMATCH` with a non-null execution. It cannot become
  an `OPEN_NO_REALIZED_OUTCOME` or `CLOSED_MODELED_OUTCOME`. This proposal
  does NOT change the database until separately approved and tested.
- Source-only SQL is **not a migration, not executed, and not deployed**.

## Required release acceptance (not yet completed)
| Case | Expected result |
|---|---|
| Flat account just above 10% risk floor, prospective fees cross floor | **WAIT**, no BUY fill |
| Healthy account, valid fresh BUY | Single BUY fill + BUY tick, same run/slot |
| Fresh BUY that triggers risk halt for other reasons | Status RISK_HALTED, BUY fill + BUY tick, quantity still openly disclosed |
| RISK_HALTED with open virtual position, fresh later quote | Exactly one CLOSE fill + CLOSE tick, 2bp adverse slippage and 7bp fee, status still halted |
| Halted run with invalid, null, stale, or future quote | No new fill; no mutation |
| Duplicate minute/replayed worker input | Idempotent DUPLICATE; no second fill |
| RISK_HALTED, already flat | Not scheduled for BUY or for a phantom exit |
| A tries to view/control B's private run | Denied, indistinguishable from missing |
| Anonymous/authenticated caller tries worker_list, worker_record, scheduler_ok | EXECUTE denied (current grants independently verified) |
| Old 2026-11-14 legacy mismatch | Still disclosed; not silently rewritten |
| Fresh market feeder down | No assumed or fabricated exit; historical valuation warning persists |

### Validation status
- Independently executed **48 arithmetic model checks** against the same
  stated 2bp + 7bp rules (three exposure modes, prices and boundary cases).
- **24 earlier isolated Node tests** for cross-branch guard, body parser and
  Paper valuation classification passed in the local verification workspace.
- Source-level SQL, UI and workflow contracts inspected against PR #808.
- **NOT PERFORMED:** PostgreSQL execution of the proposed function changes,
  a disposable staging run, actual GitHub CI, a React browser test, or a
  multi-account RLS acceptance test.

### Release verdict
**BLOCKED** until an independently reviewed staging migration, fresh-source
forward test, owner isolation and complete CI/browser QA pass. No legacy
row repairs without a separate audited correction protocol.
