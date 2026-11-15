# VETO Charts V202 — Unified release candidate (staging only)

**DRAFT / NO DEPLOY / NO LIVE TRADING / NO PAYMENT ACTIVATION**

## Frozen baseline (2026-11-15)
- V201 UI V194–V201 PR #838: `2e49fa2743737dd4bd4fb04ad9a70b9c7698b30a`
- Exchange Command TESTNET PR #829: `41db3bc76e93edfefcb43a441252484cd227d8fa`
- HELIX Paper & Research PR #830: `67b8d05aaf25502fb3db7ca8d58fcc8e164c336d`
- Current V191 release branch: `103ce4a6bdece0965a3902d1006a4606f95341cd`
- Shared parent: `2c76417df8ddd04a77e536ff99b6ad95325e412b`

This release candidate integrates exact frozen Git blobs, not floating branches.
Its first parent is V201 and further parents are Exchange, HELIX and V191.
Only two files require semantic conflict resolution:
- `package.json`: preserve all three sets of test commands; explicit `qa:charts-v202-unified`.
- `src/components/charts/veto-charts-account.tsx`: preserve VetoAutoPaperLive, Exchange Command (member-only API keys) and HELIX collection.

No production Render, DNS, Supabase migration, scheduler, paid checkout, key enrollment or trade is changed by this integration.

## Release-critical invariants
- `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` is hardcoded.
- `HELIX_FUNDING_LEDGER_VERIFIED=false` is hardcoded.
- TESTNET exchange credentials only after separate owner/API QA.
- Paper bot writes cannot be reclassified as exchange executions or validated profitability.
- Keep LABS2 Charts data separate from VETO Intelligence/Decision Command Supabase.

## Mandatory acceptance
1. Exact frozen SHA Node 22 `npm ci && npm run qa:charts-v202-unified` PASS; no CI startup_failure or quotas counted as success.
2. Isolated Render Node SSR staging only, autoDeploy OFF, verify receipt & health and Chromium mobile screen sizes (especially Galaxy Fold).
3. Real email OTP/signup, two-owner Auth/RLS, cross-owner deny, anon RPC and edge-token audits.
4. Three-venue TESTNET signed IOC order flow, ACK/UNKNOWN/partial/cancel/restart/incident reconciliation with real sandbox keys. Real money remains disabled.
5. HELIX prospective forward Paper, funding complete evidence, owner receipt integrity, pilot gate OFF unless authorized.
6. Source failure/stale MID/UTC, 429/451, 8 UX suites, paper valuation, device focus and quote banners.
7. Signed billing IPN/entitlement/refund/replay before enabling payments; no invented profits.
8. Freeze tested SHA, rollback artifact, separate explicit sign-off before changing production Render/DNS or financial execution.

## Infra blockers
Render Labssss exhausted build pipeline minutes for failed V191 and Exchange QA builds (failed before npm).
GitHub Actions `startup_failure` and Vercel build-rate-limit are not application test outcomes.
Repair build capacity first; do not confuse a green source-level assertion with deployed end-to-end proof.

## Parallel work
Other working chats continue. Recheck exact PR HEADs and diff since frozen snapshot before release.
Do not force-push, rewrite original branches or automatically merge a new PR to production.

## V202 source corrections after initial integration (2026-11-15)

The frozen baseline above is retained for reproducibility. The integration
candidate was subsequently forward-ported to:
- Exchange PR #829 `e5372f80a635908ef2f2b5c4199c9849ac77d825` (V200).
- HELIX PR #830 `94e9f1d5001eb9e85852d62eb69d03095bcd29a7`,
  with bound owner-only Paper risk-mandate snapshots, worker guard,
  source-only QA SQL proposals, and V13+V14 test suites. All 17 changed HELIX
  non-package files were imported with exact old SHA equals candidate SHA
  assertions; `test:helix` was manually amended, preserving V202 scripts.

Corrective engineering in this branch:
- Account key rotation no longer uses a vulnerable read-before-remote-verify
  + CAS update. The source requires `vc_live_rotate_exchange_credentials`
  under the account row lock; SQL is **REVIEW ONLY, NOT APPLIED**.
  Existing key rotation fails closed until separately audited QA migration.
- Binance undated quotes and all venue rules/spot funds stamped at HTTP
  request START. Stale/slow HTTP cannot create fresh evidence.
- Binance unsafe numeric `orderId` is rejected during reconciliation.
- Upstream venue HTTP JSON limited to 64,000 bytes even for chunked streams,
  with invalid UTF-8 rejected.
- Exchange UI displays only whitelisted error codes, never raw upstream
  exception strings; warns users to disable key withdrawals.
- Passive TESTNET reconciliation scan rotates bounded batches so permanent
  UNKNOWN rows do not always monopolize the oldest three; observation-only,
  no provider POST, and **not a durable distributed scheduler**.
- Read-only Supabase advisors/function ACL triage documented separately:
  `V202_SUPABASE_SECURITY_TRIAGE_20261115.md`; 3 anonymous definer
  warnings, 10 authenticated definer warnings, 22 RLS no-policy notices.
  No functions, roles, policies, tables or Auth settings altered.

Latest static source-receipt: **27/27 invariants PASS** on GitHub branch
HEAD, including new HELIX bound-risk source, source-level live gates,
rotation SQL, venue byte budgets, and mandatory scripts. The pure Node 22
schedule algorithm was separately exercised over 15s/60s/300s time steps
and 4–999 pending rows (simulated PASS).

NOT tested/approved: full repository `npm ci`, `tsc`, Vite/Nitro SSR,
the actual mocked HTTP suites under npm, Chromium/mobile devices, signed
three-venue testnet orders, two-owner adversarial Auth/RLS, live database
migration, funding-ledger pilot or payment gateway integration. Release
gate remains NO-GO regardless of GitHub mergeability.

There is **no production deployment, Supabase write or order** in this work.

## V202 exact PostgreSQL receipt — 2026-11-15

- Found and removed out-of-scope `status` variable in stale provider
  reconciliation `catch`; the result now uses persisted order identity,
  state and quantity. Also protected against stale submit ACK superseding
  an already-terminal ledger, and provider ID mismatch within a stale
  OPEN/UNKNOWN early-return path. Three source-level regressions added to
  `tests/veto-charts-v202-ledger-observation.test.mjs`.
- **Owner-wide single TESTNET in-flight gate**: existing V197 reservation
  lacked this invariant; new `vc_live_reserve_spot_order_v202` function
  uses an owner advisory transaction lock and account row lock, checks
  all owner's unfinished TESTNET intents and unresolved incidents before
  inserting a new order, while preserving daily limit and cooldown.
  Old V197 RPC has **no application fallback**. Missing new RPC causes
  `PENDING_ORDER_GATE_UNAVAILABLE`, intentionally preventing TESTNET
  order creation until reviewed DB QA and separate migration approval.
- UI displays RU/EN-safe failure reasons; added five source/QA tests.
- Actually executed `review/charts/v202-owner-single-inflight-rollback-qa.sql`
  against **separate LABS2 release QA PostgreSQL** using only TEMP tables,
  `pg_temp` function and mandatory `ROLLBACK`:
  **12/12 PASS** with two synthetic owners, cross-account pending denial,
  distinct-owner allow, duplicate deny, LIVE deny, UNKNOWN deny,
  cooldown, cross-venue incident stop and anon/auth/service_role ACL tests.
- Independent read-only QA catalog check returned
  `residual_v202_functions=0`. No Charts production or
  institutional Intelligence database changed.
- This is not proof of *true simultaneous-connection locking*, full
  application TypeScript/SSR, real signed exchange TESTNET, or Auth A/B;
  these remain separate NO-GO acceptance gates.

Evidence:
`V202_OWNER_ATOMIC_RESERVATION_QA_RECEIPT_20261115.md`.

## 16 November — expanded database and unsent-release QA

- Fixed three swallowed `recordState(REJECTED)` errors after a pre-submit
  safety rejection. `closeUnsentSpotReservation` only confirms a local
  release when PostgreSQL returns `UPDATED`. Any failure or unexpected
  terminal state returns `RESERVATION_RELEASE_UNCONFIRMED` together with
  the same `clientOrderId`; no duplicate provider POST is performed.
- Fixed Exchange Command receipt language: journal-only, never-dispatched
  and stale-provider outcomes are no longer reported as if they were
  freshly confirmed by the exchange.
- Added source-regression cases to the mandatory spot suite, and an
  exact TEMP + ROLLBACK PostgreSQL QA fixture for the rotation RPC.
- **Owner-wide reserve SQL: 23/23 real PostgreSQL assertions PASS** after
  expanding coverage of six unfinished states, pause/cooldown, daily limit.
- **Key-rotation SQL: 23/23 real PostgreSQL assertions PASS**, including
  failed-rotation ciphertext preservation, all six unfinished states,
  version checks, other-user/real-money denials and function ACLs.
- Both executed in the **isolated HELIX QA Supabase**, project
  `gwkuwnjwlquolcnwlxug`, as *temporary SQL fixtures only* — not
  the commercial Charts production DB. Independent catalog checks
  showed zero residual tested functions after explicit ROLLBACK.
  There were no changes to HELIX business data.
- **46 total database assertions PASS**, but true simultaneous-session
  contention is unproven. A separate advisory-lock overlap probe via
  the SQL connector was inconclusive because independent overlapping
  backend sessions could not be established reliably; it is NOT
  counted as a concurrency PASS.

The 12/12 result above is the preserved historical earlier run, not the
latest maximum coverage. See
`V202_QA_DATABASE_RECOVERY_RECEIPTS_20261116.md`.

**Still NO-GO:** full TypeScript/SSR, full Node test suite, disposable
Charts schema QA, owner A/B auth, signed exchange TESTNET fills,
payment activation and real-money risk certification. GitHub Actions
and Render remain deferred at owner request.
