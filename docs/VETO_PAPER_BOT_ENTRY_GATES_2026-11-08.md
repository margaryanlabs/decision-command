# VETO Governed PAPER Bot — same-tick entry gating (2026-11-08)

## What exists
The existing Python engine runs the PAPER stages in `paper_closed_loop_runner.py`:
mark positions → produce owner-bound paper pretrade evidence → evaluate strategy autonomy → account pending virtual fills → reconcile consecutive loss risk.

No component in this change talks to a trading venue or authorizes real money execution.

## Safety improvement
Previously the loop logged stage errors and continued downstream. That allowed the autonomy evaluation to be attempted after a **current-tick** mark or pretrade stage timed out. Downstream DB policy checks still existed but a stale previously persisted pretrade row could be mistakenly treated as contemporary evidence under an unfortunate timing window.

The entry path now requires:
- Nonempty selected symbol batch.
- Successful completion of the current position mark stage (zero changed positions is success).
- Successful completion of the current paper pretrade stage (zero new pretrade rows is success, but the subsequent bridge MUST still apply its own evidence/authority checks).

If an upstream step fails or times out, new-entry autonomy evaluation is skipped for that tick. Virtual fill accounting and risk reconciliation run even on failure, to avoid starving pending exits/observations. A returned `PaperBotTickReport` distinguishes `None` (failure/skipped) from `0` (successful but no rows), has an operator-readable `blocked_reason`, and explicitly never grants live authority.

## Verification
`cd services/veto_intelligence && python -m unittest discover -s tests -p 'test_paper_bot_entry_gate.py' -v`

Tests are unit-only, with all stage workers mocked. They prove: zero-row success; mark timeout; pretrade exception; empty symbol universe; autonomy failure; and continued paper accounting/risk reconciliation.

## Release prerequisites (NOT performed by this change)
1. Restore deployment/billing without applying pending unrelated destructive Railway changes.
2. Confirm DB owner-bound active paper portfolio epoch, policy, kill switch, `bot_autonomy_enabled` and fresh market data.
3. Confirm `/governed-paper-readyz` and run >=10 fresh actual end-to-end paper cycles; review logs and receipts.
4. Validate strategy prospective qualification, idempotency, cost/slippage assumptions and portfolio risk before any claims of profitable automation.
5. Keep exchange trading adapters **read-only** and real-money execution **locked**. No secret/API-key or live order permission is requested.

Related: `docs/VETO_GOVERNED_PAPER_RECOVERY_2026-10-16.md`.
