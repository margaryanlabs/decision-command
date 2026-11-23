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
| ClickHouse historic claim | VETO Intelligence / Decision Command | 674,802,060 historically reported rows, including market trades/books/derived features | reported 2026-10-10 | REQUIRES physical parts/count/retention/source-rights reconciliation | unverified current availability; do **not** expose public number |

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
