# VETO Charts V202 — executable safety receipts (16 Nov 2026)

**Branch:** `audit/veto-charts-v202-unified-rc-20261115` · Draft PR #840
**Scope:** independent pre-release review; NO LIVE money, NO HELIX funding,
NO Render deployment, NO persistent database migration.

## Critical database-project distinction

The SQL acceptance fixtures below ran against the **separate HELIX QA
Supabase project** `gwkuwnjwlquolcnwlxug` because it has a working
PostgreSQL SQL execution connection. They did **not** use the commercial
VETO Charts production database `zomtqhwbkzvgbaxfzxvs` and did
**not** alter or read HELIX business tables.

Each fixture creates only transaction-local TEMP tables and a `pg_temp`
copy of the exact proposed versioned SQL function; then executes synthetic
rows and closes with `ROLLBACK`. Follow-up catalog queries confirmed
**zero residual test function objects**. This validates PL/pgSQL logic
and privileges with real PostgreSQL, but **does NOT prove migration
compatibility or authorization in the actual Charts production schema**.

## Actual results

| Executed QA script | Tested paths | Result |
|---|---:|---|
| `review/charts/v202-owner-single-inflight-rollback-qa.sql` | 23 | **23 PASS** |
| `review/charts/v202-credential-rotation-rollback-qa.sql` | 23 | **23 PASS** |

### Owner-wide single in-flight TESTNET reservation (23 assertions)
- Single owner lock; accepted first reservation; duplicate rejection
- Six pending states: `RESERVED`, `DISPATCHING`, `ACKNOWLEDGED`,
  `UNKNOWN`, `OPEN`, `PARTIALLY_FILLED` block a new order, even
  on a second venue
- Another owner independently reserves; foreign account is rejected
- LIVE or PAUSED account refused
- Terminal status may release pending gate, subject to 20s cooldown
- Daily notional retains terminal partial-fill costs and rejects overspend
- Unresolved incident on another owner account stops new orders
- Invalid input and null owner are rejected
- `anon` and `authenticated` cannot execute the function,
  `service_role` can
- PostgreSQL result `qa_status=PASS,checked_cases=23`;
  independent catalog verification `residual_v202_functions=0`

### Key rotation under account lock (23 assertions)
- Wrong-owner and LIVE keys never rotate
- Invalid fingerprint/ciphertext rejected
- Stale status/time/fingerprint rejected
- Each of six unfinished order states blocks key erasure
- Unresolved execution incident blocks rotation
- Failed rotation retains old encrypted key
- `anon` and `authenticated` denied; `service_role` allowed
- Successful TESTNET rotation replaces encrypted key and fingerprint
- Stale compare-and-swap attempt rejected after success
- PAUSED and REVOKED TESTNET keys may be re-enrolled only after
  verification and absence of unfinished/incident constraints
- PostgreSQL result `qa_status=PASS,checked_cases=23`;
  independent catalog verification `residual_rotation_functions=0`

## Additional source-level corrections
- A pre-dispatch quote, pause-claim or expired-preflight rejection
  no longer silently ignores a failed REJECTED ledger write. Three
  branches use `closeUnsentSpotReservation` and report
  `RESERVATION_RELEASE_UNCONFIRMED` together with the immutable
  `clientOrderId` if DB release is not confirmed.
- Exchange Command uses source-aware UX instead of claiming that
  every reconciliation result came directly from the exchange.
  It distinguishes provider evidence, persisted non-regressing states,
  truly never-dispatched reservations, and continuing UNKNOWN.
- Added precise regression assertions in
  `tests/veto-charts-v202-ledger-observation.test.mjs`,
  `tests/veto-charts-v202-single-inflight.test.mjs` and
  `tests/veto-charts-v202-key-rotation.test.mjs`.

## Tests still NOT executed / release remains blocked
- **Actual simultaneous-session account lock contention**: the
  SQL connector cannot be assumed to issue requests on independently
  overlapping sessions; concurrency is NOT certified by these fixtures.
- Full locked dependency install, typecheck of all TS/TSX, SSR build,
  Chromium/mobile UX, PostgREST Auth A/B RLS, and the full Node test suite.
- Charts production schema-equivalent disposable QA migration,
  real signed Binance/Bybit/OKX TESTNET IOC and partial fills.
- Real-money risk/per-position inventory accounting and HELIX funding.

## Required release behavior
Until the separately audited SQL functions are applied in an approved
Charts environment:
`vc_live_reserve_spot_order_v202` missing => **test order disabled**;
`vc_live_rotate_exchange_credentials` missing => **key rotation disabled**.
There is no fallback to unsafe older behavior. Production deploy remains
unchanged, LIVE money hard-OFF, Draft PR #840 remains NO-GO.
