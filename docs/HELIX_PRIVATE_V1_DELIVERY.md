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
  `zomtqhwbkzvgbaxfzxvs` and separate from institutional Intelligence.
- QA migration `20261115115126_helix_paper_qa_owner_rls_receipt_v1`
  **applied successfully** via connected Supabase migration API.
  The exact QA SQL is mirrored at
  `review/helix/qa-migration-20261115115126.sql`.
  This mirror is outside the auto-production migrations directory.
- QA read-only confirmation: 2 new HELIX tables, 2 owner-read RLS policies,
  no anonymous/authenticated INSERT, no anonymous/authenticated execute on
  `vc_helix_paper_commit`, service-role execute and write allowed.
  Zero stored QA HELIX runs and zero QA ticks. Security advisors surfaced
  no new HELIX-specific findings.
- Production Charts remains unchanged: zero `vc_helix%` tables.
- QA Edge function `veto-helix-paper-worker-qa`, version 1, deployed and
  reported `ACTIVE` by Supabase. Code is pinned to QA URL and uploaded with
  its domain modules bundled; `verify_jwt=false` because it uses an own
  private scheduler token **after** a disabled-by-default environment gate.
  No scheduler, token or `HELIX_PAPER_ENABLED=true` was configured.
  Therefore the worker service is deployed, **trading/Paper processing OFF**.
- `src/components/charts/veto-helix-command-center.tsx` and CSS:
  premium read-only owner-scoped research desk, authenticated Charts RLS
  queries, evidence and empty-state handling, no fake equity/win-rate.
  The current production site has no HELIX schema and will show unavailability.
- `scripts/package-veto-helix-qa-edge.mjs`: deterministic local QA worker
  packaging with 4 files, source checksums, project pin and environment gate.
- Static test contracts: `tests/veto-helix-command-center-v3.test.mjs`
  plus paper suite; tests written, **not yet successfully executed by CI**.

## Outstanding quality gates after QA installation
1. QA has zero Auth users; mandatory independent **two-owner RLS tests**
   and a real authorized pilot operator are not yet performed.
2. No scheduled worker invocation and no end-to-end Paper open/close:
   actual source acquisition, commit RPC and restart/recovery need QA proof.
3. Funding is simulated in domain logic but independent settlement capture
   is not wired to the QA ledger; avoid claims of funding-complete results.
4. Current Paper model is 1x linear P&L and has no full margin, liquidation,
   partial-fill or cross-venue slippage dynamics. Risk math is preliminary.
5. HELIX tier is not in actual payment entitlements; the $149 preview does
   NOT permit checkout or grant bot access. No 500-seat sale logic is deployed.
6. GitHub Actions startup and Vercel build-rate limit issues prevent
   CI/typecheck success claims; resolve before making PR ready.
7. QA Edge deployment is an active hosted *function* but has no enabled
   strategy run or secrets. It has not been live-invoked for a smoke check.
8. Production deployment, exchange keys and live orders remain prohibited.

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
