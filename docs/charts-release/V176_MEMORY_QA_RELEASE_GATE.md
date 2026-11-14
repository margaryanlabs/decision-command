# VETO Charts V176 — unified Decision Memory / append-only QA plan
Date: 2026-11-14. **NOT APPLIED / NOT DEPLOYED**. PR #806 remains draft.

## Existing VETO Charts facts (verified against LABS2, read-only)
- Consumer Charts project ID: `zomtqhwbkzvgbaxfzxvs`, separate from
  institutional Decision Command; DO NOT copy institutional credentials.
- Existing `/api/charts-memory` GET/POST already manages prospective
  chart-hypothesis receipts and their outcome reviews through
  `chart-prospective-memory.server.ts`.
- Existing DB tables are `veto_chart_prospective_receipts` and
  `veto_chart_prospective_outcomes`. Both currently have RLS ON,
  no client SELECT grant and no public policy. SSR authenticates users
  against Charts Auth and reads with the isolated Charts service credential.
- V176 **extends**, does not replace, this memory:
  previously recorded V120 hypotheses remain unchanged. Only a new OPTIONAL
  `v176Research` and `v176State` field appear on the same
  `GET /api/charts-memory` response when enabled; legacy GET/POST semantics
  stay intact. No second competing /api/charts-memory route is created.

## V176 data model, review-only SQL
`docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql`
contains **three** prospective, append-only entities:
1. `veto_chart_memory_decisions_v176` — owner-bound HMAC-valid V175
   BTC/ETH native 4h reference, source digest, both strategy candidate/
   NO_TRADE statuses and their reasons, original issue timestamp.
2. `veto_chart_memory_marks_v176` — exact 1/6/24 subsequent CLOSED
   source marks, collection mode (manual vs scheduled), price movement
   and a server-computed digest. NOT executions or PnL.
3. `veto_chart_memory_attempts_v176` — retry statuses under source
   outages. Internal due-queue RPC backs off failed/attempted owners for
   60 minutes so chronically missing history cannot starve others.

The proposal uses RLS ENABLED, **no browser table grants/policies**,
service_role INSERT/SELECT only, composite owner+anchor FKs, immutable
UPDATE/DELETE triggers, 1/6/24 chronology constraints and bounded internal
SECURITY INVOKER queue RPC with service_role EXECUTE only. Owner A/B
read isolation happens at the verified SSR endpoint; the database
additionally denies direct client table access. Physical DB admin still
controls retention; this is application-level append-only, not
cryptographically independent external notarization.

**No migration has been applied to LABS2**. Production/other chats are
not touched. An actual migration requires an approved rollout with
backup, security advisors, two-owner RLS tests and rollback plan.

## Code integrated (feature branch only)
- V172 fresh SSR recheck -> V175 signed owner anchor -> optional
  `registerV176ServerDecision(ownerId,anchor)` now records the original
  decision **at issue time**; only a DB-confirmed response may show
  `persistedDecision=true` on a separate V176 ack.
- V175 user-initiated later SSR recheck -> optional
  `appendV176ServerMarks` after the signed owner anchor is checked.
  A manually reimported old V175 anchor **cannot** retroactively register
  itself: if absent from prospective table, it stays NOT_REGISTERED.
- `src/lib/veto-charts-v176-sweep.server.ts`: bounded batch <=6, uses
  pre-registered due owner anchors ONLY, checks signing HMAC/owner,
  fetches new Hyperliquid 4h source itself, observes 1/6/24 horizons,
  writes idempotent append-only marks or explicit retry attempt.
  Ten-minute per-process execution cooldown plus sixty-minute DB queue
  retry window. Multiple server replicas require proper distributed
  coordinator/monitoring before high-traffic production.
- `POST /api/charts-memory-sweep`: **internal secret-only** route with
  constant-time 32-byte bearer comparison. It does not parse any
  user-supplied owner, price, OHLCV, exchange URL or timing argument.
- Existing `GET /api/charts-memory`: legacy response preserved with
  optional V176 read projection (latest 20 decisions + 60 marks).
  Read is authenticated, filtered by owner at SSR, with no-store/Vary auth.
  Consumer UI has a lazy, collapsed V176 drawer under the existing
  Strategy Proof Desk and filters to the current instrument.

## Deployment interlocks (all OFF/UNSET now)
**SSR QA only, never static production until separately released:**
- `VETO_CHARTS_V172_RESEARCH_READ_ENABLED=true`
- `VETO_CHARTS_V175_FOLLOWUP_ENABLED=true`
- `VETO_CHARTS_V175_ANCHOR_KEY_HEX=` 64 random hex chars, private.
- `VETO_CHARTS_V176_MEMORY_SCHEMA_APPROVED=true` ONLY after actual
  schema application, backup and 2-owner authorization test.
- `VETO_CHARTS_V176_MEMORY_WRITE_ENABLED=true`
- `VETO_CHARTS_V176_MEMORY_READ_ENABLED=true`
- `VETO_CHARTS_V176_CRON_ENABLED=true`
- `VETO_CHARTS_V176_CRON_SECRET_HEX=` 64 random hex chars **distinct**
  from HMAC, Supabase, Auth, billing, institutional or publishable keys.
- Existing Charts server-only Supabase URL, public publishable key,
  and dedicated service-role key must be correctly configured only on
  the isolated Charts SSR process.

None of these is generated/installed by this PR. No Render Cron service
is created and no endpoint is enabled.

## Release QA A/B matrix (required after CI restoration)
- Check existing V120 memory GET and POST regressions unchanged.
- Verify A can only list its own existing V120 and V176 memory; B
  cannot list/read A's. Anonymous and expired bearer must be denied.
- Direct authenticated/anon table SELECT/INSERT/UPDATE/DELETE denied by
  database, even with forged owner_user_id; service_role append works.
- Two parallel V172 source checks with same HMAC anchor result in one
  prospective row, idempotent match only. A forged anchor refuses write
  without ever contacting the database.
- A saved but NOT prospectively stored V175 file must never create a V176
  decision retroactively, even when same symbol/venue/time.
- Source one-, six-, twenty-four-bar future captures registered under
  same owner+anchor; unclosed/future/foreign venue/gapped rows withheld.
  Repeated captures must not overwrite an existing mark.
- Source outage: append attempt status; affected owner has a 60min
  retry window; other pending owners become eligible. Verify max batch=6,
  12s source timeouts, bounded 200 bars and API secret rejection.
- Never infer Paper/Live link from ticker or matching timestamps; all
  PnL and order authority fields are null/false.
- Verify exact mobile Fold scroll, keyboard, reduced-motion, RU/EN
  copy, no purple or global CSS change, old Academy/Community unaffected.
- Confirm Hyperliquid market-data rights and SSR user notice before
  commercial/persistent storage.
- Monitor cron throttles, source errors, dedup, stored row growth and
  quota costs. Ensure database backup/retention deletion policy.

## Tests to run on real Node 22 after GH Actions issue fixed
```sh
npm ci --no-audit --no-fund
node --experimental-strip-types --test \
 tests/veto-charts-v176-memory-contract.test.mjs \
 tests/veto-charts-v176-memory-security-contract.test.mjs \
 tests/veto-charts-v175-server-anchor.test.mjs \
 tests/veto-charts-v175-server-price-path.test.mjs
npm run typecheck:charts
npm run typecheck
```

Restricted V8 local replays are source checks, **not green Node/TS or SQL**.
A staged, isolated SSR two-owner test is mandatory before even enabling
the new database schema. Existing GitHub Actions is still `startup_failure`
before any jobs on main and other Work branches.

## Scope of completion
This commit adds a **QA-ready but disabled** prospective decision
registration, manual follow-up write, internal forward sweep, retry
journal proposal and read-only owner memory UI. It is NOT a
running scheduled production Decision Memory: no new tables exist yet,
no Render schedule is configured, no credentials or flags are enabled.
The original research decisions still begin from an authenticated user
request. Automatic future observation operates only after an approved
cron scheduler is installed. It is NOT yet independent alpha or
commercial Paper PnL proof.

## V176 SQL and atomic-write audit checkpoint (2026-11-14)
The **initial V176 SQL proposal was NOT safe to apply**. Source review
found an accidentally truncated `attempts_v176.reason` constraint and
duplicated SQL appended after the first `COMMIT;`. Both defects have
been repaired in the *review-only file*, before any application.
`tests/veto-charts-v176-sql-integrity.test.mjs` now scans all
top-level statements, string/dollar quoting, parentheses, three
`CREATE TABLE` blocks, key constraints, private table grants, app
immutability triggers and due queue. The exact test bodies passed
**6/6 in isolated V8 source review** — **NOT PostgreSQL DDL execution**.

`appendV176ServerMarks()` now preflights all three horizons through
`planV176MarkAppend()`. An old conflicting 24th-bar observation cannot
cause earlier new marks to be saved before the conflict is detected.
Missing horizons are written as **one transactional PostgreSQL INSERT**
instead of individually. After a concurrent primary-key race, it
rechecks stored digests without UPDATE or UPSERT. The four added pure
planner scenarios passed **4/4** isolated V8 replay. Existing six
SSR/schema/owner source contracts rechecked **6/6**.

Four consumer V172/V174/V175/V176 async source/memory panels were fixed
so network-timeout AbortErrors show a recoverable error instead of
leaving the interface indefinitely in CHECKING/LOADING. Old-account
and old-market sequence guards still prevent stale evidence rendering.
Added **3/3** source-level timeout safety checks.

**Real Node/TypeScript, PostgreSQL parser/migration, protected A/B
Supabase roles, browser/mobile, production schedules and market
network remain UNVERIFIED.** These repairs do not authorize deploying
the feature, configuring secrets, or applying the SQL draft.

## Session isolation + live LABS2 read-only checkpoint (2026-11-14)

Read-only LABS2 SQL checked that the *existing*
`veto_chart_prospective_receipts` and
`veto_chart_prospective_outcomes` both have RLS **enabled**,
`authenticated` / `anon` **without direct SELECT privilege**, and
`service_role` **with SELECT privilege**. All three proposed
`veto_chart_memory_*_v176` tables are **absent**. Thus this PR has
NOT applied the V176 schema. Existing RLS-enabled/no-policy alerts
for these two old server-only tables are consistent with the current
service-only access model; do NOT grant direct browser access merely
to silence the advisory.

**New UI isolation bug caught and repaired:** source review identified
that an already displayed server-owned V172 receipt, V175 saved owner
anchor, or V176 Decision Memory could remain visible after Charts Auth
sign-out or switching accounts without another request. All three
components now subscribe to the same Charts client
`auth.onAuthStateChange` and immediately abort in-flight fetches,
invalidate generation counters and clear previously shown owner
evidence. They unsubscribe on unmount. V172 additionally resets on
instrument changes. Five targeted source-contract bodies passed
(5/5 isolated V8), added to the scoped workflow. Real two-owner
browser QA (A→B→A, sign-out, initial session, token refresh and
same-instrument switch) remains mandatory.

**CI investigation:** GitHub Actions run
`43613950393` (`startup_failure`, zero jobs) and independent main
run `43585751439` also fail before allocation. The connector
cannot inspect Actions permissions/billing/runner policy; do NOT
attribute the cause to source compilation or pretend CI is green.
This evidence was appended to existing GitHub issue #507:
`https://github.com/margaryanlabs/decision-command/issues/507`.
Fix organization/repository Actions settings and runner billing policy,
then obtain actual Node22/TypeScript/browser/Postgres results.

**Real runtime limitation:** this execution environment has Node
v22.16 and TypeScript installed but does NOT have network access to
clone the private GitHub repository. The existing isolated V8
source-checks are NOT a substitute for a complete authenticated
checkout, real Node test runner or full TypeScript build.

## V176 additional prospective evidence barriers — Nov 14 final audit
- The proposed SQL now adds `veto_chart_memory_v176_validate_mark()`
  as an ordinary **invoker-privilege BEFORE INSERT trigger** on all
  source outcome marks. It independently looks up the exact
  `(owner_user_id,anchor_id)` prospective decision row, requires
  `source_closed_at_ms=reference_closed_at_ms+
  subsequent_closed_bars*14400000`, rejects candle closes before original
  issuance, requires the source-fetch clock not to precede the close or
  exceed server DB time by more than 5 minutes, and independently checks
  the reported price **change** (NOT PnL) against signed reference close
  to within 0.000001 percentage points. No browser grants and no
  SECURITY DEFINER privileges are involved.
- `registerV176ServerDecision()` now refuses HMAC-valid but
  **old** anchors (absolute server issue-clock skew over 120 seconds).
  The SQL decision table also enforces that first `recorded_at`
  is within ±2 minutes of original `issuer_at_ms`. A locally
  retained V175 file can still be used later to review price movement,
  but cannot become a retroactively selected *prospective* decision.
- **7/7** exact SQL source-integrity contract bodies and **7/7**
  owner/SSR/storage source-boundary contract bodies passed in isolated
  V8 replay. Actual Postgres DDL, real Node crypto, full TypeScript
  and two-owner SSR/browser checks remain **NOT RUN**.
- GitHub Actions run `43616522852` on updated branch failed again
  with `startup_failure` before allocation. Its fix remains
  GitHub issue #507, outside this PR's source-code control.

## 2026-11-14 native Node QA: bounded market-source sharing
- New pure `src/domain/veto-charts-v176-batch-source.ts` caches the
  exact provider promise **only within one scheduled sweep**. Six signed
  decisions for BTC now reuse the same snapshot and independently attach
  their own anchor, owner and future-mark checks. BTC and ETH have
  distinct source promises; a provider failure is cached only within
  that sweep so it cannot trigger six repeated failing source calls.
  The next batch fetches afresh; no process-wide candle cache.
- `veto-charts-v176-sweep.server.ts` now reports **providerRequests**
  (0–2 per max-6-owner sweep). The legacy **fetched** counter counts
  owner-level source evaluations, not network calls. Every processed
  owner still produces an individual append-only retry journal entry.
  The configured rate limit, 12-second provider timeout, source rights,
  signed owner identity, and no-trade/PnL prohibition remain unchanged.
- **Actual Node v22.16.0 executed:** `node --experimental-strip-types
  --test tests/veto-charts-v176-batch-source.test.mjs` — **6 passed,
  0 failed**, covering six-owner deduplication, independent BTC/ETH
  snapshots, failed-provider coalescing, per-market failure isolation,
  next-batch source freshness and rejecting unsupported instruments.
- Git blob SHA-1 from both local test files exactly matched current
  GitHub source: implementation
  `cb07af6fd6428af2718a0707494d57e1d014df2b`, test
  `599e86348a6736a888e2ab4c03b9e009967ba1e5`.
  Standalone global `tsc 5.8.3 --noEmit` for this new pure module also
  passed. This is *genuine Node and scoped TypeScript verification*,
  **NOT** a full monorepo dependency install, SSR build, end-to-end
  owner test or React browser QA. Repository-wide GitHub Actions
  still fails `startup_failure` before running its test jobs.

## Cross-replica distributed lease and stale-writer fence (2026-11-14)
- Root cause: the earlier `running` and `lastAttemptAt` flags prevented
  duplicate sweeps only **within one SSR Node process**; a second Render
  replica could independently query and process the same owner decision.
  Local in-process anti-abuse gates are retained, but never advertised
  as multi-server safety.
- `src/domain/veto-charts-v176-lease-protocol.ts`: strict typed claim
  record guard, verified owner UUID/claim UUID and 3-minute expiry.
  **Actual Node 22 native tests 7/7**, combined with prior market-source
  dedupe 6/6 = **13/13** (exact file Git SHA matched); isolated TypeScript
  check passed. These pure tests do not simulate PostgreSQL.
- **Review-only** fourth table `veto_chart_memory_leases_v176` is an
  operational **mutable** lease, unlike the THREE immutable research
  evidence tables. It has service-role-only SELECT/INSERT/UPDATE; no
  direct browser grants or RLS policies. An exclusive, volatile,
  SECURITY INVOKER `veto_chart_memory_claim_due_v176` RPC atomically
  INSERTs new leases or rotates only **expired** leases, uses a fresh
  Postgres UUID token and returns 3-minute expiration. A second replica
  cannot claim an unexpired owner+anchor. Previous read-only
  `veto_chart_memory_due_v176` remains internal but automated workers
  **MUST NOT** use it.
- The server `loadV176DueOwnerAnchors` calls only the new claim RPC;
  it separately verifies each HMAC owner anchor and exact bounded lease.
  The sweep passes the claim token into scheduled mark and retry inserts,
  skips expired work, and still records no orders/fills/PnL.
- The review-only SQL schema's BEFORE INSERT triggers check the
  **current matching non-expired owner/anchor lease token** for BOTH
  scheduled source marks and automatic attempt history. A row-level
  `FOR SHARE` lock holds the lease stable until the evidence INSERT
  transaction commits; an old replica cannot alter a later worker's
  retry cooldown. A manual owner-triggered follow-up retains its
  separate authenticated HMAC path, without a cron token.
- **Regression that was caught and fixed:** while assembling this SQL
  review draft, a string replacement containing the literal SQL regex
  ending `$'` was interpreted as JavaScript's special replacement
  sequence, truncating an attempts CHECK and duplicating SQL after
  `COMMIT`. Repaired using explicit string slicing and mandatory
  single BEGIN/COMMIT checks. The current **10/10** SQL source-boundary
  checks and **6/6** integrated lease/server/SQL source-contract checks
  passed in V8; not an executed PostgreSQL migration or an SSR test.
- **Mandatory before schema approval:** on isolated throwaway Charts-only
  PostgreSQL, execute the whole reviewed SQL in a rolled-back transaction,
  test `anon`/`authenticated` role denial, service-role grant scope,
  two independent SQL sessions racing `claim_due_v176` for the same
  owner+anchor, expired-lease reclaim, old-token mark/attempt rejection,
  `FOR SHARE` blocking across concurrent transaction boundaries,
  manual mark with NULL lease, 1/6/24 exact close constraints, and
  evidence append-only UPDATE/DELETE rejection.
- Operational monitoring still required: lease expiration/timeout ratio,
  per-market source requests, due-queue fairness, source rights, database
  storage growth, central job dispatch, retries, stale-write errors and
  owner revocation. **No scheduler deployed, no schema applied to LABS2,
  no keys set, no production credentials changed.**

## Executed alternative CI on free Render SSR QA — 2026-11-14

**GitHub Actions remains blocked with `startup_failure`, but real complete
source validation was executed by Render directly against branch
`feature/charts-v168-decision-protocol-20261114`.**

Isolated, non-production QA service:
- Name `veto-charts-v176-decision-memory-qa`
- Render ID `srv-dbsacvl6e07s739a0sog`
- URL `https://veto-charts-v176-decision-memory-qa.onrender.com`
- Pricing `free`, Frankfurt, only one server, auto-deploy OFF.
- No NowPayments/merchant key, no Supabase service-role key, no owner data
  migration, no Cron secret, no Paper/Live orders. V172/V175/V176 memory
  write, scheduled capture, and research QA flags remain explicitly OFF.
- Only the isolated Charts LABS2 **publishable** key (public by design)
  and exact Charts URL are configured for public identity/health; no
  institutional project fallback. Existing production unchanged.

Build gate:
```sh
npm ci --no-audit --no-fund
node scripts/generate-route-tree.mjs
node --experimental-strip-types --test tests/veto-charts-v168-*.test.mjs \
  tests/veto-charts-v169-*.test.mjs tests/veto-charts-v170-*.test.mjs \
  tests/veto-charts-v171-*.test.mjs tests/veto-charts-v172-*.test.mjs \
  tests/veto-charts-v173-*.test.mjs tests/veto-charts-v174-*.test.mjs \
  tests/veto-charts-v175-*.test.mjs tests/veto-charts-v176-*.test.mjs
npm run typecheck:charts
npm run typecheck
npx vite build
```
- First deployed build `dep-dbsad0d6e07s739a0tp0`: **198/198 actual
  Node tests passed**, revealed 12 full Charts TS4111 errors on V176 lease
  index signatures, corrected at commit `143e08e`.
- Second deployed build `dep-dbsadl3bc2fs73b1q4jg`: 198/198 Node,
  Charts typecheck passed; full TS found SSR route narrowing TS4111/TS2339
  errors, corrected at commits `5c8bad8` and `443b8d0`.
- Third deployed build `dep-dbsaen6c6qcc738kvfa0`, commit
  `443b8d0`: **198/198 actual Node tests, Charts typecheck, full
  TypeScript, production Vite client and SSR build all PASS**. Render
  deployed and marked status `live` with Nitro listening on port 10000.
- A subsequent QA-only environment redeploy to supply the public Charts
  publishable key was triggered; independently confirm that rollout's
  `live` state and health before production decisions.

**Remaining release limitations:** passing source and SSR build is NOT
PostgreSQL execution of the V176 draft, two-owner authenticated browser
QA, fully authorized payments, external Hyperliquid provider data
licensing, or an active prospective scheduler. The V176 SQL proposal is
still **NOT APPLIED** and the automatic memory pipeline is intentionally
disabled. This build must not be merged or switched to the consumer
production domain without central release-manager reconciliation.

## 2026-11-14 real Nitro HTTP and disposable PG-WASM acceptance

The separate FREE Render service `veto-charts-v176-http-boundary-qa`,
ID `srv-dbsb1iafngtc73c7u2sg`, runs a strict build command directly
against the GitHub branch (autoDeploy OFF). It contains only the Charts
**public** publishable Auth key, no server-role/merchant/HMAC secrets,
and has ALL source, memory, payment and Cron write/automation flags OFF.

`scripts/veto-charts-v176-ssr-http-smoke.mjs` starts the **actual built
Nitro SSR** in a localhost child process with a synthetic Auth public
key, NO real bearer or secret. **7/7 real HTTP route checks passed**:
Charts-only no-trade health 200, anonymous GET memory 401, unauthenticated
POST research 401, unauthenticated POST follow-up 401, internal Cron
POST 404 while OFF, real chart HTML 200, real account HTML 200.
API responses must be JSON, bounded, no-store and must NOT redirect;
only public HTML can follow same-origin canonical redirects. Early
test failures were TEST-HARNESS issues (HTML redirect disabled and the
50KB JSON size limit erroneously applied to full HTML), both fixed.
No account was created or traded; an unauthenticated HTTP pass does NOT
prove logged-in session or account A/B isolation.

**First real disposable PostgreSQL execution of the REVIEW-ONLY SQL**
was run with `@electric-sql/pglite@0.5.16` (PostgreSQL compiled to
WebAssembly), `scripts/veto-charts-v176-pglite-postgres-qa.mjs`.
Opted-in ONLY on the isolated Render QA build by
`VETO_CHARTS_V176_PG_WASM_QA=true`. The package is installed in
transient build node_modules with `--no-save --no-package-lock`;
it is NOT a runtime/product dependency. Real PostgreSQL DDL + DML
**15/15 checks passed** on synthetic records:
- All four expected tables created with RLS on; real role grants deny
  `anon` and `authenticated` direct SELECT and restrict service_role
  marks INSERT and operational lease UPDATE.
- Two private queue SQL functions compile and empty queue claims nothing.
- One synthetic owner+anchor becomes due; a first claim receives a DB
  UUID lease, a second claim returns **no duplicate while active**.
- Wrong lease token is rejected by the actual BEFORE INSERT trigger;
  correct token and 1-closed-4h price observation persist.
- False 6th-horizon timestamp is refused, app-immutable price UPDATE/
  DELETE are refused, and changing role to `anon` denies owner SELECT.
- All QA rows and roles exist solely in disposable WASM memory and are
  discarded; no LABS2, external Postgres, account, exchange, payment
  or scheduler is contacted.

The first synthetic SQL fixture reused a prepared parameter in both
BIGINT and floating timestamp contexts, producing a test-only type
inference error; the fixture was corrected and retested. **This test
does not certify true 2-PG-session concurrency, transaction-lock
interleavings, actual Supabase service_role/RLS, database migrations,
commercial forward statistics or a real Cron scheduler.** It validates
PostgreSQL parsing and deterministic DDL/DML for this schema far beyond
source regex tests.

Build check on Render uses **Node 24.22.1**, as reported by the
environment; previous local standalone Node22 checks are separate.
Real main service QA previously passed **198/198 Node tests, Charts and
full TS typecheck, and complete Vite/Nitro build**. CI remains
unavailable due to repository-wide pre-job startup_failure, but it
is no longer the only route to inspectable QA evidence.

**Release permission remains NO** pending native Supabase isolated
A/B session and true multi-session PostgreSQL concurrency acceptance,
a centrally managed production scheduler, source licensing and
coordinated merge with parallel PR #805. No live Render or LABS2 data
have been modified; these two dedicated QA Render web services use
the FREE plan and autoDeploy OFF.
