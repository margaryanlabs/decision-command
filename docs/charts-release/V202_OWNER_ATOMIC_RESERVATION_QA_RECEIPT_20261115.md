# VETO Charts V202 — Owner-atomic TESTNET reservation QA receipt

**15 November 2026 — code-only release candidate, NO-GO for production**

## Precise source files
- Source-only review proposal:
  `docs/charts-release/sql-proposals/V202_OWNER_SINGLE_INFLIGHT_SPOT_RESERVATION_REVIEW_ONLY.sql`
  (Git blob `13f056a820e2637d5b1b3354d1dec4a0a64de1f6`).
- Reproducible database QA fixture:
  `review/charts/v202-owner-single-inflight-rollback-qa.sql`
  (Git blob `5231490dfe43988fc2c58c2bed32981d52520274`).
- Mandatory release regression:
  `tests/veto-charts-v202-single-inflight.test.mjs`.
- New server source uses ONLY `vc_live_reserve_spot_order_v202`.
  **There is no automatic fallback to the old V197 RPC.**
- Error codes are localized in Exchange Command UI:
  `PENDING_ORDER_RECONCILIATION_REQUIRED`,
  `PENDING_ORDER_GATE_UNAVAILABLE`.

## Actual database execution
- Isolated LABS2 **HELIX QA** Supabase (only ephemeral TEMP-table SQL fixture)
  `gwkuwnjwlquolcnwlxug`, NOT Charts production or VETO Intelligence.
- Executed exact stored QA fixture against real PostgreSQL.
- The fixture creates only `CREATE TEMP TABLE` objects and a `pg_temp`
  version of the exact V202 PL/pgSQL function. It contains `BEGIN`,
  a synthetic-data `DO` assertion block, and an explicit final
  `ROLLBACK`. It never changes production rows/roles/functions.

**PostgreSQL result: `PASS / checked_cases=12 / synthetic_reserved_rows=2`.**

### Assertions covered
1. Owner A initial TESTNET intent can be reserved.
2. Duplicate clientOrderId fails without a second reservation.
3. Pending owner A order at Binance prevents another at Bybit.
4. Independent owner B can submit at OKX.
5. Owner B cannot submit against owner A's account.
6. An account in LIVE mode is not admitted.
7. `UNKNOWN` persisted state blocks further owner orders.
8. A terminal fill releases the pending gate but not the 20-second cooldown.
9. Any unresolved incident blocks other connected venues of the same owner.
10. `anon` has no EXECUTE grant on the versioned function.
11. `authenticated` has no EXECUTE grant on the versioned function.
12. `service_role` retains EXECUTE.

### Independent rollback verification
After the fixture returned PASS, a **separate read-only query** of
`pg_catalog.pg_proc` on the QA project returned
`residual_v202_functions=0`. Previous checks also confirmed there
were no persistent `vc_live_exchange_accounts` or
`vc_live_order_intents` tables in the QA project.

### What this does NOT prove
- It is not a two-simultaneous-connection adversarial race test.
  Although the SQL has owner advisory locks and row locks, actual lock
  contention must still be tested before enabling TESTNET submissions.
- It does not prove live Binance/Bybit/OKX signing, fills, partial fills,
  network failure recovery, Auth user A/B RLS, React/SSR typecheck or
  persistence in Charts production.
- It does not apply the SQL to the production Charts project
  `zomtqhwbkzvgbaxfzxvs`.
- Until independently reviewed and installed, any TESTNET order
  submission in the V202 server will receive
  `PENDING_ORDER_GATE_UNAVAILABLE`. This is intentional, not a regression
  to be bypassed. Key rotation has its own independent fail-closed gate.
- `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` and
  `HELIX_FUNDING_LEDGER_VERIFIED=false` must remain hard-coded.

## Release sequence
1. Integrate only reviewed parallel source SHA deltas; do not overwrite
   separate working branches.
2. Full locked dependency install and exact-SHA offline/TS/SSR browser tests.
3. Independent concurrency and service-role/anon/auth DB acceptance in
   **disposable Charts QA** with the production-equivalent schema.
4. Signed venue TESTNET IOC verification and incident reversal/cancel/UNKNOWN.
5. Apply the reviewed V202 RPC to Charts production only after explicit
   release approval and verified rollback; repeat auth and quota tests.
6. Never unlock real-money mode during this release candidate.

## 16 November 2026 addendum: broader QA acceptance

The 12-case result above is historical and remains valid. A subsequent
version of the **same rollback-only QA fixture** executed on the same
isolated HELIX QA PostgreSQL environment passed **23/23 assertions**.
It additionally covered all six unresolved order states, PAUSED account,
valid re-entry after cooldown, invalid input, owner-null and daily
notional spent by terminal partial-fill cancellation.

A separate V202 key-rotation SQL fixture also passed **23/23
assertions** in the same rollback-only QA environment; the test
functions did not survive transactions. **Combined: 46 PostgreSQL
assertions PASS.** The HELIX QA project is NOT the Charts database:
no HELIX business tables were queried or changed. Neither production
migration has been applied. See the newer
`V202_QA_DATABASE_RECOVERY_RECEIPTS_20261116.md` for up-to-date
evidence and caveats; simultaneous-connection locking remains untested.
