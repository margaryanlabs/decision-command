# VETO POSITIONING & PRODUCT TRUTH — 2026-11-23

Status: **Marketing-copy Draft PR / NOT production-certified**

## Problem and customer evidence
Independent AI-search answers repeatedly reduce VETO Intelligence to Hyperliquid charts, risk calculator, Paper trading and a journal. Those summaries reflect public information architecture, not a complete verified audit of the private terminal.

Existing headline metadata emphasized "Crypto Charts, Risk & Paper Trading" and a Hyperliquid-only sample. VETO Bots and HELIX led with their Paper ledger. This produces a misleading impression that simulation is the entire product.

## Approved positioning hypothesis
**VETO Intelligence — Trading Decision Intelligence**:
source-linked market context -> explainable LONG/SHORT/WAIT scenarios -> falsification/challenge -> Risk Firewall -> strategy validation -> attributable outcome and Decision Memory.

Distinct product stories:
- **VETO Charts:** interactive markets, AutoCharts, structure, multi-timeframe context and transparent decision evidence.
- **VETO Eye:** event and market context with source timestamps and independently verified measurements.
- **VETO Bots:** strategy templates, validation, forward simulations, risk and activity history.
- **HELIX Private:** separate advanced research and risk-mandate workspace, simulation history and exchange/execution-readiness controls. Do not imply autonomous profitable LIVE trading.

**Positioning is a hypothesis to test, not proof of a unique algorithm or financial edge.** TradingView, TrendSpider and TradesViz overlap significantly with autoanalysis, strategy testing, bots or journals. Any comparative claim must be validated feature-by-feature against public vendor documentation and reproducible demos.

## Naming and disclosure policy
- Customer-facing marketing: **VETO Bots**, **Strategy Validation**, **Decision Intelligence**, **HELIX Research Engine**.
- Mode selectors: **Simulation** / **Live Preview** (do not imply available LIVE trading).
- In simulation details, position/fill/PnL metrics, onboarding, pricing and risk disclosures: prominently state **SIMULATED / VIRTUAL CAPITAL / NO REAL EXCHANGE ORDERS**.
- Keep `paper` database keys, route query values, APIs, ledger fields, test fixtures and historical citations stable; marketing rebranding must not break accounting semantics.
- Never relabel simulated performance as "verified live results", and never promote disabled order dispatch as enabled.

## Source/feature truth matrix for public coverage pages
| Venue | Distinct capabilities known from source or PR history | Not verified here |
|---|---|---|
| Hyperliquid | market-data observations and the historical demo | live account trading via VETO |
| Binance | Spot adapter; guarded read-only mainnet connection code; restricted pilot work | public live Spot/Futures execution |
| Bybit / OKX | Spot adapter; read-only mainnet connect work | public live execution |
| Kraken / Coinbase / KuCoin / Gate / Bitget / MEXC | catalog candidates | full active integration |

One row for each of: chart-data feed, account connection, simulation, testnet, LIVE execution, spot, perpetual/futures. A marketing logo is not a connectivity certification. Determine deployed behavior via authenticated & anonymous production QA, not source alone.

## Shipping sequence
1. **P0 Truth audit:** pin Render LABS exact deployed SHA, verify instrument/venue selection; distinguish source presence, feed readiness, protected account connection and real order execution. Record tests and failure states.
2. **P0 Copy / discoverability:** titles and descriptions (English primary, Russian), landing story and Bots/HELIX headings; ensure 16-language fallback remains truthful. Do not overwrite active locale and Eye/HELIX PRs. This Draft PR covers a bounded subset.
3. **P0 Public feature coverage:** accessible Markets & Exchanges matrix, VETO Charts/HELIX capabilities and honest demonstration; keep canonical/hreflang and structured data consistent with real status.
4. **P1 Proof Center:** closed-bar source provenance, strategy research methodology, reproducible examples, costed forward-simulation metrics; independent reviews where obtained. Clearly distinguish historical, simulated and LIVE.
5. **P1 Pricing:** tier-by-tier feature comparison grounded in server entitlements; customer journey from decision demo to workspace. Never suggest checkout works if SKU is disabled.
6. **P1 AI-search validation:** record the exact ten frequently asked questions, blind-test with Google/Claude/ChatGPT + citations, correct factual errors; monitor index coverage and attributable organic conversions.

## Release & QA gate
- Diff against current release branch immediately before merge, particularly open SEO PR #865, VETO Eye PR #910 and parallel current Charts work.
- Verify all changed copy with `node --test tests/veto-product-positioning-truth.test.mjs`.
- Mandatory TS/SSR build and production candidate suite on Render LABS, plus EN/RU/other-locale checks on 320/390/Fold/desktop, price/mode status accuracy, source & link smoke, crawl output and pricing protections.
- No Supabase, payment, exchange key, LIVE-order, environment, domain or deployment mutations in this copy-only change.
- Hold release until QA evidence is attached and approved; opening/merging PR is not a production deploy.

## Measures of success
- Independent question test: accuracy of market/venue coverage, HELIX identity, simulated vs LIVE and plan capability, with source citations.
- Visitors who can explain the unique decision workflow after seeing the homepage.
- Organic visits to VETO Charts / HELIX and completion of real, permissioned Free exploration.
- Evidence-backed retention and paid conversion, not promises of profit.
