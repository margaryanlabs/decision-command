# VETO Charts V202 — pending ledger and HELIX QA probe hardening
_Date: 2026-11-15 | Source-only Draft PR #840 | NO PRODUCTION DEPLOY_

## Why this matters
- Previously the Exchange Command backend returned only the last 50 orders.
  The account UX rendered only 30. Older `UNKNOWN`, `DISPATCHING` or
  partial-fill orders could disappear while still preventing safe key erasure.
- HELIX QA's new public Binance source smoke endpoint was a GET-only
  diagnostics probe with no separate operator token. If deployed without
  further protection it could be repeatedly invoked by an unauthenticated
  caller and consume the external public market-source budget.

## Actual source changes
1. `listChartsExchanges(ownerId)` now makes a **separate owner-scoped**
   query for up to **200 oldest incomplete TESTNET** order intents, in
   addition to the previous 50 latest records. It does not select account
   ciphertext, API key fingerprint or service-role secrets.
2. Source-pure `mergeExchangeLedgerForDisplay` presents pending orders
   first and deduplicates on immutable client order ID. Server returns
   `pendingHistoryTruncated=true` at the 200 boundary; this is a
   conservative warning, not proof that more than 200 records exist.
3. Account list paginates in blocks of 30 with a Show More button.
   If the 200 pending cap was reached, the user sees a RU/EN warning:
   the list **may** be incomplete and API key should be retained until
   all in-flight order states are reconciled. Previous V195 test updated
   to assert the atomic rotation/revocation RPCs and pagination rather
   than a brittle duplicate-array-count assertion.
4. HELIX `review/helix/qa-public-binance-source-smoke/index.ts`
   now fails closed outside QA Supabase origin, if the server-only
   `HELIX_QA_SOURCE_SMOKE_TOKEN` is absent/too short, or if the
   Authorization Bearer token is missing/incorrect. SHA-256 fixed-length
   digest comparison runs before any public Binance GET.
   No QA Edge or production function was deployed and no token created.
5. Added `tests/veto-charts-v202-pending-ledger.test.mjs` (four tests)
   and `tests/veto-helix-qa-probe-authorization-v18.test.mjs` (three
   source assertions). Included in mandatory `test:charts-live-spot`,
   `test:helix` and `qa:charts-v202-offline` scripts.
6. Integrated HELIX V17 `9e36befbe41479576402326d26d6a226e0dac249`:
   public source HTTP 451 fail-closed handling, funding availability
   restriction, and V16/V17 tests. HELIX funding verification and
   REAL money execution hard-coded OFF.

## Independent executable checks, without CI/Render
The following were performed locally on Node.js 22.16.0:
- Exact copied source `src/domain/veto-charts-pending-ledger.ts`:
  Git blob SHA `9b7977b9b7ac0f228553526b88a37eff8475557a`
  verified using `git hash-object`.
- TypeScript 5.8.3 strict no-emit for that source: **PASS**.
- Six behavioral Node `--experimental-strip-types --test` checks:
  old UNKNOWN amid 100 newer fills, DISPATCHING order visibility,
  pending-vs-recent dedup, cap warning, terminal filtering,
  invalid-cap fail-closed: **6/6 PASS**.
- HELIX QA auth helper (isolated faithful extracted copy; NOT whole Deno
  bundle) strict TypeScript syntax check: **PASS**; six Node WebCrypto
  request tests correct/wrong/missing/short/too-long/unconfigured tokens:
  **6/6 PASS**.
- Fresh GitHub exact-source checks: 16/16 PASS, including manual V195
  assertion reconciliation after a brittle source-count test was repaired.

**These isolated results do NOT verify full React SSR bundle, Supabase
A/B RLS, actual Deno runtime deployment, exchange testnet account API
keys, distributed fair recovery or an end-to-end order lifecycle.**

## Release gate
Full locked npm test/build and owner-A/B testnet reconciliation required.
Only a production release manager may enable application deployment after
separate approval. Real orders and payment remain OFF. No DB mutation,
credentials, DNS, Render or GitHub Actions activity occurred in this audit.
