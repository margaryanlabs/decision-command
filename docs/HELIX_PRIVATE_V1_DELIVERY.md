# VETO HELIX PRIVATE / V1 — Isolated delivery charter
Date: 2026-11-15
Branch: `feat/helix-private-bot-collection-v1-20261115`
Base: `feat/veto-charts-v191-terminal-density-and-paper-brand-20261115`
Status: **RESEARCH + UI PREVIEW; NOT PRODUCTION / NOT FOR SALE**

## Product contract
HELIX PRIVATE is one premium, independently verifiable trading research product,
not a cosmetic rename of the existing VETO_GUARDED Paper protocol.

- Standard VETO bot collection: Velocity, Range Break, Mean Return, Guarded Fusion.
  They keep their existing server Paper provenance and their actual history.
- HELIX: a separate adaptive candidate evaluator using prior closed 1d/4h bars,
  deterministic regime classification, potential long/short **candidates**,
  spread/depth/funding/cost checks, position risk sizing and a reasoned WAIT.
- HELIX has no independently proven edge, authorizes no paper fill, sends no order.
- $149/month is **proposed** total membership (including Pro); $129/month for first
  100 Founding Members for first 12 uninterrupted months is a **proposal**.
- First-year cap: **500 unique paid people, not 500 concurrent sessions**.
  Neither sold seats nor remaining seats may be invented. The trial-first cohort
  of 50 is a planned subgroup of the same cap, not an additional 50.

## Visual direction — immutable for this delivery
Carbon #0c0d0f; panels #151619; oxblood #632b32 / #934b4d; steel #a3a4ab;
warm white #f4f3f1. No purple, neon, orange, gold or fake profitable charts.
Use restrained typescale, usable mobile hierarchy, real disclosure text.
HELIX gets a distinct editorial hero and double-helix line motif.
Bot Collection is embedded above the existing Paper Bot: do not replace it.

## Delivered in this isolated branch
1. `src/domain/veto-helix-research.ts`: deterministic point-in-time
   research-only evaluator, risk and cost veto, long/short research candidates.
2. `src/domain/veto-helix-catalog.ts`: unique HELIX identity, proposed
   membership, venue connector readiness with all order routing blocked.
3. `src/domain/veto-helix-history.ts`: deterministic replay of separately recorded
   HELIX paper receipts (candidate/entry/mark/funding/close). Rejects duplicate,
   future, out-of-order, cross-run or partially unreconciled events; does NOT
   claim independent source attestation or actual exchange execution.
4. `src/components/charts/veto-helix-collection.tsx` and CSS: premium
   research collection, HELIX detail view, capacity proposal, venue states.
5. `src/components/charts/veto-charts-account.tsx`: minimal account insert
   in existing Bots tab with actual Paper Bot and journal left unchanged.
6. `tests/veto-helix-private-v1.test.mjs`: negative/positive safety gates;
   npm script `test:helix`, build precheck.

## P2 preliminary implementation (Nov 15, separate commits)
- `src/domain/veto-helix-paper-simulator.ts`: deterministic one-position
  forward Paper LONG/SHORT state transitions, observed adverse book execution,
  hard 0.25% per-decision risk cap, portfolio drawdown halt, protective
  exits on price gaps and operator-halt, stale quote refusal, identical 4H
  evidence anti-reentry, separate explicit modeled funding settlement.
  This is a **simulator**, not an exchange / margin engine.
- `src/domain/veto-helix-binance-feed.ts`: read-only Binance USDⓈ-M
  open REST data adapter; 1D/4H closed bars, real depth timestamps, published
  last funding-rate proxy and modeled cost assumptions; geo-block/rate-limit
  failures fail closed. Never claims futures account connectivity.
- `supabase/functions/veto-helix-paper-worker/index.ts`: separate
  operator-only *disabled-by-default* prospective runner with Charts project
  pin, a private scheduler token and planned atomic compare-and-swap RPCs.
  Not scheduled/deployed. Does not invoke the current spot-only Paper worker.
- `docs/HELIX_PAPER_STORAGE_SQL_PROPOSAL.sql`: **review-only SQL** for
  owner-scoped Charts-only events + server-only CAS and hash chain. It is
  deliberately NOT placed in a migrations folder or applied to any DB.
- `tests/veto-helix-paper-runner-v2.test.mjs`: point-in-time Binance fixture,
  stale sources, SHORT/stop/funding, risk, reentry and project-isolation checks.
- Supabase read-only verification: Charts project `zomtqhwbkzvgbaxfzxvs`
  has existing Paper and billing tables, but no `vc_helix%` tables yet.
- **Unverified**: CI on this PR currently reports GitHub Actions
  `startup_failure`, not a passing Node/TS/build. No UX browser QA or
  independent strategy backtest has been executed.

### Necessary before the P2 engine is real
1. Independently review `docs/HELIX_PAPER_STORAGE_SQL_PROPOSAL.sql`,
   including integration of an atomic settled funding ledger, SQL risks,
   source timestamps and user access; generate a proper migration via CLI.
2. Apply and QA on the separate Charts QA database only, with two-owner
   isolation and restart/replay tests; do NOT touch the production Charts DB.
3. Enable a secure private scheduler, worker health alerts, paper pilot
   provisioning and outage recovery only after QA. Test API/clock/fee
   semantics, funding completeness and portfolio limits.
4. Design the actual autonomous HELIX operator dashboard; currently the
   collection is research-only and shows no invented performance history.
5. 6-month independent forward proof is still in the future. No claim of
   realized/live profitability is permitted.

## QA deployment record / 2026-11-15 (verified)
- Isolated QA project: `veto-charts-release-qa` /
  `gwkuwnjwlquolcnwlxug`; distinct from production Charts
  `zomtqhwbkzvgbaxfzxvs` and institutional Intelligence.
- Sixteen installed **QA-only** migrations as of the QA snapshot (other active development may add more):
  1. `20261115115126_helix_paper_qa_owner_rls_receipt_v1`:
     owner-scoped runs/ticks, service-role-only atomic receipt and hash chain;
     mirrored at `review/helix/qa-migration-20261115115126.sql`
  2. `20261115124105_helix_paper_qa_financial_invariants_v2`:
     financial double-entry checks for OPEN/CLOSE, no capital mutation on
     WAIT/MARK/HALT, anti-reentry; mirrored at
     `review/helix/qa-financial-invariants-v2-20261115124105.sql`
  3. `20261115124859_helix_paper_qa_operator_pilot_gate_v3`:
     disabled-by-default operator-invited pilot, 12-run QA cap,
     verified user and owner scopes, service-only risk halt with
     separate owner-visible operator audit;
     source `review/helix/qa-operator-pilot-v3.sql`
  4. `20261115130109_helix_paper_qa_worker_admission_v4`:
     both worker run selection and every new Paper OPEN require a consumed
     owner-bound invite AND operator gate enabled. Existing open Paper
     positions remain eligible for protective monitoring after shutdown;
     source `review/helix/qa-worker-admission-v4.sql`
  5. `20261115132855_helix_paper_qa_atomic_modeled_funding_v5`:
     owner-scoped historical modeled funding, one event per run/settlement,
     atomic signed LONG/SHORT cashflow, shared Paper receipt sequence and
     hash-chain; source `review/helix/qa-funding-ledger-v5.sql`
  6. `20261115134355_helix_paper_qa_funding_idempotence_v6`:
     later public source captures of the same economic event deduplicate by
     immutable funding timestamp/rate/mark, preserving the original digest;
     source `review/helix/qa-funding-idempotence-v6.sql`
  7. `20261115143550_helix_paper_qa_chain_integrity_v7`:
     read-only service-role verifier recalculates SHA-256 chains across
     ordinary Paper and modeled funding ticks, checks funding math,
     event chronology and both run/funding head counts;
     source `review/helix/qa-chain-integrity-v7.sql`
  8. `20261115143802_helix_paper_qa_run_head_audit_v8`:
     detects unreceipted current balance/status mutation, allowing only
     owner-linked and audited operator RISK_HALT after the latest tick;
     source `review/helix/qa-chain-run-head-v8.sql`
  9. `20261115152211_helix_paper_qa_owner_risk_drafts_v9`:
     owner-scoped HELIX risk drafts with three profile-specific ceilings,
     strictly `DRAFT` and `server_enforced=false` enforced at SQL level,
     no Paper permission or automatic worker integration;
     source `review/helix/qa-risk-drafts-v9.sql`
  10. `20261115154910_helix_paper_qa_bound_risk_mandate_v10`:
      service-role-only run creation copies the owner's DRAFT into a
      **non-updatable, owner-read-only Paper risk snapshot** in the same
      database transaction; OPEN is independently vetoed by SQL for
      wrong symbol/side, excessive risk/exposure, drawdown and daily
      entry cap. The authorized worker queue requires a bound snapshot,
      while OPEN protective positions survive missing snapshots.
      Source `review/helix/qa-bound-risk-mandate-v10.sql`
  11. `20261115160058_helix_paper_qa_server_risk_draft_timestamp_v11`:
      server-owned `last_edited_at` ignores forged owner/client timestamps;
      source `review/helix/qa-risk-draft-stamp-v11.sql`
  12. `20261115230312_helix_paper_qa_risk_accounting_head_v12`:
      parallel QA accounting-head/UTC rollovers;
      source `review/helix/qa-risk-accounting-head-v12.sql`
  13. `20261115230343_helix_qa_null_safe_paper_protocol_and_hash_v12`:
      nullable event/sequence protocol checks and independent verifier;
      source `review/helix/qa-null-safe-protocol-v12.sql`
  14. `20261115230505_helix_paper_qa_open_equity_day_and_peak_v13`:
      parallel risk accounting correction distinguishing modeled open
      equity vs cash, updating the Paper commit RPC; source
      `review/helix/qa-risk-accounting-open-equity-v13.sql`
  15. `20261115230750_helix_qa_independent_tick_insert_protocol_v14`:
      **independent BEFORE INSERT table trigger**, rejects missing
      protocol, event action, owner/run/symbol, state sequence, market clock;
      persists across concurrent CREATE OR REPLACE of commit RPC; source
      `review/helix/qa-independent-tick-protocol-trigger-v14.sql`
  16. `20261115230858_helix_paper_qa_exact_tick_replay_v14`:
      parallel exact tick replay/idempotence commit RPC enhancement;
      source `review/helix/qa-exact-paper-idempotence-v14.sql`
  None is in the production autodeploy migration folder.
- **Actual transaction QA proof (all rolled back)**:
  - Two independent synthesized user identities each saw only their own
    run and tick; a third identity saw neither; anonymous access blocked
  - CAS first WAIT was recorded, replay recognized as DUPLICATE,
    cross-owner state substitution rejected, hash continuity checked
  - Full SQL journal `WAIT → OPEN → CLOSE` was recorded/reconciled
    with actual Postgres calculation, sequence=3, coherent account cash
    and hash chain. Test is reproducible in
    `review/helix/qa-transactional-smoke.sql`
  - Disabled QA pilot gate rejected enrollment; a temporary, invite-approved
    Paper run was created, duplicate enrollment blocked, service halt and
    one append-only operator intervention confirmed. Repeating halt was
    idempotent. Test in `review/helix/qa-pilot-operator-smoke.sql`
  - New V4 rollback-only test proved disabled gate bars both queue selection
    and direct RPC Paper OPEN, enabled+invited RUNNING appears in queue,
    and disabled gate still retains an OPEN or RISK_HALTED position until
    it is flat. Source `review/helix/qa-worker-admission-smoke-v4.sql`
  - Full synthetic WAIT→OPEN→CLOSE integration fixture was rerun successfully
    against the new admission gate using a rolled-back consumed invite
  - V5/v6 LONG funding synthetic QA: modeled cash 10000 → 9999.98 →
    10000.02, duplicate rejection, re-capture from different digest,
    identical shared ordinal/hash chain after later market MARK, and
    two-owner funding RLS all PASS; see
    `review/helix/qa-funding-transactional-smoke-v5.sql`
  - V5/v6 SHORT funding synthetic QA: positive rate credits SHORT;
    negative rate debits SHORT; mature timestamp and Regular rate required,
    duplicate after unrelated later settlement still idempotent; see
    `review/helix/qa-funding-short-negative-v5.sql`
  - V7/v8 independent run replay: two funding events plus a normal
    market tick passed `CHAIN_VERIFIED`. Edited payload with unchanged
    digest returned `BROKEN_HASH_OR_PROTOCOL` at ordinal 3; unreceipted
    status mutation returned `UNLOGGED_RUN_STATE_MUTATION`. An audited
    service-role operator RISK_HALT was correctly accepted by the verifier.
    Both QA fixtures end in ROLLBACK:
    `review/helix/qa-funding-transactional-smoke-v5.sql` and
    `review/helix/qa-chain-operator-smoke-v8.sql`
  - After rollback: **0 QA Auth users, 0 runs, 0 ticks, 0 invites,
    0 operator actions**, pilot enrollment gate still disabled
  - Authenticated/anonymous cannot call service-only commit, pilot
    start, or operator halt functions
- Supabase security advisors show INFO-only RLS enabled without a
  client-facing policy on the 2 intentionally service-only control tables.
  This is expected: both tables have revoked anon/auth privileges.
- Production Charts remains unchanged: zero `vc_helix%` tables.
- QA Edge function `veto-helix-paper-worker-qa`, version **9**, deployed and
  reported `ACTIVE` by Supabase. A real external GET smoke call returned
  HTTP **405 METHOD_NOT_ALLOWED** from the QA function; its runtime loaded,
  but this does not test a scheduled POST or Binance fetch.
  The handler is pinned to QA and has `HELIX_PAPER_ENABLED` fail-closed.
  The new server code reconciles settled public funding FIRST via
  `vc_helix_paper_funding_commit`, reloads authoritative state after
  each settlement, THEN fetches a fresh book snapshot. In case of
  funding outage/conflict it marks `FUNDING_UNRECONCILED`, sends
  service-role-only operator RISK_HALT, and preserves the protective
  PAPER close path. This end-to-end POST has **not** been exercised in QA.
  Source disappearance triggers a service-role-only RISK_HALT audit
  and preserves protective exit eligibility on the next healthy quote.
  A second, hard-coded release gate, `HELIX_FUNDING_LEDGER_VERIFIED=false`,
  prevents any NEW perpetual Paper OPEN from posting to the database:
  it records an explicit `FUNDING_LEDGER_NOT_READY` WAIT instead.
  No scheduler, token or pilot-run enablement was configured.
  The hosted *function* is active; **Paper processing remains OFF**.
- `src/components/charts/veto-helix-command-center.tsx` and CSS:
  authenticated Charts owner-only reads; premium research status,
  real journal and position when available, and an operator risk
  intervention timeline using new QA RLS table, a separate owner-scoped
  historical funding ledger with mark/rate/cashflow and truncated SHA proof,
  and a prominent `FUNDING / UNRECONCILED` badge. Never invent PnL.
- `scripts/package-veto-helix-qa-edge.mjs`: reproducible QA bundle,
  source checksums and QA project pin. Static regression tests now cover
  HELIX protocol/Paper, presentation, QA ledger, pilot safety, source
  outage, funding source, funding staging, atomic ledger, recovery,
  cryptographic receipt consistency, configurable risk controls and
  owner-draft/immutable-snapshot security (v1-v14).
  Two concrete frontend/source defects were repaired: unsafe dotted
  access to JSON index-signature properties under strict TypeScript flags,
  and an incorrectly double-escaped funding event-ID digit matcher.
- **Not verified**: GitHub Actions/Node typecheck/build is still blocked,
  browser/mobile visual QA and independently profitable returns are not proved.

## Outstanding quality gates after QA installation
1. QA has zero persistent Auth users. The two-owner **RLS tests passed**
   with rolled-back identities; the first real consenting QA pilot
   still needs a proper Auth login and operator approval.
2. No scheduled POST or end-to-end live-source Paper trade yet:
   capture Binance quotes, evaluate strategy, submit and reconcile
   actual QA Edge→RPC events, restart/retry, and alert on source outage.
3. The public funding source reads historical Binance settlement events
   with strict timestamp, rate, backfill and pagination checks; it DOES
   NOT prove the completeness of the settlement schedule.
   The isolated Paper funding DB now commits individual modeled cashflows
   atomically and detects duplicates. The QA Worker is wired to reconcile
   these before reading the next live book, but this actual hosted
   worker→Binance→RPC POST loop remains UNTESTED and DISABLED.
   No persistent funding PnL is recorded yet (all samples rolled back).
   `HELIX_FUNDING_LEDGER_VERIFIED=false` stays hard-coded until a separate
   complete-schedule and outage-recovery proof and independent risk review.
   Manual fallback for greater-than-four-hour delayed settlement is not
   complete; failure stops admission and requires operator review.
4. Paper accounting is simplified 1x linear PnL, not a full exchange
   margin/liquidation/partial-fill emulator. These limit its claims.
5. Membership, $149 price, founder offer, actual server HELIX
   entitlements, checkout and first-year 500 unique paid seats are
   NOT implemented. The exclusive UI is a research preview only.
6. GitHub Actions startup and Vercel build-rate limit prevent CI claims;
   the PR stays Draft, isolated from current production and concurrent work.
7. No paid HELIX access, live trading, exchange API keys, or user money
   may be enabled until separate audited release gates pass.

## Risk Mandate V1 and Render Labs truth (2026-11-15)
- Live web host is **Render Labs** (`labsmargaryan@gmail.com`).
  Production-like service `veto-charts-live` last successfully deployed
  **V190** (`ae8af9f2b96d5c1312aa348df656500392744882`).
  A subsequent V191 deploy `dep-dbsnm03ncjis73febo00` was cancelled
  due to **Render workspace build pipeline minutes exhausted**, NOT a
  proven TypeScript compilation error.
  Render QA service `veto-charts-v183-unified-qa` has a successful
  V191-related deployment `8a2b6cb5b689013b6e6fafe3c1849a30768e28b6`.
  No HELIX draft branch has been deployed to the live Render service.
- Render `Starter` compute at $7 per service is separate from Render
  workspace build pipeline quotas; upgrading service compute alone does
  NOT automatically fix exhausted build minutes. Diagnose workspace
  `tea-dbo5kojm8hqs73fkdqv0` / Build Pipeline before release.
  Vercel is **not** a release dependency for this project.
- `src/domain/veto-helix-risk-mandate.ts`: three configurable Paper risk
  envelopes with unoverrideable hard ceilings (0.25% modeled risk/trade,
  1.5% daily stop, 6% peak DD, 25% exposure, 1x leverage). Modes:
  Capital Guard (0.05% / 0.5% daily / 5% exposure);
  Balanced (0.10% / 1.0% daily / 12% exposure);
  Dynamic (0.25% / 1.5% daily / 25% exposure).
  Other mode limits include max entries/day, max holding hours, spread
  and minimum book depth. Budget math includes hypothetical 20bp
  round-trip fee/slippage; slippage gaps can exceed the estimate.
- `src/components/charts/veto-helix-risk-mandate.tsx` + CSS:
  a private HELIX profile control/interactive scenario in the Bot Collection.
  Users can adjust position risk, daily loss, exposure, approved coins
  and direction; capital/stop are illustrative local-only inputs.
  The authenticated owner can now **save/load an RLS-scoped DRAFT** if
  the HELIX table is available. The browser checks the confirmed
  `DRAFT/server_enforced=false` response and reports true error states.
  An account draft does NOT enable execution or overwrite a prior run.
- QA-only mode draft table `vc_helix_paper_risk_drafts` is installed,
  with authenticated owner-read/insert/update and per-profile SQL
  constraints; anon cannot read. Two-owner rollback-only QA accepted,
  denied cross-owner attempts, denied risk-cap breach, duplicate asset
  and any `server_enforced=true` flip. All QA risk drafts/users
  rolled back. Source `review/helix/qa-risk-drafts-smoke-v9.sql`.
- **Verified QA-only V10 binding**:
  - Missing owner risk draft blocks operator-only pilot admission
  - Snapshot copies mode, limits, allowed symbols and direction atomically
    when an approved pilot run is created
  - Editing a later DRAFT cannot alter its earlier run snapshot
  - Authenticated other owner cannot read, insert or update snapshots
  - Forged OPEN with a wider stop (above owner but below global cap) and
    forged opposite-direction OPEN both fail before receiving any tick
  - Existing WAIT→OPEN→CLOSE, admission, operator halt and two-owner
    draft fixtures were replayed successfully after V10/V11; every
    test ended in ROLLBACK and left zero Auth users/runs/settings
  - Source evidence:
    `review/helix/qa-bound-risk-mandate-smoke-v10.sql`,
    `review/helix/qa-transactional-smoke.sql`
- `src/domain/veto-helix-runtime-risk.ts` parses only owner/run
  matched service-read snapshots; `advanceHelixPaper` now uses
  per-owner limits for modeled position sizing, tighter daily and peak
  drawdown stops, maximum holding, spread, depth and side filtering.
  QA Edge V9 loads the snapshot for each authorized run; if missing or
  corrupt, it service-halts the run and preserves a protective Paper
  exit path. No client draft can directly authorize OPEN.
- **Still blocked**: QA has zero persistent approved users, so
  authenticated browser save/reload was NOT exercised in a live browser;
  only actual PostgreSQL/RLS transaction fixtures were tested.
  Model sizing and protective-exit regression tests v13-v17 are authored
  but have NOT run in Node
  CI, and actual hosted POST Binance→funding→Paper remains untested
  and disabled. The `HELIX_FUNDING_LEDGER_VERIFIED=false` hard gate
  still prevents new Paper entries. No live orders.

## QA reliability hardening / after Risk Mandate v11 — 2026-11-15
- **Actual bug fixed:** the RU and EN `unsaved` Risk Mandate translation
  lines lost a comma before `invalid` after the previous copy edit.
  This would prevent TSX parsing. Corrected in
  `src/components/charts/veto-helix-risk-mandate.tsx`.
  Full TypeScript build is still NOT proven; fixing a syntax error
  does not imply successful project compilation.
- **Actual protection bug fixed:** `quoteOk` previously checked entry
  spread/depth before every Paper tick, blocking even protective exits
  when the observed market was thin or the spread widened.
  The simulator now validates timestamp/quote integrity for ALL ticks,
  but applies spread/depth veto to NEW entry only. Existing virtual
  positions can be protectively closed at observed adverse prices
  (modeled fill, not exchange execution proof), including stressed books.
  Stale or malformed quotes are still rejected. V13 and V15 regression
  tests assert the distinction; tests are authored, not yet executed
  by the independent Node CI runner.
- **Actual QA PostgreSQL owner upsert proof:** new
  `review/helix/qa-risk-draft-auth-upsert-v11.sql` ran with
  `SET LOCAL ROLE authenticated` and owner JWT claim. Both INSERT
  and ON CONFLICT UPDATE passed RLS for the owner; forged future
  last_edited_at was replaced by the server timestamp. Cross-owner
  upsert was rejected, and a second authenticated owner saw no rows.
  The transaction ended in ROLLBACK. No persistent QA Auth accounts
  or drafts were created.
- QA Edge `veto-helix-paper-worker-qa` **V6** deployed with current
  protected-exit simulator; Supabase reports ACTIVE. Nonmutating GET
  smoke returned expected HTTP 405. No POST, no scheduler and no
  paper admissions activated. `HELIX_FUNDING_LEDGER_VERIFIED=false`
  remains a hard-coded new-entry blockade.
- `npm run test:helix` now registers v15 (safe-exit, owner upsert,
  TSX literal comma contracts), but **Node/React build still unverified**.
  Main Render Labs host, Supabase production and real orders untouched.

## Executed QA TypeScript / live public source outcome — 2026-11-15
- Existing GitHub Actions runs on HELIX commits still fail at
  `startup_failure` without executing Node jobs, and legacy Vercel
  check hits a build-rate limit. **Render Labs is the intended host;
  Vercel is NOT a HELIX release dependency.**
- To establish more than static SQL/text assertions, deployed a
  **pure Deno/TypeScript QA selftest** importing the actual HELIX domain
  modules: research policy, paper simulator, risk presets/snapshots,
  funding staging and Binance market/funding readers. Source:
  `review/helix/qa-runtime-selftest/index.ts`.
- **EXECUTED result: 22 / 22 PASS** on Supabase Charts RELEASE QA
  `veto-helix-runtime-selftest-qa` version 4, by live HTTP GET.
  Cases include risk modes, fake identity/leverage, position-size limits,
  direction filter, stressed-book protective closes and stale-source
  refusal, modeled funding debit/credit, duplicate/stale settlement,
  closed-bar safety buffers, millisecond-offset historical funding, bad
  `rateType`, and rejected 100-row truncated funding history.
  One initial fixture incorrectly expected exactly 74 four-hour bars
  at a boundary (actual 73 after a conservative 1500ms safety buffer);
  updated the **test**, not the source policy. It then passed 22/22.
  The QA selftest is **now JWT-protected, v5**, to prevent unattended
  public execution. This is runtime unit coverage, NOT a full
  `npm run test:helix`, React TSX build or browser E2E.
- **LIVE public Binance network smoke from the actual Supabase QA
  environment** was performed as a separate one-time read-only GET:
  `veto-helix-public-source-smoke-qa` v1, source
  `review/helix/qa-public-binance-source-smoke/index.ts`.
  Both Binance USDⓈ-M market book/candles and settled funding history
  returned **HTTP 451** (`PUBLIC_SOURCE_HTTP_451`,
  `PUBLIC_FUNDING_HTTP_451`). No account keys, orders, DB activity,
  user data or scheduler. This is an **active release blocker** for
  direct Binance Futures market sourcing from this QA environment.
  It does NOT establish the Render Labs or user-region result.
  Do not evade regional/terms restrictions with uncontrolled proxies;
  use an appropriately authorized data provider or verify eligible
  intended hosting/market-data arrangement before re-enabling Paper.
  The one-shot probe was replaced with inert HTTP 410,
  JWT-protected QA version 2:
  `review/helix/qa-public-binance-source-smoke/disabled.ts`.
- HELIX QA Paper Worker **V9 deployed** with explicit provider
  restriction classification and service-role risk-halt reason
  `HELIX_QA_MARKET_SOURCE_RESTRICTED_451` or
  `HELIX_QA_FUNDING_SOURCE_RESTRICTED_451`, rather than silently
  inferring zero market data or settled funding. No new OPEN authority.
  `HELIX_FUNDING_LEDGER_VERIFIED=false` stays hard-coded.
  No worker POST run has been performed and no pilot/scheduler enabled.
- Added test contracts v16, v17 and v18 to `npm run test:helix`
  (20 registered test files, still **NOT Node CI green**).
  Source restrictions must be resolved before any integration pilot.

## Model fill honesty, venue boundaries and QA runtime V8 — 2026-11-16
- **Corrected a material execution-model defect:** a Paper LONG close
  could previously be recorded in full even when the top-20 observed
  bid-side book contained only $1 and the virtual position was $100;
  the same problem affected SHORT closes on insufficient ask-side depth.
  This is not credible simulated execution.
- `src/domain/veto-helix-paper-simulator.ts` now checks
  `requiredExitNotionalUsd=(LONG?bid:ask)*position.quantity` against
  the relevant aggregate **bid depth for LONG** or **ask depth for
  SHORT**, after source freshness checks. If the observed aggregate
  side depth is *insufficient*, it returns
  `BLOCKED / RISK_HALT / PROTECTIVE_EXIT_UNFILLABLE_DEPTH`,
  leaves the virtual position unchanged, reports NO fill and does
  not increase realized PnL. **The book-depth test is only a
  necessary, not a sufficient, condition for actual execution**;
  sufficient total depth does not establish price-level VWAP, real
  order matching, exact fees or a guaranteed exit.
- The QA worker handles this state via service-role, owner-visible
  `vc_helix_paper_qa_operator_halt` and reason
  `HELIX_QA_PROTECTIVE_EXIT_UNFILLABLE_DEPTH`. The position remains
  open and eligible for a subsequent protective Paper exit after
  a trusted quote with enough book-side depth; risk halt remains
  latched. No live order or phantom fill is ever sent.
- **EXECUTED pure TypeScript QA: 26 / 26 PASS** in Supabase release QA.
  New cases require side-specific bid/ask capacity for LONG/SHORT,
  reject any $1-book phantom fill, permit a modeled protective
  exit under wide spread with covered observed book, then show
  recovery from RISK_HALTED after book depth returns.
  `veto-helix-runtime-selftest-qa` was executed at v7
  and returned `{"total":26,"passed":26,"failures":[],"result":"PASS"}`.
  After testing it was redeployed as **JWT-protected v8**.
- **QA Paper Worker v8 ACTIVE but all Paper processing stays disabled**:
  private scheduler gate OFF, no funding-ledger admission authority,
  no approved users. No integration POST and no live-money trading.
- Current VETO Charts venue capabilities in
  `src/domain/chart-venue-capabilities.ts` distinguish
  `HYPERLIQUID`, `BINANCE_SPOT` and `BINANCE_USDM`.
  The availability of Hyperliquid chart data cannot supply the
  Binance USDⓈ-M book/funding evidence for this specific HELIX
  modeled contract; venue cross-substitution is prohibited.
  Any Hyperliquid HELIX strategy would need a distinct instrument,
  pricing and funding model with separate verified source receipts.
- Registered static safety regression
  `tests/veto-helix-exit-depth-v18.test.mjs`. The full
  Node/React `npm run test:helix`/TypeScript build still lacks a
  successful CI run. Binance HTTP 451 from Supabase QA is still an
  independent provider-access blocker.

## Unverified funding coverage is NOT a cash receipt — 2026-11-16
- **Corrected the funding reconciliation safety gap:** the public
  Binance rate history reader can return a non-truncated list, but
  `pageExhaustedWithoutTruncation=true` **does not prove every
  settlement on the required timeline is present**. The staging
  contract explicitly marks `fundingTimelineCompletelyVerified=false`.
  Earlier QA Worker could still attempt `vc_helix_paper_funding_commit`
  for individual observed events; missing others could distort cash.
- **QA Worker v9** now refuses ALL modeled funding cash writes until
  the staging contract provides verified complete timeline coverage.
  The `HELIX_QA_FUNDING_TIMELINE_UNVERIFIED` gate precedes its
  funding commit RPC, and records an operator-audited RISK_HALT
  with this specific cause. The underlying SQL funding function
  remains available for isolated transaction-level smoke tests only;
  it has not been promoted to a production public cash ledger.
- **Actual TypeScript QA runtime** executed
  **27 / 27 PASS** on `veto-helix-runtime-selftest-qa` v9.
  One additional test proves that both a public page containing
  a settlement and an empty page leave full coverage UNVERIFIED,
  with no database commit authority. After the test the isolated
  selftest was re-secured as `verify_jwt=true` (QA v10).
- Existing QA SQL regression fixtures were executed again:
  `review/helix/qa-funding-transactional-smoke-v5.sql`,
  `review/helix/qa-funding-short-negative-v5.sql`,
  `review/helix/qa-bound-risk-mandate-smoke-v10.sql`.
  All 3 passed with complete ROLLBACK. These prove SQL math
  and bound-risk security, NOT complete public funding coverage.
- **Owner-facing Command Center correction:** the UI formerly
  displayed a hard-coded risk value `0.25%` even if the owner
  bound `CAPITAL_GUARD` or `BALANCED` (0.05% / 0.10%).
  It now reads the immutable run-linked risk snapshot through
  authenticated owner RLS and shows actual per-run
  risk/trade, daily stop, gross exposure and mode. For missing
  snapshots it shows `NOT BOUND`, not an invented maximum.
- `npm run test:helix` now includes regression suites
  v19 (funding coverage gate) and v20 (owner-bound risk display),
  **20 test files in total**. The complete Node test job,
  TypeScript/React build and browser E2E are still NOT verified.
  Render Labs production, main domain and institutional Intelligence
  remain untouched. Paper entries are still disabled by
  `HELIX_FUNDING_LEDGER_VERIFIED=false`; Binance QA HTTP 451
  remains a separate source-access blocker.

## Concurrent QA migration compatibility / null-safe ledger security — 2026-11-16
- **Found a real fail-open protocol defect**: JSON fields absent from
  a hypothetical journal event return SQL NULL. The old comparison
  `p_event->>'mode' <> 'FORWARD_PAPER_ONLY'` does NOT reject null
  in PL/pgSQL IF, nor do `<> v_sequence` and some ownership checks.
- A null-safe QA-only RPC/verifier replacement V12 was applied, but
  another actively developing research branch later applied a V13
  accounting function to the same QA RPC and overwrote part of it.
  This was **detected by an actual adversarial SQL failure**;
  we did not revert the concurrent risk accounting upgrade.
- Installed separate table-level `BEFORE INSERT` guard
  `vc_helix_tick_protocol_insertion_v14` in Charts QA.
  It enforces event protocol/action, owner/run/symbol/source identity,
  explicit run-state ordinal, allowed status and market capture time;
  `MODELED_FUNDING` retains its historical settlement clock.
  This trigger is independent of the Paper commit RPC and remains
  in effect after other `CREATE OR REPLACE FUNCTION` migrations.
- Actual QA PostgreSQL adversarial proof
  `review/helix/qa-null-safe-adversarial-smoke-v12.sql`
  passed: **10 null/missing JSON field cases rejected**; a tampered
  event whose SHA-256 chain was recomputed was still rejected by the
  null-safe verifier, and rebuilding a valid protocol restored
  chain verification. Separately, unlogged balance edits remained
  detectable. Entire fixture ROLLBACK, zero persistent users/ticks.
- Replayed four earlier QA transaction fixtures successfully after
  the independent guard: `qa-transactional-smoke.sql`,
  `qa-chain-operator-smoke-v8.sql`,
  `qa-funding-transactional-smoke-v5.sql`, and
  `qa-bound-risk-mandate-smoke-v10.sql`; all ROLLBACK.
  Read-only metadata confirms the guard is enabled, the newer
  `HELIX_QA_RISK_ACCOUNTING_HEAD_INVALID` protection remains
  in the current commit RPC, and the independent chain verifier
  uses `IS DISTINCT FROM` protocol comparisons.
- New source-contract suite
  `tests/veto-helix-qa-protocol-trigger-v21.test.mjs`
  is registered in `npm run test:helix` (21 suites).
  These file-contract tests are **authored, not executed in Node**;
  no full TypeScript/React build or live pilot was performed.
  Binance QA HTTP 451 and funding-completeness gates still block
  new Paper admissions; no Render production or trading changes.

## v12-v14 QA risk-head and exact replay hardening — 2026-11-16
- **Fixed a server-side risk accounting loophole** in
  `vc_helix_paper_commit`: an otherwise valid non-fill `WAIT/MARK`
  could change `dayStartEquityUsd`, `highWaterUsd` or `dayUtc`
  without changing cash/position. Such mutation could corrupt the
  daily-loss and peak-drawdown risk denominators even with a valid
  SHA-chain.
- Charts QA migration `helix_paper_qa_risk_accounting_head_v12`
  introduced monotonic HWM and correct UTC-day checks. Transaction
  compatibility exposed an important distinction: during an OPEN
  position, `balanceUsd` can exceed *marked equity* following
  positive modeled funding, so the HWM must not be compared against
  raw cash while the position remains OPEN.
- Corrective QA migration `helix_paper_qa_open_equity_day_and_peak_v13`
  requires a nondecreasing HWM; when FLAT, it also cannot fall below
  cash. It rejects same-UTC-day changes to the start-of-day equity
  and enforces the actual UTC day. For a day rollover with an OPEN
  position, it independently recomputes modeled equity from previous
  balance, prior entry/side/quantity, the quoted bid/ask, 3 bps
  adverse slippage and 7 bps close fee. This validates receipt
  **consistency**, not an independently attested market quote.
- **Exact tick replay defect fixed in QA v14**:
  `helix_paper_qa_exact_tick_replay_v14` only returns
  `DUPLICATE` if original source hash, capture time, exchange time,
  event JSON and resulting Paper state all match. An alternative
  event/state/clock with the same source SHA returns
  `HELIX_SEQUENCE_CONFLICT` instead.
- An additional parallel QA safety migration has also installed a
  separate tick-insert protocol trigger for null-safe mandatory
  fields. The exact replay function and independent protocol trigger
  are separate protections, not replacements for one another.
- **EXECUTED QA SQL evidence:** both adversarial risk-head tests
  (intraday tamper, lowering HWM, false UTC day, flat/open rollover
  forgery, missing quote), and modified WAIT→OPEN→CLOSE replay
  smoke (forged event/state/exchange clock) passed. Existing chain,
  worker admission and funding-transactional SQL fixtures also
  passed. All tested data was created in BEGIN/ROLLBACK and
  **not persisted**. The current installed function was independently
  read back via `pg_get_functiondef`: exact event match, exact
  post-state match and intraday risk-reset check are present.
- Source migrations:
  `review/helix/qa-risk-accounting-head-v12.sql`,
  `review/helix/qa-risk-accounting-open-equity-v13.sql`,
  `review/helix/qa-exact-paper-idempotence-v14.sql`.
  Proof: `review/helix/qa-risk-accounting-forgery-smoke-v13.sql`
  and updated `review/helix/qa-transactional-smoke.sql`.
  Registered Node source regression `tests/veto-helix-risk-accounting-v22.test.mjs`,
  alongside the concurrently created independent tick-protocol v21
  suite. There are **22 files** in `npm run test:helix`, but
  the complete Node/React build is still **NOT independently green**.
- No Render Labs changes, pilot enablement, real-money orders or
  production migration have occurred. Public Binance USDⓈ-M
  access from the QA environment remains blocked with HTTP 451;
  no positive trading-performance results have been established.

## Non-negotiable architecture boundaries
- Never change the production domain, main, V124 SSR branch, external CI
  migrations, existing 2026-10 Memory SQL or open release candidates.
- Never mix Charts customer Auth/data with institutional Intelligence Supabase.
- HELIX UI and browser data cannot grant subscription, promotion or execution.
- Never receive/store exchange secret keys in JSX, localStorage or client RPCs.
- Existing Hyperliquid public-address observer is READ ONLY. Binance, Bybit and
  OKX order/credential integrations are NOT present.
- Paper and LIVE must be separate privileges; user-consented live order authority
  stays OFF. Paper results must never be described as real fills.
- No paywall/checkout until verified NOWPayments callback, pricing, refund,
  jurisdictional compliance and an independently audited billing authority.

## Remaining engineering stages, in dependency order
### P1 — validated source + research evidence
- Freeze protocol version, instrument universe, timeframe windows, costs,
  and test dates before reading out-of-sample returns.
- Import exchange-specific raw snapshots with source timestamps and validity
  windows; compare venues; record spread/slippage/funding/latency lineage.
- Build walk-forward and untouched OOS backtests with realistic fees, borrow,
  margin, funding, volatility, adverse selection and capacity stress.
- Require independent review and record negative outcomes; no alpha claims.

### P2 — prospective HELIX Paper state machine
- New owner-scoped tables in **Charts-only Supabase** for HELIX protocol, candidate,
  admission, execution requests, fills, position marks, outcomes and evidence chain.
- Correlation-safe capital authority; monotonic server sequence, locking,
  idempotent instructions and verified scheduler, 24/7 heartbeat, expiry, restart.
- Correct simulation of long and short positions, perpetual funding, margin,
  stop triggers, partial fills, liquidation and order-book market impact.
- Server-only kill switch, daily risk halt, order reconciliation and immutable
  comparison with baseline during six-month prospective testing.
- Do not retroactively attribute existing V140 Paper results to HELIX.

### P3 — exchange adapters (separate security review)
- Exchange capability matrix: Binance USDⓈ-M / Bybit Linear / OKX Swap /
  Hyperliquid Perp, symbols, testnet availability, API key restrictions.
- Read-only account balance and positions first, with owner auth and vault
  isolation; never expose private keys to the browser.
- Separate paper, sandbox and real connectors; require exchange testnet,
  signing/version pinning, clock synchronization, precision, minimum notional,
  fees, retry/idempotency, order/fill reconciliation, rate limits and circuit
  breakers; prove protective close on disconnect and fail-closed behavior.
- Real order activation is a separately approved, jurisdiction-appropriate stage.

### P4 — membership + 500-seat server quota
- One transactional reservation/enrollment service with a unique person
  identity policy and fraud/duplicate controls; reservation TTL; atomic,
  idempotent webhook confirm; not client-supplied seat counts.
- Access exclusively through active, verified HELIX_PRIVATE memberships.
- Real count shown publicly only after server confirmation. Waitlist consent,
  access revocation, refunds and renewal scheduling have explicit states.
- Cancellation does not destroy evidence; protective position handling and
  emergency close policy must be defined before any real trading rollout.

### P5 — HELIX Command Center and operator desk
- Private account: source freshness, strategy selections + versions,
  paused/waiting/blocked, reasons, risk heat, open trades, chronology,
  drawdown, per-venue execution state, operator changes and cost attribution.
- Dedicated user history with only recorded server events; no illustrative
  performance metrics presented as real.
- 24/7 automated checks and alerting; define realistic human support SLA,
  response ownership and escalation before selling that promise.

## Release gates
1. `npm run test:helix` and existing account/Paper tests pass.
2. `npm run typecheck` and `npm run typecheck:charts` pass.
3. Visual QA desktop (1440 / 1280), tablet, Fold/mobile 360-430, dark mode,
   keyboard focus, reduced motion, RU/EN, account refresh and navigation.
4. Cross-branch conflict review before cherry-picking anything; release manager
   compares V191 branch against newer Charts work and keeps no unrelated changes.
5. Demonstrable Paper ledger source authority + funding/liquidation correctness
   before HELIX changes from `RESEARCH_ONLY`.
6. Verified capacity, payments, legal terms, opt-in / cancellations before
   HELIX can be offered for money. No claim of six months of results until six
   months have actually elapsed.

The history replay is a pure calculation over already-supplied records, not a
server paper runner. It cannot manufacture evidence or certify a trading strategy.

No production deployment or merge is authorized by this charter.
The QA Edge function is deployed but its PAPER strategy run is DISABLED;
production has no HELIX tables, worker, scheduler, or entitlement.
