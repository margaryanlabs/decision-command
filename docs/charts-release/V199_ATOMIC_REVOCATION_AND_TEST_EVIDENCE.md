# VETO Charts Exchange Command — V199 execution safety receipt
**2026-11-15 · Draft PR #829 · LABS2 Charts only. LIVE MONEY OFF.**

## Actual changes in this iteration

- Exchange key removal is **transactional** in the database rather than a race-prone series of reads and unlocked updates.
- `vc_live_revoke_exchange_account(uuid,uuid)` locks the owner-scoped account row, confirms status `PAUSED` or `LIVE_PENDING`, verifies no `RESERVED` / `DISPATCHING` / `ACKNOWLEDGED` / `UNKNOWN` / `OPEN` / `PARTIALLY_FILLED` orders and no unresolved incidents, then changes status to REVOKED and erases **only** AES-GCM ciphertext while preserving audit evidence.
- Since order reservation, final dispatch and incident reporting lock this same account row, key deletion cannot race an in-flight unresolved order.
- UI receives clear errors for stopped, changed or unreviewed connections. No user-facing override of unresolved incident checks.
- Old V193/V194/V197 contract assertions updated to test the new DB RPC instead of requiring an unsafe `encrypted_credentials:null` directly in the Node route. New `tests/veto-charts-v199-atomic-revoke.test.mjs` included in the mandatory `test:charts-live-spot` suite.

## Supabase evidence

- **Only** Charts LABS2 project `zomtqhwbkzvgbaxfzxvs` was changed, migration name `veto_charts_v199_atomic_exchange_key_revocation`.
- Supabase confirmed `success:true` on SQL execution.
- Post-migration SQL read-back: `security_definer=false`, `anon_exec=false`, `authenticated_exec=false`, `service_exec=true`, nonexistent owner/account result `ACCOUNT_NOT_FOUND`, connected accounts `0`.
- No keys, orders or real funds were accessed or touched.
- No institutional Supabase, Render, Vercel or domain changes in V199.

## Test evidence

- Source-controlled V194/V197/V199 tests: **16/16** individual test cases executed successfully in isolated V8 with mocked File API and TypeScript type stripping; this is **NOT npm test**.
- Source-controlled legacy live-spot policy/contract tests: **11/11** checked in the same manner; one SVG-asset test excluded because assets were not loaded into the harness.
- Prior V198 error-code matrix: 27/27 direct pure classifier checks passed.
- Full Node tests, TypeScript typecheck, SSR Vite build, browser QA and real testnet orders remain unverified. The new mocked signed-HTTP test is committed but has not executed in a real Node module environment.
- Isolated Render QA service `srv-dbsr6qei0phs73dtuo10` still cannot build: Labssss workspace has exhausted build-pipeline minutes. GitHub Actions starts fail and Vercel preview is rate-limited.

## Exchange/release no-go

- `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` remains source-hardlocked.
- Public browser LIVE-key enrollment and LIVE-order submission are forbidden by API route checks.
- Binance / Bybit / OKX Testnet requires genuine signed-request and order/reconciliation acceptance with test credentials before even a testnet QA release.
- LIVE requires independent signed bot Decision/Risk receipts, dedicated static IP allowlist, private trade/fill accounting and two-owner isolation verification. None of these has been certified.
- Maintain Draft PR until independent review and a green end-to-end build; no autonomous merge or production promotion.

Release status: **V199 exchange security hardening implemented and DB applied; live execution NO-GO.**
