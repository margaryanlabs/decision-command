# VETO Charts Exchange Command V200 — Bybit cash-only quota and emergency incident fallback
**2026-11-15 · source branch only · LIVE hardlocked OFF**

## Two live-execution safety holes hardened

### Bybit Unified Account borrow-free exposure

`src/lib/veto-charts-spot-venues.server.ts` now verifies available spot balance twice: (1) full signed UTA wallet snapshot, subtracting locked orders and rejecting borrow, hedging, margin exposures from **all** wallet coins, and (2) Bybit's **signed** `GET /v5/order/spot-borrow-check` for both BUY and SELL. VETO only accepts the lesser of wallet inventory and Bybit's `spotMaxTradeAmount` / `spotMaxTradeQty` **excluding borrowable funds**. It deliberately never uses `maxTradeAmount` or `maxTradeQty` as available cash, since these may include borrowing. Absence, stale response, incorrect symbol/side or unexpected structure rejects the intent; no exchange order POST occurs.

Official proof: https://bybit-exchange.github.io/docs/v5/order/spot-borrow-quota and https://bybit-exchange.github.io/docs/v5/account/wallet-balance

Committed HTTP fixtures in `tests/veto-charts-venue-mocked-http.test.mjs` supply a deliberately inflated margin-inclusive max trade and verify the returned cash-only amount and exact signed GET requests. A second fixture denies missing `spotMaxTradeAmount`.

### Incident reporter break-glass

If `vc_live_report_exchange_incident` RPC fails due server/DB migration mismatch, `haltOnExchangeIncident` now attempts:
1. A direct owner+account-filtered PAUSE update via the existing server-only Supabase client.
2. Verify the account is genuinely `PAUSED`.
3. Persist the incident in the protected owner-scoped incident table using a conflict-aware upsert with `resolved_at=null`.

This is a **best-effort break-glass fallback**, not a replacement for the atomic V197 server RPC. If either verification fails, the handler returns `INCIDENT_HALT_UNCONFIRMED`, never a success message. The source-hardlocked LIVE restriction remains mandatory.

Additional test appended to `tests/veto-charts-v197-execution-incident.test.mjs` asserts pause-before-insert behavior.

## V199 schema and test update (same release train)

Applied to **LABS2 Charts only**, Supabase migration `veto_charts_v199_atomic_exchange_key_revocation`. It locks the account row and performs an order/incident check and AES ciphertext deletion in the same transaction. SQL read-back: SECURITY INVOKER, anonymous/authenticated execute denied, service_role execute allowed, fake account `ACCOUNT_NOT_FOUND`. No API keys or order records are present.

Updated V193/V194/V197 regression tests to inspect this V199 RPC; V199 dedicated regression test now included in mandatory `test:charts-live-spot`.

Execution proof:
- 16/16 V194/V197/V199 source-controlled tests passed in isolated V8 original-test-body harness (not npm).
- 11/11 legacy spot/domain/contract tests passed in same harness; SVG asset fixture skipped in that pass.
- 27/27 V198 pure Bybit/OKX API ACK outcome tests passed.
- New Bybit signed HTTP fixtures have **not** run under Node because Render (Labssss workspace) has exhausted build pipeline minutes, Vercel builds are rate-limited, and GitHub Actions suffers startup_failure. A unit-level source check or source-transformed harness is NOT an end-to-end build.

## Remaining release blockers

- Full `npm run typecheck`, `npm run test:charts-live-spot`, Nitro SSR production build and responsive browser QA.
- Three actual venue TESTNET credentials, signed order ACK/unknown/partial-fill/reconcile end-to-end tests, two-user owner isolation.
- Dedicated static outbound IP + verified exchange key restrictions for mainnet future.
- Independently authenticated bot/Risk Firewall execution approval; private fills/fee inventory accounting.
- Main-domain production untouched; no exchange trades placed; source `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false`.

**Decision:** V200 is a more complete offline exchange security candidate; it is NOT certified for real money and must stay in Draft PR.
