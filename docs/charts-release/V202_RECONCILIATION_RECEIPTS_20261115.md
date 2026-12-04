# V202 integration receipts — 2026-11-15

**Current candidate snapshot before this receipt:** `ee681fe0c7690830b6e5231e678291efa164a886`
**Draft PR:** #840, base `release/veto-charts-v134-production-candidate-20261111`
**NEVER DEPLOY FROM THIS FILE. This is source evidence only.**

## Original frozen imports
- V201 PR #838: `2e49fa2743737dd4bd4fb04ad9a70b9c7698b30a`
- Exchange PR #829: `41db3bc76e93edfefcb43a441252484cd227d8fa`
- HELIX PR #830: `67b8d05aaf25502fb3db7ca8d58fcc8e164c336d`
- Production V191: `103ce4a6bdece0965a3902d1006a4606f95341cd`

Octopus merge commit `14e2604b372627c0313e0065f35f97bcdac01716`: 
- 50 Exchange and 46 HELIX non-overlapping changed Git blobs imported atop V201 after comparing against shared V191 base;
- explicitly manually resolved `package.json` and `src/components/charts/veto-charts-account.tsx`;
- source-only V202 invariant regression test and QA build script;
- did not change original PR refs, production Render, database, DNS, any order or payment.

## Forward-port after branch heads moved
New Git commit `ee681fe0c7690830b6e5231e678291efa164a886` overlays source changes only after checking existing destination blob SHAs match the earlier frozen source:
- Exchange PR #829 updated to `e5372f80a635908ef2f2b5c4199c9849ac77d825` (6 changed files): Bybit Spot cash/incidents, tests, release documentation.
- HELIX PR #830 updated to `4dc9f8e27294a563aa9b995786ed58d59e7a23d7` (1 documentation change).
- New feature source modules were not deployed or scheduled.

## Remote exact-commit source-level checks — 7 / 7 PASS
1. Both HELIX and Exchange interfaces present in owner account, existing Paper Bot retained.
2. Exchange API connection panel protected by membership gate.
3. REAL execution constant remains hard-coded `false`.
4. HELIX funding ledger authorisation remains hard-coded `false`.
5. Mandatory V201 UX / HELIX / Spot suites all present in `prebuild`.
6. Unified QA script requires standalone V124 Nitro SSR build.
7. New V202 integration test file exists with matching source checks.

These are direct GitHub-blob/code checks, **not actual Node full-suite results**, and do not prove React compilation or real exchange execution.

## GitHub/Render execution evidence — BLOCKED
- GitHub Actions V202 PR run `43730660933`: `startup_failure`, 0 jobs executed.
- Connected Vercel QA: `failure` caused by plan build-rate-limit.
- Render Labssss: V191 production attempt `dep-dbsnm03ncjis73febo00` and Exchange sandbox attempt `dep-dbsr6r6i0phs73dtuq5g` canceled **before npm** because workspace exhausted build pipeline minutes.
- Actual `npm ci`, full `tsc`, SSR/Vite build, full UI suites, real Chromium QA, auth/RLS A/B test and three-venue TESTNET order E2E: **NOT RUN/PASS** for this integrated SHA.

## NEXT RELEASE GATE
1. Restore build pipeline access or provide isolated runnable checkout, with no extra production spend authorized here.
2. Run `npm ci && npm run qa:charts-v202-unified` on exact commit SHA.
3. Independently review account and API authorization, exchange vault/service-role isolation, funding settlement, SQL migration parity and security advisories.
4. Stage on isolated Node QA with `LIVE OFF`, payment OFF and HELIX pilot scheduler OFF.
5. Review current moving source-branch HEADs again before integrating any further delta.
6. Release needs separate acceptance, rollback point and real device QA. Until then **NO-GO**.

## V202 security, venue timestamp and recovery corrections (this audit)

All work below is in the dedicated Draft PR branch, not Render production:

1. **Credential rotation TOCTOU eliminated in server source.** Replacing an
   existing encrypted exchange key now calls `vc_live_rotate_exchange_credentials`.
   Its review-only SQL contract takes `vc_live_exchange_accounts FOR UPDATE`
   (the same lock as reservation/dispatch), validates previously observed
   state/time/fingerprint and transactionally rechecks every in-flight order
   and unresolved incident before overwriting credentials. If the new RPC is
   not deployed, **existing-key rotation fails closed** with a readable UI
   error; first-time TESTNET connection remains available if separately enabled.
   SQL proposal: `sql-proposals/V201_ATOMIC_EXCHANGE_KEY_ROTATION_REVIEW_ONLY.sql`.
   **NOT APPLIED** to production Supabase.

2. **Undated Binance quote freshness:** Timestamp now records outbound HTTP
   request START, not its delayed completion. Exchange rules and multi-request
   signed spot funds use the same conservative start-time policy.
   Supported by additional mocked HTTP regression cases (Binance quote,
   Binance account funds, Bybit multi-HTTP quote of free spot funds).

3. **Binance numeric exchange order IDs:** Reconciliation converts only
   safely representable integer JSON `orderId` values to exact strings.
   Unsafe rounded integers produce `VENUE_ORDER_ID_INVALID`, never
   a confirmed fill with a corrupt provider identity.

4. **Passive recovery starvation:** The previous oldest-three scan could
   indefinitely starve newer pending `UNKNOWN` orders. New read-only
   count + bounded sorted range with low-discrepancy periodic selection
   attempts at most 3 TESTNET reconciliations per call and never submits,
   amends or cancels orders. Simulated scheduling of 15s/60s/300s intervals
   (4–999 pending rows) reached all pages. It is a **mitigation**, not a
   durable exactly-once scheduler or guaranteed fair distributed queue.

5. **Safer UI:** Unexpected upstream errors cannot be rendered verbatim,
   TESTNET API-key permission copy no longer claims withdrawal privileges
   are inherently absent. Four key-rotation errors have localized messages.

6. **Supabase ACL triage:** Real security-advisor results and read-only SQL
   function definitions reviewed. The public Paper observer functions have
   explicit public-owner boundaries. 3 anon definer, 10 authenticated
   definer and 22 no-policy RLS notices require purpose-specific tests,
   not mass `REVOKE`. See `V202_SUPABASE_SECURITY_TRIAGE_20261115.md`.
   No production schema, Auth or grants were changed.

7. **New regression contracts** added to the mandatory
   `npm run test:charts-live-spot` group:
   `veto-charts-v202-key-rotation.test.mjs`, expanded mocked
   HTTP tests and passive recovery cadence tests. The prebuild command
   already invokes this group and V201 + HELIX suites.

## Verification caveats after these changes
- 14/14 exact-GitHub-blob static safety assertions passed;
  a standalone Node 22 algorithmic simulation of 15s/60s/300s recovery
  page cadence also passed up to 999 pending entries.
- **Full repository TypeScript, locked npm install, React build, Chromium,
  signed API testnet credentials, concurrent Postgres transaction fixtures,
  E2E browser/Auth/RLS, live exchange fills and full CI were NOT run.**
- Production Render currently remains V190; LIVE money release constant
  and HELIX funding gate remain false. Do not merge/deploy or advertise
  safety certification until full acceptance.
