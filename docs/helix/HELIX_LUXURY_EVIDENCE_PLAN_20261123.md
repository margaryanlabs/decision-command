# HELIX Private · Luxury Trading Command & Evidence Dossier

Date: 2026-11-23  
Status: DRAFT architecture and preliminary presentation; **not deployed, not signed-off for trade execution**.  
Scope: HELIX Private only. Do not alter standard VETO Bots, VETO Intelligence database/auth, or commercial billing.

## Product promise

HELIX Private is an evidence-aware real-execution-oriented trading system, not a paper simulation product. Trading authority, funded performance, market coverage and validated research are distinct facts. Public copy must not assert that a candidate is profitable, or that a venue/market is live-enabled, without corresponding server and venue receipts.

## Visual system

- Obsidian #08090B; graphite #15171A; deep titanium #616B76 for active controls; platinum #F3F3F1 for typography; secondary ink #A8AFB8.
- No burgundy, purple, pink, yellow/orange decoration, global gradients or animated distraction. Original exchange logos may use their native colors.
- Center the user on execution state, exposure, capital, open positions, decisions, exchange permissions and recent source timestamps. Empty journal states must be concise, usable and honest.
- Desktop: status rail + market/decision pane + control rail + tabbed order and audit ledger. Tablet: 2 columns; mobile/Fold: one-column, persistent emergency control if available, collapsible secondary panels.
- Never obscure a failed/stale/unknown order or disabled permission. No fake candle chart, fictional returns, synthetic “win rates,” demo figures presented as results.

## Route and entitlements

1. Visitor: HELIX Explorer, methodology, public market research, published studies; no claim of enabled live execution.
2. Registered nonmember: same Explorer, selected public context, transparent subscription invitation.
3. Member, no exchange: paid Command Center + verified account onboarding; never prompt API key in fake forms.
4. Member, connected exchange: market-specific server capability and risk state, order entry / autonomous controls only when approved, reconciled positions and execution receipts.

No separate huge Binance Spot / Futures buttons in the main experience. Use existing Exchange Hub and server-validated venue × account × market permissions. Products SPOT, USDⓈ-M (USDT/USDC where listed) and COIN-M require their own API and risk semantics. Bybit linear/inverse and OKX SWAP are independent certified connectors. Do not claim “all pairs” until instrument catalog, filters, execution and risk constraints are validated.

## Historical Research Evidence Registry — source-backed inputs

| ID | Product/source | Records and meaning | Window | Methodology | Claim level |
|---|---|---|---|---|---|
| HELIX-Q-001 | HELIX Quantum / Hyperliquid | 240 **closed 4h BTC perpetual candles** | 2026-09-24 to 2026-11-03 | fixed candidate rules, chronological windows, assumed cost levels | archived input, no validated profitable strategy |
| HELIX-Q-002 Klines | HELIX Quantum / Binance USD-M | 4,380 **closed BTC+ETH 4h candles** | 2025-01-01 to 2026-01-01 | BTC/ETH 2,190 each; historical chronological windows | archived input, final candidates not promoted after costs |
| HELIX-Q-002 Funding | HELIX Quantum / Binance USD-M | 2,190 **published funding records** | 2025 | 1,095 per instrument, modeled cashflows | rate history, not executed trades |
| VETO ZERO Archive | Decision Command / separate research | 2,394 **frozen 1h BTC/ETH/SOL candles** | 2026-09-29 to 2026-11-01 | 798 per instrument; stored manifest + hashes | research lineage only; NOT deployed HELIX feature proof |
| ClickHouse historic claim | VETO Intelligence / Decision Command | 674,802,060 historically reported rows, including market trades/books/derived features | reported 2026-10-10 | REQUIRES physical parts/count/retention/source-rights reconciliation | historical owner-reported metric; display with dated context and scope; active storage verification pending |

Source pointers:
- `docs/veto-mainnet-release/HELIX_PROJECT_QUANTUM.md`, research branch `feat/veto-helix-quantum-20261119` (PR #853);
- `research/veto_zero/frozen_sources/2026-11-01T100000Z/manifest.json` and PR #691;
- Historical ClickHouse row count is a prior operational record, NOT independently reverified now; PR #303 introduces reconciliation code, but it is not a fresh storage census.

## Research-to-trading provenance contract

For every externally promoted evidence item preserve:
`source_id, source_name, venue, market, instrument, timeframe, record_type, count, start_utc, end_utc, observed_asof_utc, raw_or_derived, hash, method_version, verification_method, account_scope, licence_status, evidence_stage, eligibility_for_live`.

Evidence stages: `RESEARCH_ONLY`, `SHADOW_VERIFIED`, `FORWARD_PAPER`, `LIVE_EXCHANGE_CONFIRMED`. A research count can never authorize a trade. Live performance requires authentic exchange/order/fee/funding/reconciliation and owner scope.

### Visuals to ship

- **Dataset lineage map:** source → quality gates → derived features → hypothesis → independent evaluation → conditional runtime authorization.
- **Market Regime Atlas:** current per-venue state with source timestamp, confidence methodology and stale/no-evidence cases.
- **Research Timeline:** archived studies arranged by dates and published method versions. No fictional continuously increasing equity curve.
- **Strategy Evaluation:** real walk-forward / out-of-sample distributions with fees, sample sizes, rejected hypotheses, baseline and uncertainty.
- **Trade Decision Explainability:** LONG/SHORT/WAIT and veto reasons with observed source and version (only when actually recorded).
- **Live Portfolio:** only owner-scoped reconciled exchange positions, net PnL, slippage, fees and funding, with unknown state clearly marked.

## Required acceptance

- Read original sources, current branches, Render LABS deployed SHA and active migration schema; reconcile parallel HELIX / Exchange PRs before merge.
- Independently inspect ClickHouse physical storage and the Railway retention incident. No cross-product credential or data import from Intelligence into Charts without explicit approved contract.
- Compile TypeScript, build Vite/Nitro, run targeted unit and integration tests; test all locale strings.
- Browser screenshots and interactions at 320/360/375/390/430/600/700/820/1024/1440, Galaxy Z Fold 5 narrow and unfolded, dark/light and keyboard accessibility.
- Authenticated viewer segmentation must use server entitlements, never a client flag.
- Genuine venue connectivity, permission, order-life-cycle, safe-stop and recovery acceptance before claiming LIVE for any venue.
- Release through existing Render LABS and `vetointelligence.com` only after merge/release gates. Do not touch Vercel, unrelated modules or institutional Supabase.

## Current patch

- Scoped monochrome titanium design adaptation to previous Draft PR #915.
- New historical evidence component with recorded source counts; no ClickHouse count displayed while current storage unresolved.
- This is an **initial presentation implementation**, not final authenticated dual-surface Explorer/Command Center and not verified funded execution.

## Owner-aligned positioning freeze — 2026-11-23

**Decision status: implementation authorized by the owner on 2026-11-23; QA/production/merge still require acceptance.** This section supersedes the previous outward-facing feature-first copy where it conflicts.

### Messaging hierarchy

1. **Scale of market observation and research:** lead with VETO's substantial historical ingestion/research infrastructure. No default empty Paper telemetry as the hero story.
2. **Institutional approach, accessible to individual traders:** market data → regime/context → hypotheses → independent challenge → measured risk → auditable decisions. Clear, everyday language first; advanced methodology one click away.
3. **One premium HELIX system:** autonomous trading oriented, explainable decisions, conditional real order execution on actually certified venue/market, isolated owner-based risk.
4. **Evidence before promises:** a strong historical data story without conflating market rows, distinct observations, simulated fills, traded accounts or verified performance.
5. **Commercial flow:** public Explorer → premium benefits and $149 monthly subscription → member Command Center → unified exchange onboarding → verified execution status.

### Historical dataset claim and publication gate

Owner recalls **600M+ historical market observations**, and an earlier project planning note cited **674,802,060** records. Current evidence reviewed:
- Earlier summaries show authentic market data ingestion and analytical ClickHouse tables (trades, order book, liquidations, regimes, features), but exact complete SQL row count at the referenced snapshot was **not located**.
- Previous Railway ClickHouse had no persistent Volume; historical data was later described as unrecoverable. Hence **historical cumulative processed records ≠ currently stored records**.
- The HELIX product and Decision Command are separate systems with distinct database/auth and research/strategy permissions. Do not imply that HELIX trades directly on every archived row unless that connection is independently demonstrated.

**Owner-approved publication decision (2026-11-23):** show the historical 674,802,060 reported records prominently in the HELIX UI as a **dated historical VETO research metric**, with a small nearby scope/source note, not as a live counter. The exact original aggregation and current retained record count are **still unverified**; do not present independent auditing as complete. If a dated immutable record or SQL aggregation is recovered, replace the annotation with that exact provenance and count. Separately display the most recent authenticated smaller study datasets, without adding them to the historical total because overlap is unknown. Never claim it is `674M profitable trades`, `674M independent tests`, `live HELIX fills`, or `current real-time rows`.

If this verification cannot be completed, retain the strong nonnumeric headline **"Built on extensive recorded market data and disciplined quantitative research"** and expose existing verifiable study numbers in the methodology layer instead.

### Approved marketing voice — public-facing draft

**EN hero**
> HELIX PRIVATE  
> Intelligence behind every decision. Control behind every trade.  
> Built within the VETO research ecosystem to connect market observations, structured research, adaptive market context and risk-first trade decisions. Designed for ambitious individual traders and professionals.  
> Explore the research · Discover HELIX · $149/month

**RU hero**
> HELIX PRIVATE  
> Интеллект в каждом решении. Контроль в каждой сделке.  
> HELIX объединяет рыночные наблюдения, исследовательскую инфраструктуру VETO, анализ рыночных режимов и управление риском — в единой профессиональной торговой системе. Для частных и профессиональных трейдеров.  
> Изучить исследования · Открыть HELIX · $149/мес.

**Data-scale proof card (requires proof gate above):**
> VETO RESEARCH INFRASTRUCTURE  
> 600M+ historical market-data records analyzed  
> Trade & order-book observations · Market regimes · Risk research  
> *Historical cumulative research metric; not live trading performance; dated methodology available.*

**Value propositions**
- Market intelligence beyond a single indicator.
- Evidence-led LONG / SHORT / WAIT decisions, with reasons.
- Strategy research and challenge checks before execution.
- Unified exchange connectivity for genuinely supported markets.
- Risk-aware automation, authentic owner-specific execution receipts and controls.
- Independent historical research and real execution performance, never mixed.

Avoid exaggerated or unsupported claims: proven alpha, guaranteed profit, all venues/all pairs operating live today, trained on every historical record, independent institutional certification, successful execution without confirmed source and server receipts.

### Premium layout and diagrams — design approved in principle

**Visual:** Obsidian `#08090B`, Graphite `#15171A`, Titanium `#616B76`, Platinum `#F3F3F1`, secondary `#A8AFB8`. Refined, minimal, dense, editorial; no burgundy/purple/pink decorations. Price `$149/month` remains clear. No huge decorative headings that bury operational facts.

**Public HELIX overview composition:**
1. Elegant HELIX mark + 1-line value proposition; premium opening with restrained motion.
2. **Research scale** — large prominent numeric evidence tile **only after verified**, beside data types and audited timeline; until then a strong nonnumeric research architecture statement.
3. **Research Universe / Data Provenance Map** — visual route from exchange data to research, intelligence and decisions. Show supported/verified modules separately from research candidates.
4. **HELIX Decision Loop** — market context → hypothesis → challenge → risk → LONG/SHORT/WAIT; functional explanations with source/time.
5. **Markets / Exchange Hub** — choose venue once, dynamically show certified Spot, USDⓈ-M, COIN-M etc; avoid Binance-exclusive impression.
6. **Historical Studies / Evidence Dossier** — verified, source-bound Q-001/Q-002/VETO ZERO with chronological methods, limited sample sizes, real caveats on the deep view.
7. **Plans & onboarding** — before purchase and active member differentiated by server entitlement.
8. **After purchase** — trading Command Center with verified balances, exposure, positions, current trading/permission status, orders, decision history, fees, funding, risk emergency controls and clear owner scope.

**Required interactive visualizations:** Data Lineage Network; Research Timeline; Market Regime Atlas; Strategy Test Evidence; Decision Explainability. Build actual data bindings, not invented charts or fixed mock performance. Add source/time/method for every research metric.

### Owner decision record
- **Accepted:** international premium, sophisticated yet approachable, confidence from historical research scale, data-driven visuals, user value first, trading terminal primary, unified exchanges, separate visitor/member experience.
- **Pending verification:** exact historical 674,802,060 figure, how the historical aggregate was calculated, persistence, source rights, research-to-runtime linkage.
- **Implementation now authorized:** on 2026-11-23 the owner explicitly requested code work. HELIX luxury UI and dated historical-research proof are being implemented in Draft PR #915. **QA deployment, PR merge, Render production and any live order authority remain gated** until verified.

## Implementation checkpoint — November 23, 2026

- Owner approved displaying historical VETO metric `674,802,060` with dated historical scope and concise source note. No claim of currently active 674M database rows.
- The most recent separate archived studies are shown in a small secondary line: HELIX-Q-001 `240` 4h bars through Nov 3, 2026, and VETO ZERO `2,394` 1h bars through Nov 1, 2026. **Do not add** to historic metric without verified deduplication and aggregation semantics.
- Live workspace is now the default HELIX mode; Research Lab remains accessible, with explicit mode preservation across navigation. This is a routing change, not a real-order server authorization change.
- New `HelixResearchScale` hero and interactive `HelixResearchEvidence` observe/research/challenge/decide protocol, both in RU/EN, with original paper ledger and live workspace still separate.
- New source-contract tests in `tests/veto-helix-research-scale-v23.test.mjs`; package test:helix includes them. Tests have not yet been run in actual CI; no deployment.

## HELIX member/explorer & safety completion — November 23, 2026

The owner continued development after the luxury research-scale release proposal.

### Newly implemented in Draft PR #915
- `src/domain/veto-helix-verified-access.ts`: a fail-closed view entitlement adapter using the already-existing server billing snapshot parser; HELIX monthly, active server term, start/end dates, revocation and cancellation semantics must match.
- `src/components/charts/veto-helix-member-gate.tsx`: public research Explorer for visitors and registered nonmembers; paid private HELIX shell only after authenticated `GET /api/vc-billing/membership`; never unlock from local storage, client plan string or merely being PRO.
- `src/components/charts/veto-helix-runtime-pulse.tsx`: read-only owner-scoped `/api/charts-live` and `/api/charts-live?view=bots` status panel with reported Mainnet records, HELIX run configurations and dispatch-host mode; unknowns remain unverified, a bot being ARMED/RUNNING is not a verified exchange fill.
- `src/components/charts/veto-execution-workspace.tsx`: HELIX-specific Execution Desk, preserving shared Account/Exchange Hub behavior. HELIX Exchange section explains market-specific Spot and Futures permissions in one unified exchange entry.
- `src/components/charts/veto-helix-protective-access.tsx`: owner-only read and **existing server bot-emergency action** available while membership is pending/unavailable/expired. The protective path does not grant Start, configure, execution or renewed subscription. It does not assert open exchange positions have been closed. Exchange Hub remains available for connection/key management.
- Separate route-scoped luxury/accessible CSS for member gate, runtime pulse and protective access; public evidence remains visible when billing data is down.
- Regression files `tests/veto-helix-member-access-v24.test.mjs` and `tests/veto-helix-protective-access-v25.test.mjs` registered with `test:helix`, together with research-scale v23.

### Parallel-stream protection

PR #913 independently updates the shared `veto-charts-live-trading-lab.tsx`. The earlier minor shared copy edit on the HELIX draft has been **reverted to the release base**; HELIX-specific copy now lives in `veto-execution-workspace.tsx`. Integrate #913 via the release owner later; do not silently replace that multi-asset capability work.

### Outstanding before release
- TypeScript `tsc`, Vite/Nitro, `npm run test:helix`, Charts Commerce and Live contract regression tests, authenticated browser QA, mobile/Fold screenshots and accessibility are **not yet executed** against the current PR head.
- Frontend entitlement verification is only presentation. The server's actual `checkHelixPrivateAccess`, exchange permissions, database run states, revocation, owner isolation, risk mandate, emergency recovery and live-order lifecycle remain the authority; verify them in a funded acceptance environment before shipping.
- The research counts are distinct studies; physical 674,802,060 historical ClickHouse row count remains an earlier reported metric with a dated disclosure and incomplete independent verification.
- Active positions and actual executed-order statistics must use genuine per-account exchange receipts; never infer execution from host readiness or ARMED/RUNNING state.
- No actual exchange order, payment, database migration, Render deployment or external service change was performed by this PR.

## Market universe and reconciled HELIX futures activity — 2026-11-23

**Owner instruction:** Go ahead with the next HELIX Private implementation phase after the luxury research and member-gate revisions.

### Implemented in isolated Draft PR #915

1. `src/domain/veto-helix-market-universe.ts`: pure normalizer for public instrument metadata; supports 3 venues (Binance, Bybit, OKX) and 3 non-equivalent market segments (Spot, USDⓈ-M / stablecoin-margined linear, COIN-M / coin-margined inverse). Enforces active/listed status, settlement consistency and venue-specific contract types. Exposes price tick, quantity step, minimum size, minimum notional and contract size as source decimal strings, not floating order quantities. Every instrument bears `liveExecutionGrant:false`, because listing is not execution certification.
2. `src/lib/veto-helix-market-universe.server.ts`: server-only HTTP fetch from **hardcoded, documented public venue endpoints**. 8s request timeout, bounded response bytes, 60s metadata cache, coalesced simultaneous requests, capped Bybit pagination, strict URL query validation. No credentials, signed orders or private database access. Unsupported/blocked venue data fail closed to an honest unavailable status.
3. `src/routes/api.helix-market-universe.ts`: public GET-only lookup, fixed `venue`, `segment`, `q`, `offset`, `limit` parameters. No order or private-account mutations.
4. `src/components/charts/veto-helix-market-universe.tsx` + CSS: searchable Binance / Bybit / OKX Spot, USDⓈ-M and COIN-M catalog with pagination, readable instrument minimum/tick/step/contract rules, source timestamp, partial page indicator, and clear “not an order grant” status. Keyboard and 450px/800px responsive support. Abort stale requests when the selected venue changes.
5. Member HELIX route has its own `Markets` tab; public Research Explorer offers the same market discovery on demand, without opening paid trading controls.
6. `src/components/charts/veto-helix-runtime-pulse.tsx`: read-only owner-scoped `/api/charts-live?view=futures-ledger` preview of the last 3 validated HELIX Futures ledger events. The existing managed Futures ledger remains the primary details view; Spot order history remains within Exchange Hub. A record count does not imply profitable performance.

### Critical implementation boundary

This release **does not** permit HELIX to trade every listed pair or every venue/margin type. The existing managed live bot control currently supports configured market values `spot` / `futures` and the fixed base options BTC/ETH/SOL. Its server trade verification presently targets Binance mainnet for the managed spot/futures path, with independent owner/strategy/risk/release checks; COIN-M order execution is not yet certified. This new catalog is specifically an **analysis / discovery / preflight foundation** rather than a way around the existing server restrictions.

Before enabling any additional venue or symbol for trading, an engineering/release workstream must implement each contract's exact quantity unit, notional rules, margin asset, liquidation and funding mechanics, owner-scoped venue credentials, safe symbol filters, account-mode compatibility, isolation of keys, strategy-release authorization, verified exchange order receipts, reconciliation and emergency controls; then pass staged tests. Do not use the public metadata listing as an execution whitelist.

### Source references for field mapping (external exchange specs)

- Binance Spot public exchangeInfo: `https://api.binance.com/api/v3/exchangeInfo`
- Binance USDⓈ-M: `https://fapi.binance.com/fapi/v1/exchangeInfo`
- Binance COIN-M: `https://dapi.binance.com/dapi/v1/exchangeInfo`
- Bybit V5 instruments-info: `https://api.bybit.com/v5/market/instruments-info?category=...` (Spot non-paginated; Linear/Inverse cursor paginated)
- OKX V5 public instruments: `https://www.okx.com/api/v5/public/instruments?instType=SPOT|SWAP` (linear and inverse swaps separated by contract type)
- For Bybit and OKX, the UI uses generic USDⓈ-M/COIN-M categories to explain margin direction; venue terminology remains linear/inverse and underlying token settlement must be verified.

### QA and missing work

- Unit/contract tests added: `tests/veto-helix-market-universe-v26.test.mjs`, `tests/veto-helix-live-activity-v27.test.mjs`. Both registered with `npm run test:helix`.
- Actual market API requests from production, full CI, bundle/typecheck, real account API connectivity, Fold/mobile screenshots, pagination/network outage, actual order execution and Render production deployment are **not yet verified**.
- Parallel PR #913 changes the shared Exchange Hub. No shared exchange code or live trading policy was modified by this phase.
- Any claim that all Binance/Bybit/OKX pairs are live-executable, or that the newly listed COIN-M symbols can be traded immediately by HELIX, is explicitly **not** supported by the current code.

## Market classification and exact-owner UI access alignment — 2026-11-23

**Implemented in Draft PR #915 (not merged or deployed):**

- Added `src/domain/veto-helix-execution-path.ts`: pure read-only market/venue/segment classifier, with 9 combinations. Existing **conditional** managed execution pathways are limited to Binance `BTCUSDT`, `ETHUSDT`, `SOLUSDT` Spot and Binance USDⓈ-M perpetual; each path requires an independently verified owner-account connection, venue key, risk mandate, host gate, signed strategy release and trade consent. A public market listing or merely having an implementation pathway grants **no trading permission**. All Bybit/OKX and COIN-M listings, and unapproved symbols/settlement combinations, remain research discovery in this scope.
- HELIX Markets UI now includes an accessible optional 3×3 matrix (Binance / Bybit / OKX × Spot / USDⓈ-M / COIN-M) for navigation. Shows a conservative pathway assessment for each selected instrument without offering an unsafe “Trade now” action. Default layout stays compact with expandable depth for professional users; responsive down to 360px.
- Identified and fixed a real divergence between frontend member gate and trading server: `src/lib/veto-helix-paid-access.server.ts` already recognized a strictly exact-owner, server-configured HELIX pilot grant, but the initial UI had accepted only a paid billing snapshot. New read-only authenticated `GET /api/helix-access` delegates to the **same** `checkHelixPrivateAccess(owner.id)` function used by managed live execution. Response is private/no-store, validates exact logged-in Charts owner and carries `liveOrderAuthorized:false` unconditionally.
- `VetoHelixMemberGate` now validates this server response by expected response shape and source marker, accepting paid or explicitly allowed pilot owner states without accepting client-controlled plan flags, metadata, arbitrary JWT user claims or local storage. Failure remains closed and preserves separately controlled protective `bot-emergency` access for existing owner runs.
- Original `verifiedHelixDisplayAccess` remains as an auxiliary billing snapshot parser only; **never** use it as the UI or real trading authority.
- Added `tests/veto-helix-execution-path-v28.test.mjs` and `tests/veto-helix-server-access-v29.test.mjs`, and aligned existing v24 tests; all are registered in `npm run test:helix`. Source-integrity inspection: 37/37 assertions PASS. They have **not** run as executed Node/TypeScript tests.
- Reviewed external venue API documentation for Bybit V5 instrument pagination and fields, OKX V5 coin versus USDT-margin contract fields, Binance COIN-M contract sizing. This did not lead to a new exchange execution certification.

**Important next acceptance gate:** real build and test run against the branch (typecheck, route tree generation, `test:helix`, other Charts tests), authenticated member + exact-owner pilot + signed-out + expiry + billing outage UI QA, 360/390/Fold/desktop visual QA, safe read-only provider polling and source timestamp handling. Production and real order engine must stay on the existing release gates. Do not merge #913/#915 without reconciling shared module dependencies.

No trading authorization bypass, exchange key mutation, payment activation, Supabase schema write or Render deployment occurred during this stage.

## Owner-account execution diagnostics — 2026-11-23

- Added pure `src/domain/veto-helix-readiness-diagnostics.ts` and `tests/veto-helix-readiness-v30.test.mjs` (registered with the existing `test:helix` suite). Per-owner status is derived only from existing authenticated Charts exchange accounts, HELIX bot run records and the read-only dispatch host flags.
- The HELIX Execution Desk now exposes **collapsible, premium-quality per-account diagnostics** below the summary cards: connection state, observed HELIX run state, host state, whether the account is revoked, in emergency or requires further checks. Readiness never authorizes trades; it has no Start/configure/API-key-write functionality.
- Important semantic correction: the managed host flag currently describes **Binance** spot/futures infrastructure only. For Bybit, OKX, revoked accounts or unspecified bot market it displays NOT_APPLICABLE rather than implying host support.
- Browser session retrieval now catches rejected Auth session promises: an unavailable session shows error instead of hanging forever in loading. A signed-out user remains protected.
- Kept diagnostics in a collapsed `<details>` panel to prioritize actionable HELIX controls and avoid making the luxury command center look like a technical debug page. Account rows are capped at 8 and link back to Exchange Hub for a complete account list. Responsive behavior down to compact Fold layouts.
- Tests cover emergency priority, missing bot status, revoked accounts, no run, non-Binance dispatch incompatibility, cross-account isolation and negative authorization. These tests were added as source files but **not yet executed** against a full repository checkout because GitHub Actions continue to end with startup_failure before any job starts.
- All data shown here is owner-scoped and read-only through existing `/api/charts-live` GET endpoints. No live order, risk grant, Supabase mutation, Render deployment or GitHub merge.
