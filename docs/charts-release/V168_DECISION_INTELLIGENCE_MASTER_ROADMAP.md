# VETO Charts — Decision Intelligence build plan (V168–V176)
Date: 2026-11-14. Base: V155 unified Charts RC at `86b99f0640ee2104e4d5d55d5a77e5c9c004a94e`.
**Status: ISOLATED DRAFT — NOT LIVE — NO PRODUCTION SIGNOFF.**

## Mission and first user
Professional independent intraday/swing crypto trader. One coherent journey:
**market/data freshness → personalized context → regime → falsifiable hypothesis →
challenge → risk preview → explicit paper-only proposal → owner-scoped forward
observation → separately measured outcome → decision memory.**
The tool may say NO TRADE. Neither AI nor positive backtests imply alpha or guarantee PnL.

## Critical isolation contract
- This work extends **consumer Charts**. Do not modify institutional Decision Command,
  its Supabase project, models, migrations, Memory schemas, or credentials.
- No changes to public domain, DNS, active Render, payments, entitlement or auth.
- Existing Work and release manager may be changing V155+ branches simultaneously.
  **No direct merge to main, V155, production, or the other agent's branch.**
  Rebase/cherry-pick only after comparing file-by-file and testing; do not rewrite
  already-published history.
- Preserve owner-scoped RPC/RLS and separate Charts Supabase. Do not broaden grants.
- HIP-3 and Binance observational data are **not order-authorized**. Rights to
  redistribute/stream third-party market data require legal/provider approval.
- Keep all paper results separate from synthetic illustrations, historical backtests,
  and live fills. No invented PnL or simulated revenue.
- Never reuse a research candidate as an order API payload.

## What is newly implemented in this isolated branch
1. `src/domain/veto-charts-v168-strategy-research.ts`
   - Deterministic, pure, no-I/O research-only candidates for
     `ADAPTIVE_TREND` and `CONFIRMED_BREAKOUT`, version `V168_RESEARCH_1`.
   - Same-venue/instrument receipt check, bounded staleness, UTC-aligned contiguous
     201+ daily and 60+ 4h **closed** bars. No look-ahead.
   - Conservative daily SMA200/SMA50 bullish regime gate; research trend recovery
     above EMA20 or 20-bar closed-candle breakout with ATR and volume confirmation.
   - 4h ATR14 cost-aware, hypothetical position **preview** with a 25% equity
     exposure ceiling and <=2% user risk input, excluding gaps/actual execution.
   - Fails closed with readable reason codes. Output explicitly has
     `authorizesPaperOrder:false`, `authorizesLiveOrder:false`,
     `independentEdgeValidated:false`, `modeledPnlUsd:null`.
2. `src/components/charts/veto-charts-v168-strategy-research.tsx` + scoped CSS:
   - RU/EN premium *opt-in research panel* in black/graphite with muted VETO red
     and green/amber statuses; no purple, no global theme rewrite.
   - Shows timestamps, instrument, reason, regime, observation and assumptions;
     never orders, profit claims or scores.
   - **Mounted ONLY on this isolated feature branch** via lazy, collapsed, opt-in
     panel below the existing native Hyperliquid Decision Surface **and** in
     Binance BTC/ETH research overview (not HIP-3). It does not auto-fetch,
     modify the candle plot or connect to Paper/Live. Commercial rights and QA
     remain release blockers; it is NOT visible in production.
3. `src/domain/veto-charts-v169-research-source.ts`:
   - Existing `fetchCandles` ingestion for exact, verified catalog BTC/ETH
     native Hyperliquid and Binance Spot/USD-M venue identity only.
   - Separate on-demand UTC 1D+4H sources; strict OHLCV, continuity, stale,
     source-timestamp and same-market guards. A forming candle is eligible
     **only if already closed at its own source fetch time**, not the later
     analysis clock. Future-opening exchange rows fail closed.
   - No fallback to another instrument/provider, no synthetic or cached bars.
4. `src/components/charts/veto-charts-v169-research-desk.tsx` + scoped CSS:
   - RU/EN opt-in disclosure; manual refresh only; abort on market change;
     12s timeout, no hidden perpetual polling and stale expiry after 2 minutes.
   - Historical viewport, replay, unsupported sources and errors are withheld.
     Original terminal/Account/CSS global theme is preserved.
5. `tests/veto-charts-v168-strategy-research.test.mjs` and
   `tests/veto-charts-v169-research-source.test.mjs`:
   - 24 controlled test scenarios in total (9 V168, 15 V169), including
     crossing the bar-close boundary during a fetch, wrong venue, gaps,
     future bars, incomplete history and no proof of performance.
6. `tests/veto-charts-v169-integration-contract.test.mjs`:
   - Three additive source-level contract cases for lazy dual-venue placement,
     user-initiated loading and CSS scope. Not substitute for browser QA.

### Known research limitations
- `source.verifiedClosedBars` is an **upstream assertion**, not cryptographic proof:
  fetcher and server must independently authenticate payload, sequence, provenance,
  venue and commercial rights. This function alone must not be called a verified feed.
- Daily bar starts at UTC midnight; exchange-specific calendar rules need explicit
  adapters. Current scope BTC/ETH; perpetual research is observational only.
- ATR stop is a *model reference*, not an executable protective order. Preview
  does not account for funding, liquidation, spread dynamics, outages or gaps.
- EMA/SMA/ATR/Donchian numbers are preregisterable hypotheses, **not tested edge**.
- No persistent Strategy Registry, backtest, forward PnL or live signal in this PR.

## V170 — research registry and local decision evidence (feature branch only)
- `src/domain/veto-charts-v168-strategy-research.ts` now exports
  `V168_RESEARCH_RULES`: actual frozen numeric parameters reused by the runtime,
  not a second hand-maintained rules table. Any change requires a new protocol
  version and independent evidence cohort.
- `src/domain/veto-charts-v170-research-evidence.ts`:
  two versioned, **RESEARCH_ONLY** registry records; asynchronous browser-native
  SHA-256 hashing of canonical rule metadata, full point-in-time source bars
  and readout; source-bound `v170-local-` Decision ID.
- The portable JSON includes **both** separate 1D and 4H fetch clocks, actual
  closed candle observations, complete calculations and NO_TRADE reasons.
  Sparse OHLCV arrays and non-finite assumed costs are rejected before hashing.
  Failing source validation never creates a local decision receipt.
- `verifyV170ResearchReceipt` re-evaluates the original snapshot and digest
  before accepting a downloaded JSON record. It detects modifications to
  the exported evidence, but **cannot authenticate the issuer** or prevent a
  dishonest party from editing data and recalculating hashes.
- `VetoChartsV168StrategyResearch` displays Decision ID and offers explicit
  local JSON export. It never writes to Supabase or a server Paper Run.
- `tests/veto-charts-v170-research-evidence.test.mjs tests/veto-charts-v171-research-paper-audit.test.mjs tests/veto-charts-v171-integration-security-contract.test.mjs tests/veto-charts-v172-server-research.test.mjs tests/veto-charts-v172-ssr-auth-contract.test.mjs tests/veto-charts-v172-ui-contract.test.mjs tests/veto-charts-v173-server-source-proof.test.mjs tests/veto-charts-v173-source-proof-contract.test.mjs tests/veto-charts-v174-post-decision-path.test.mjs tests/veto-charts-v174-observation-contract.test.mjs tests/veto-charts-v174-outcome-ui-contract.test.mjs` covers deterministic
  IDs, protocol separation, source clocks, tampering, forged PnL, NO_TRADE,
  malformed input and lack of execution authority. UI contract tests extend
  the existing V169 test file.
- **Still missing:** an append-only, owner-scoped prospective server registry,
  signed/verified source provenance, independent OOS/forward results, and an
  authenticated Decision→Paper Run→Execution→Outcome link. A local checksum
  is explicitly NOT a persisted decision or a signature.

## V171 — owner-scoped Paper evidence compatibility audit (feature branch only)
- `src/domain/veto-charts-v171-research-paper-audit.ts` compares a verified
  V170 local receipt with the existing read-only, owner-scoped V140 Paper chain.
  No cross-product identity is inferred from coinciding BTC/ETH ticker, strategy
  name, timestamp, or similar price. `UNLINKED_RESEARCH_AND_PAPER` is the
  correct result even when the venue/market is compatible.
- Research on Binance Spot/USD-M is never attributed to existing Hyperliquid
  Paper. Different symbol, altered local SHA-256 receipt, fake server run UUID,
  fake V140 chart-link field or fabricated outcome all fail closed.
- `src/components/charts/veto-charts-v171-paper-evidence-compare.tsx` is lazy
  inside the existing V140 owner-only Paper chain. The owner may explicitly
  import a locally exported V170 JSON (250 KB hard limit); both owner checks
  surround the async comparison. No file is uploaded or stored, no Supabase
  mutation or browser-local persistence. The screen clearly says **NOT LINKED**
  and never shows an attributed Paper PnL.
- `docs/charts-release/sql-proposals/V171_CLIENT_RESEARCH_JOURNAL_REVIEW_ONLY.sql`
  is a **nonexecuted proposal under docs**, intentionally NOT in
  `supabase/migrations/`. It describes an owner-only, rate-limited research
  submission journal in the separate consumer Charts Supabase, with no direct
  grants, no update/delete API, no Paper joins, server receipt clock and a
  collision guard. All content remains **CLIENT_SUBMITTED_UNVERIFIED**.
- Even if separately reviewed and eventually deployed, such a journal would
  establish *submission time* only, not independent exchange authenticity.
  A genuine Decision→Paper→Outcome link requires a separate **server-origin**
  prospective decision capture, independently validated source adapters,
  versioned strategy admission and transactional binding to a new Paper Run.
- No SQL applied, no auth/storage modified, no Paper run or real trade created.

## V172 — server-origin source recheck, no database writes (feature branch only)
- `src/domain/veto-charts-v172-server-research.ts`: pure, read-only projector
  for exact native Hyperliquid BTC/ETH perpetual instrument IDs only.
  It consumes independent 1D and 4H fetch clocks and V169 validation;
  all strategy results are non-executable, no PnL or Paper relation.
- `src/lib/veto-charts-v172-research.server.ts`: `server-only` on the
  **existing Charts TanStack Start SSR app**, not a second backend. The server
  fetches its **own** 1D + 4H candles with existing provider parser,
  independent arrival timestamps, a 12-second bounded provider timeout,
  30-second owner in-process cooldown and bounded limiter map. No client
  OHLCV, risk values, historical timestamps, AI result or exchange URL.
- `src/routes/api.charts-research.ts`: authenticated owner POST at
  `/api/charts-research`; accepts exactly `{"instrumentId":"HYPERLIQUID:PERP:BTC"}`
  or ETH, 160-byte body cap, no-store, no GET, no database or Paper writes.
  Uses the **same isolated Charts Auth** verifier from
  `src/lib/veto-charts-auth.server.ts`, not institutional credentials.
- `src/components/charts/veto-charts-v172-server-crosscheck.tsx`:
  user-triggered, lazy RU/EN cross-check shown ONLY in fresh native
  Hyperliquid Strategy Proof Desk; obtains an existing Charts session and
  sends only instrumentId and bearer to the same-origin endpoint.
  Re-check is NOT auto-polling, proof of alpha, real order admission,
  Paper registration or durable memory. SSR static hosts may lack the route.
- `VETO_CHARTS_V172_RESEARCH_READ_ENABLED=true` is an explicit **QA-only
  server** gate: it is not set by this PR. In its absence, the endpoint
  fails closed and the UX reports server verification unavailable.
  Never add this flag as a browser or institutional credential.
- New `tests/veto-charts-v172-server-research.test.mjs`,
  `tests/veto-charts-v172-ssr-auth-contract.test.mjs`, and
  `tests/veto-charts-v172-ui-contract.test.mjs` cover exact venue source,
  data identity, rate-limited server-only route contract and no PnL/execute
  permissions. Source-only checks do not replace actual SSR or browser QA.
- Future: authenticated server-issued prospective Decision ID bound to
  append-only owner ledger + server-captured source receipt (with external
  anchoring if needed), and a **separate** transactional Paper link.
  V172 explicitly does not implement any of those durable writes.

## V173 — owner-bound server HMAC source proof (QA flag only, no database)
- `src/lib/veto-charts-v173-proof.server.ts` adds an *optional* Node
  HMAC-SHA256 server stamp to a V172 source projection. It uses **only**
  `VETO_CHARTS_V173_PROOF_KEY_HEX` (64 hex characters = 32 independent
  random bytes) from the server process. No signing key is embedded in
  Vite/client code, reused from Supabase service role or institutional
  credentials, or provided through an API request.
- Exact signed fields: owner HMAC pseudonym (never owner UUID), instrument,
  source input SHA-256 (full independently server-fetched 1D and 4H candles
  with separate fetch clocks), V168 runtime registry digest, protocol result
  digest, issued/expires clocks, and all NOT-AUTHORIZED/NOT-PERSISTED flags.
  Stamp TTL = **90 seconds**. Expiry and session-change invalidate client
  display, including mobile background/foreground.
- Signer **re-evaluates both V168 strategies** and rejects altered statuses,
  changed source counts, mismatched venue, missing source times, invalid
  clocks, forged Paper order/PnL claims or any unsupported source. Verifier
  recomputes deterministic body and uses `timingSafeEqual`; secret rotation
  invalidates old signatures. No proof when key is missing/invalid.
- `src/lib/veto-charts-v172-research.server.ts` issues an optional
  `sourceProof` only on READ_ONLY results. Same existing SSR API route
  `/api/charts-research` returns it; there is **no second backend**.
  The V172 client displays its receipt and expiry but cannot independently
  verify the HMAC without the server key. It must NOT use it as trade
  permission, exchange-signature proof, profit, owner ledger or Paper link.
- Dedicated real Node crypto tests are committed in
  `tests/veto-charts-v173-server-source-proof.test.mjs` and server/client
  boundary checks in `tests/veto-charts-v173-source-proof-contract.test.mjs`.
  **Do not claim a green cryptographic test until the Node runner executes.**
- Both `VETO_CHARTS_V172_RESEARCH_READ_ENABLED` and a separate signing
  key must be deliberately configured on **isolated SSR QA only**.
  Neither is configured or deployed by this branch.
- A valid HMAC proves a Charts-server-produced readout under the held key,
  not independent validation of exchange truth or persistent registration.
  This is NOT the final owner-scoped append-only Decision Ledger.

## V174 — future-only post-decision price-path measurements (research, not PnL)
- `src/domain/veto-charts-v174-post-decision-path.ts` adds a *pure*
  evaluator for actual **subsequently closed** 4h bar marks using a
  V170 local research receipt as reference. It requires the full V170
  integrity check and exact venue/instrument identity, and then scores
  the next sequential bar closes at **1, 6, and 24 × 4h**. Each mark
  reports the actual bar-close timestamp; these are **bar-count horizons**,
  not a promise that the decision was placed at the bar boundary.
- `src/components/charts/veto-charts-v174-outcome-desk.tsx` + scoped CSS:
  **lazily mounted in the existing Strategy Proof Desk on this feature branch
  only**. User can import their own previously exported V170 JSON (strict
  250 KB cap), verify it locally, then manually fetch the selected venue's
  last 200 closed/future-forming 4h rows. The client rejects mixed markets,
  skipped/out-of-order/duplicate source history and never sends the JSON to
  a server or Supabase. The Follow-Up panel displays 1/6/24 subsequent
  closed-bar marks with exact UTC timestamps, withheld unavailable horizons,
  local unverified-source warning and **never a fake PnL**.
- No UI-triggered forward collection, no automatic source polling, no
  portfolio mutation, no Paper execution and no Decision Memory write.
  Historical coverage is limited by the existing venue candle window.
- The observational study treats both `RESEARCH_CANDIDATE` and
  `NO_TRADE` fairly. It never turns a missed move into a lost trade,
  a candidate into an executed order, or any close-to-close move into
  fee-adjusted or realized PnL.
- Rejects tampered prior receipts, mismatched Binance/Hyperliquid venues,
  noncontiguous or skipped continuation candles, partial/future candles,
  results already known at the decision timestamp, malformed OHLCV,
  sparse arrays, extreme numeric overflow, impossible capture clock,
  and data beyond the 24-bar research horizon. No silent interpolation,
  backfill, cherry-picked favorable observations or false 96h evidence.
- `sourceTrust="UNVERIFIED_CLIENT_SUPPLIED_CONTINUATION"` is always
  present. This pure evaluator does not authenticate future candle
  provenance or save a result; it cannot be commercialized as exchange
  proof or a successful independent backtest.
- `tests/veto-charts-v174-post-decision-path.test.mjs` covers 14 future
  chronology, no-lookahead, no-trade, integrity, market, gap, unclosed,
  expiry and overflow scenarios. `tests/veto-charts-v174-observation-contract.test.mjs`
  enforces the no-execution/no-PnL API. The scenario logic was replayed
  in V8 with a controlled mock V170 receipt checker (**14/14**) and
  source contract bodies executed (**3/3**). Five additional V174
  UI/import/source-only contract tests passed in V8 (**5/5**).
  **Not a full Node/WebCrypto/TypeScript/browser verification**. The UI is
  connected on the isolated feature branch only, not live or QA-deployed.
- Next scientific step: a **server-origin future-candle collector** with
  exact source rights, timestamped append-only observations and
  owner-scoped result hashes. Only after data quality + proper
  out-of-sample, prospective forward-paper and cost stress may a
  registry stage advance from RESEARCH_ONLY. No claim of profitable alpha.

## V175 — owner-bound prospective server anchor and later source follow-up
- `src/domain/veto-charts-v175-server-price-path.ts` is a pure closed-bar
  price-path analyzer for *subsequent* 1, 6 and 24 native Hyperliquid 4h
  candles. It rejects gaps, reordered/duplicate candles, invalid OHLCV,
  forming/future bars, missing lookback and numeric overflow. Return values
  are PRICE MARKS, not fills, trading returns or PnL. AWAITING/PARTIAL/
  COMPLETE are distinct; never fabricate a missing horizon.
- `src/lib/veto-charts-v175-anchor.server.ts` issues a **14-day HMAC-SHA256
  owner-bound prospective anchor** from fresh independently server-fetched
  V172 1D+4H evidence, only when two V168 strategies successfully re-evaluate
  against the exact source. Signed fields include independent fetch clocks,
  reference bar closing time and price, source SHA-256, both protocol result
  hashes, per-strategy candidate/NO_TRADE statuses and explicit reasons.
  The anonymized owner HMAC is NOT a public owner identifier. No Paper link,
  PnL, order or exchange signature can be attached. Altered owner, source,
  price, strategy status/reason, time, TTL or extra fields fail verification.
- Separate server-only `VETO_CHARTS_V175_ANCHOR_KEY_HEX` (exact 32 random
  bytes as 64 hex characters) is required on approved Charts **SSR QA only**,
  never a Vite env, not the V173 short-lived stamp key, not any Supabase or
  institutional secret. Key rotation invalidates older locally retained
  anchors. No key generated/committed/installed in this PR.
- `src/lib/veto-charts-v175-followup.server.ts` and
  `src/routes/api.charts-followup.ts` are **same existing Charts SSR**
  authenticated POST endpoint: user supplies only the small signed anchor,
  owner verified on server **before** fetching a fresh 200-row 4h Hyperliquid
  history for native BTC/ETH. No user-supplied price, execution, candles,
  custom exchange URL or timestamps. In-process per-owner 60s cooldown,
  max 256 keys and 12s source timeout (not a distributed production quota).
  Gate `VETO_CHARTS_V175_FOLLOWUP_ENABLED=true` defaults OFF; the V172
  route issues anchors only with this server flag and a valid signing key.
- User-facing scoped black/graphite V175 UI: V172 server research panel
  allows explicit export of owner-bound JSON; lazy Follow-Up below it lets
  the same owner import that small JSON and explicitly request later server
  candles, with new auth checks before/after request and mismatch rejection.
  It displays original Adaptive Trend/Confirmed Breakout statuses and
  reasons, subsequent source-mark price changes and missing horizons.
  Input is transmitted solely as signed anchor (not raw OHLCV/source data)
  to the existing SSR endpoint; no user data written to Supabase.
- **Material limitation:** this is a cryptographically bound SERVER-ORIGIN
  RESEARCH OBSERVATION, but **NOT** append-only Decision Memory, an
  automatically scheduled future collector, a durable audit log, exchange-
  signed observations, an independent backtest or proof of profitable alpha.
  The locally saved anchor can be omitted/deleted by the user, producing
  selection bias. No results accumulate on a server automatically.
- New V175 test files cover actual Node HMAC owner expiry/tamper/key rotation,
  12 closed-source path scenarios and 6 source-level SSR/auth/UI contracts.
  Source-level V8 checks passed with MOCK crypto; actual Node crypto,
  TypeScript, source connectivity, browser and owner A/B integration remain
  blocked/unverified pending functional CI/SSR QA.
- Next scientific step: owner-scoped append-only **server-created** Decision
  and Observation tables in the separate Charts Supabase, source-verified
  scheduled forward capture, immutable retention policy, two-owner RLS,
  deterministic strategy version migration and genuine Paper Run foreign
  keys with cost-aware outcome statistics. Do NOT put client local claims
  into a trusted owner ledger by retroactive backfill.

## V176 — unified prospective Decision Memory; implementation OFF pending SQL/QA
- **Existing discovery:** Charts LABS2 already has
  `veto_chart_prospective_receipts`, `veto_chart_prospective_outcomes`,
  `src/lib/chart-prospective-memory.server.ts`, and
  `GET/POST /api/charts-memory`. The tables have RLS enabled and
  direct authenticated table SELECT disabled. V176 **reuses this
  authenticated endpoint and adds optional namespaced `v176Research`**;
  it does NOT replace existing V120 prospective hypotheses/decision
  review or claim their results under the newer strategy model.
- `docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql`:
  NOT APPLIED. Three new complementary, Charts-only app-append-only
  prospective tables: signed owner decision, 1/6/24 future closed-mark
  evidence, and retry/attempt fairness. No client direct table permissions,
  no customer-accessible SECURITY DEFINER RPC; verified Charts SSR uses
  exact owner filter and service-role, RLS default deny. Existing Paper
  and V120 tables unchanged.
- `src/lib/veto-charts-v176-memory.server.ts` supports bounded,
  exact-owner HMAC verified ORIGINAL decision insertion only at V172
  source-check issuance time, idempotent future mark inserts only after
  that prospective row exists, explicit FAILED/NOT_REGISTERED responses,
  and immutable server-source SHA-256 mark digest; never creates fake
  Paper execution links, fills, PnL or retroactive local backfills.
- A separate QA-secret-gated `POST /api/charts-memory-sweep` and
  `veto-charts-v176-sweep.server.ts` can run a restricted forward-collection
  batch (6 due anchors / invocation, 12s source fetch timeout, 200 native
  4h bars) only after owner-signed source+schema+flags QA. DB attempts
  provide 60-minute source-outage fairness; 10-minute process anti-abuse
  cooldown. A **real external scheduler is not yet configured**, so
  automatic capture does not run in any deployment. Original decisions
  remain user-initiated, future source check may later run scheduled.
- Source mode is explicit: `USER_REQUESTED_NOT_CONTINUOUS` vs
  `SCHEDULED_SERVER_SWEEP`. Same prospective HMAC/closed-bar safeguards.
  Full after-trade PnL and independent alpha proof remain unavailable.
- `src/components/charts/veto-charts-v176-decision-memory.tsx` is a
  collapsed RU/EN, black/graphite VETO memory extension under the
  existing Strategy Proof Desk. It queries only existing Charts owner
  memory route, filters exact market, and displays original V168 strategy
  statuses/reasons plus missing/present 1/6/24 closed price marks.
  No purple/global chart rewrite, direct client DB writes or order CTAs.
- Restricted source V8 replays passed **10/10 V176 domain scenarios**
  and **6/6 V176 SSR/schema/UI security contracts**. These are not
  Node/TypeScript/PostgreSQL or browser tests.
- **Mandatory gate:** real Node22/npm and tsc build, approved Charts-only
  RLS/schema plan + backup, two-owner A/B tested on isolated SSR QA,
  source rights, production-grade central scheduler/quotas, sample
  coverage/censoring and adverse-market source failure tests. No migration,
  keys, env switches, Render deploy, cron schedule, payments or Paper
  transaction is applied by PR #806.
- Full QA handoff and flags:
  `docs/charts-release/V176_MEMORY_QA_RELEASE_GATE.md`.

## Program phases and release gates

### P0 — Inventory & verified foundation (ship gate, release manager)
- Compare latest independent Work branches/PRs and V155 exact head.
- Audit mobile/desktop scroll, source-selector routing, market timestamps,
  provider errors (403/429/451), market identity, auth/RLS and billing regressions.
- Fix source failover honesty, candle freshness, source attribution and
  no-phantom-data behavior. Do not claim a failure is HEALTHY.
- Produce immutable test receipt with SHA and real browser/Render checks.
**Acceptance:** no stale/source-conflicted candle can create a decision or paper fill;
all critical tests pass on the *same candidate SHA*. No access leakage across owners.

### P1 — Decision intelligence core (this branch's first slice)
- **First slice implemented in V169 on isolated branch:** source-bound, read-only multi-TF adapter using existing provider APIs. Exact canonical market IDs; never use Binance metrics on HIP-3 or vice versa. Live multi-device browser tests and commercial rights still pending.
- **First slice implemented in V170:** frozen client-side Registry and local
  SHA-256 research receipts for two protocols. A server-approved registry and
  independent stage transitions remain future work; do not call this
  OOS, Forward Paper, Independently Validated, or Live Eligible.
- **Local V170 only:** SHA-256 Decision ID, strategy digest, separate source
  clocks, full source candles and NO_TRADE reasons for downloadable audit.
  **Not a durable prospective server registration:** no owner ledger exists yet.
- Attach existing V125/137 on-chart Decision Surface and V138 Risk Lens only
  after reconciling their scenario definitions with the new strategy receipts.
**Acceptance:** stable replay of identical closed input yields identical result;
future-bar, clock shift, gapped history, market switch and negative source tests pass.

### P2 — Trusted context / Morning Intelligence (no global feed spam)
- Verified events ingestion: economic calendar, official announcements,
  corporate events, crypto deriv context; timestamps, revisions and provenance.
- Separate observed fact, uncertain hypothesis and user-specific exposure.
- Source-bound `WHAT CHANGED SINCE LAST VISIT` for watchlist and positions.
- Rank by relevance to user's risk, not sensational headline count.
**Acceptance:** no fabricated sources, no unsupported impact claims, clear
`UNAVAILABLE` and `STALE`, source licensing and publication rights approved.

### P3 — Strategy proof & realistic Paper
- Independently reproduce baseline SMA200, Donchian 55/20, buy-and-hold and
  a *no-trade* benchmark on licensed time-series with transparent costs.
- Time-split walk-forward/OOS across BTC/ETH and regimes; preregister each
  candidate before forward deployment; parameter changes increment version.
- Risk Engine: instrument-specific slippage/spread/funding/margin,
  position concentration and stress; conservative halt-on-invalid-data.
- Add only selected qualified research protocols to server-side **PAPER**
  after independent source and security review. Preserve virtual fill provenance.
- Owner-bound Decision ID → Paper Run → Execution → Outcome ledger.
**Acceptance:** traceable real server paper observations, no historical
fabrication, no cross-user reads, no "validated" badges without signed proof.

### P4 — Decision Memory & Strategy Arena
- Realized/unrealized PnL, matched observation windows, fee/funding expenses,
  drawdown, exposure, profit factor and uncertainty as separate measures.
- Backtest, OOS, paper-forward and real PnL NEVER share a common misleading chart.
- Explain why a strategy was blocked and outcome of preregistered shadow
  no-trade benchmarks, without claiming hypothetical savings as money earned.
**Acceptance:** figures reconcile to durable owner-scoped ledger; empty/low-N
  intervals show `INSUFFICIENT EVIDENCE`, never fake zero or green profitability.

### P5 — User pilot and commercial launch gate
- 20–30 qualified independent traders in a controlled pilot:
  measure prep time, ignored risk warnings, actual data quality, 30-day retention,
  paid conversion and whether trade decisions follow their own protocol.
- Blind comparisons with their existing TradingView/CoinGlass/journal workflow.
- Review subscriptions economics, exchange-data rights, privacy and legal
  disclosures before public claims. Conduct focused mobile Fold/390/768/1440 QA.
**Acceptance:** measured improvement over baseline plus willingness to pay;
product launch and Live execution remain separately approved.

## Visual system / non-negotiable
- Black base #090a0b, graphite surfaces, subtle glass on panels only;
  preserve candle plot legibility and chart pan/zoom.
- VETO red (#da655b) as restrained brand accent; **no purple/violet skin**.
- Green ONLY for observed positive/eligible states, amber for WAIT, crimson for
  danger or stop. Don't use green to imply profit or validation.
- Localized RU/EN compact, real typography hierarchy, 44px touch targets on
  active buttons, overflow/scroll at mobile width, keyboard focus and reduced motion.
- Preserve existing V155 layout. No global landing/chart redesign.

## Operational handoff
1. Run: `node --experimental-strip-types --test tests/veto-charts-v168-strategy-research.test.mjs tests/veto-charts-v169-research-source.test.mjs tests/veto-charts-v169-integration-contract.test.mjs tests/veto-charts-v170-research-evidence.test.mjs`
   and `npm run typecheck:charts && npm run typecheck` after checking out this branch.
2. V169 panel is mounted in **this feature branch only**. Verify frontend renders with source-backed **real** 1D+4H payloads in isolated QA, including API failures and mobile viewport. Do not deploy or expose to production until accepted.
3. Compare with other Work branches; merge only approved disjoint slices.
4. Require independent review for data provenance, cross-account auth/RLS,
   fee assumptions, model bias and full browser tests.
5. Release manager controls branch cutover; keep active production unchanged.

**Do not label this as a completed AI trading system, profitable strategy,
production deploy, or verified live execution.**

## V169 verification record and concurrent-agent coordination (2026-11-14)
- Exact V169 adapter + V168 engine test scenarios were replayed in a V8 sandbox
  after stripping TS-only syntax; this checks functional cases, **not** TypeScript,
  React bundle, provider APIs, browser behavior or repository CI.
- GitHub Actions startup_failure remains a separate build infrastructure blocker.
  No successful full Node tests, typecheck or screenshot QA is claimed.
- Concurrent PR #805 edits the main Charts experience + market ingestion
  against a V134 candidate; this feature branch is based on V155 PR #801.
  Resolve **both** the shared chart file and source adapter changes through the
  centralized release manager. No direct merge or force push.
- No source receipt is a signed exchange attestation; no V169 Strategy Desk
  result should enter an owner Paper Run or Strategy Arena without independent
  source verification and forward research evidence.

## Verification checkpoint — V170 (2026-11-14)
- A controlled V8 functional replay against the exact repository sources
  passed **36/36 V168+V169+V170 domain test scenarios**. To accommodate the
  restricted replay environment this used a **mock deterministic digest**:
  those checks do *not* validate actual browser WebCrypto SHA-256.
- Eight additional V170 integration/source assertions passed in an isolated
  source-text replay; these are not real DOM/browser smoke tests.
- Actual cryptographic `crypto.subtle.digest("SHA-256", ...)` is used in source,
  and the Node 22 test file exercises real hashing once CI can start.
- No successful real Node/npm runner, TypeScript typecheck, React render,
  provider connectivity, or mobile browser QA is claimed. GitHub Actions
  still fails at startup before spawning jobs.
- Parallel Work PR #805 has overlapping Charts code from another base;
  PR #806 must stay **DRAFT** and must not be merged or deployed without
  resolving those changes and obtaining the release manager's QA signoff.

## Verification checkpoint — V171 (2026-11-14)
- 11/11 owner/venue/market/outcome firewall scenarios replayed against the
  exact GitHub source with a **mock deterministic digest**. The real WebCrypto
  digest, TypeScript compiler, Node 22 runner and browser/Supabase interaction
  remain unverified because GitHub Actions has `startup_failure` before jobs.
- 23/23 targeted static UI/data-scope/SQL contract assertions passed in the
  restricted V8 source inspection, not PostgreSQL execution or an RLS A/B test.
- Release gate: run actual `node --experimental-strip-types --test ...`, TS
  build and owner A/B Supabase preflight; audit error/permission paths, mobile
  file input and memory use; review SQL on the isolated Charts project only.
- Existing V140 Paper activity and V170 local research are distinct ID spaces.
  No profits attributable to V170 are recognized. Do not ship a false LINKED
  banner or silently migrate client claims into execution authority.

## V172 QA and CI infrastructure checkpoint (2026-11-14)
- Actual GitHub Actions run [43593349127](https://github.com/margaryanlabs/decision-command/actions/runs/43593349127)
  was `startup_failure` at its creation time, with **zero jobs**.
  Newer branch runs show the same outcome. This is a pre-job failure;
  **its precise cause is not confirmed** (possible policy, billing, runner
  allocation or workflow configuration). It does **not** certify a failing
  TypeScript build, nor can changing an application test fix it by itself.
- Repository owner/release manager must inspect GitHub Actions repo/workflow
  enablement, private repo Action usage/billing spending limits, runner
  availability and required organization policies. If no actionable UI error,
  report workflow run URL to GitHub Support.
- Once Actions starts: run **real** Node 22 `--experimental-strip-types`
  tests, actual `npm run typecheck:charts` and `npm run typecheck`,
  then isolated SSR 2-user auth probes and real provider source QA.
- The V172 route is NOT integrated into active static Render production;
  only an approved SSR test host may enable it. Do not cut over the domain,
  change billing/auth secrets, or merge into main in this PR.
- In-process cooldown does not prevent multi-replica distributed abuse:
  a centrally enforced quota is mandatory for wider activation.

## V172 source-level validation checkpoint (2026-11-14)
- Exact V172 pure domain source and 11 deterministic domain test scenarios
  replayed in the restricted V8 environment: **11/11 passed**. This does
  not exercise the Node SSR server runtime, real Hyperliquid HTTP, React,
  TypeScript compiler or live Charts Auth.
- Exact committed V172 security/UI contract test bodies replayed: **8/8 passed**
  after correcting brittle copy/comment regex in the first pass.
- Browser, SSR, Auth A/B and real Node/npm CI **remain blocked/unverified**.
- V172 source check is opt-in, enabled only by a deliberate server-side
  QA flag. Existing production static Render cannot serve the new SSR route
  without an independent, approved SSR rollout; no live deployment occurred.

## V173 verification checkpoint (2026-11-14)
- Exact committed V168/V169/V172/V173 source modules and all **11/11**
  V173 tampering, owner isolation, expiry, key rotation and readiness tests
  passed in the restricted V8 functional replay using a **mock deterministic
  HMAC/hash**. This does *NOT* test actual Node WebCrypto/crypto, TypeScript,
  the JWT authentication flow or running SSR server.
- **5/5** V173 static security/UX/source-contract test bodies passed
  separately against exact files from this branch. Owner continuity,
  TTL expiry and import boundaries were inspected in those checks.
- Actual `node --experimental-strip-types --test` and TypeScript checks
  remain **blocked by repository-wide GitHub Actions startup_failure**.
  Do not enable `VETO_CHARTS_V173_PROOF_KEY_HEX` until a real Node 22
  SSR QA host, two-user auth test and secret-isolation review pass.
- Only new files and existing feature-branch-only V172 UI/server research
  modules were extended. Neither product production nor DB is modified.

## GitHub Actions cross-branch diagnostic (2026-11-14)
- API history confirms `startup_failure`/zero jobs not only in PR #806 but
  also on `main` and other Work agent branch `qa/veto-charts-audit-fixes-20261114`.
  This is **repository-wide**; it cannot be attributed solely to V168–V173.
  No job logs exist to determine the exact platform-level cause.
- We cannot inspect Actions billing/policy account UI through permitted repo
  GitHub API endpoints here. Check owner-visible Actions settings, spending
  limits, runner allocation and organization policies before claiming fixed.
- V173 contract assertions run in restricted V8 only; real Node HMAC-SHA256,
  TypeScript, SSR, account-switch and Android Fold browser tests are still
  required for staging approval. Never add the signing key to a public env.
