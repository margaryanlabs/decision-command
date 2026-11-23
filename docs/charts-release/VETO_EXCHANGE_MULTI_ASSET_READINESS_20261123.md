# VETO Charts — exchange and multi-asset truth gate
Audit date: 2026-11-23 (UTC). Base: `release/veto-charts-v134-production-candidate-20261111`, SHA `37cc32299233b1435b9d755aaf85e1e59c24c8c8`.

## Scope and limits
This is a **source audit and UI truth fix**, not exchange certification. No Render production/workspace configuration, vault keys, SQL, customer authorizations, orders, merchant flags or production deployment were changed. A merged PR, adapter, table or order-ACK is NOT proof of end-to-end LIVE trading. Verify the actual deployed SHA and signed, owner-scoped receipts separately.

## Capability matrix: the four distinct product levels
| Venue/market | Read-only market observations | Customer account/API | Testnet / demonstration | Customer LIVE execution |
| --- | --- | --- | --- | --- |
| Hyperliquid | Native crypto and HIP-3 chart sources (verified source receipts) | Public-address observation | Existing Paper research only where source is admitted | No customer Exchange Hub API-order path demonstrated |
| Binance Spot | ExchangeInfo / finalized candles, quotes | Read-only Mainnet + server vault | Spot IOC adapter / guarded testnet | Binance pilot and managed Spot paths exist; account/product/risk/order release needed |
| Binance USDⓈ-M | Markets, candles, mark/index/funding/OI/depth | Binance Futures trade enrollment path | Preview + protected worker code | Worker/strategy/protection paths present; deployment, enabled market and signed execution receipt not independently certified |
| Bybit Spot | Venue Spot quote adapter | Mainnet verified read-only connection | Spot IOC adapter | No general customer Mainnet Spot enrollment path shown |
| OKX Spot | Venue Spot quote adapter | Mainnet verified read-only connection | Spot IOC adapter | No general customer Mainnet Spot enrollment path shown |
| Bybit / OKX perpetuals | Server market/risk adapter code, per-venue signed IOC path | No customer Futures enrollment proven in Exchange Hub | Not end-to-end certified | No customer Futures LIVE rollout proven |
| Kraken, Coinbase, KuCoin, Gate, Bitget, MEXC | Directory only for Exchange Hub | No key collection | No supported order adapter here | Not implemented |
| US shares & ETFs | Listed modules, feed/license dependency | No securities broker connection demonstrated | Research/context only | Not available |
| S&P/Nasdaq indices | Context / prepared module | No tradable index instrument by default | Research/context only | Not available |
| Gold XAU and FX | Prepared module / macro context | No metal/FX broker connection demonstrated | Research/context only | Not available |

**Do not equate:** exchange-linked equity perpetual `xyz:AAPL` with actual AAPL shares; XAU/USD spot reference price with a physically deliverable gold contract; index SPX with a directly executable security; provider WebSocket access with commercial redistribution rights.

## Evidence
- `src/lib/veto-charts-spot-venues.server.ts`: verified Spot credentials, quotes, IOC, reconciliation, Mainnet read-only probes (Binance/Bybit/OKX).
- `src/lib/veto-charts-live-execution.server.ts`: per-owner encrypted vault, pending-state reconciliation, Binance managed Spot/Futures enrollment, signed worker release checks.
- `src/lib/veto-charts-perpetual-markets.server.ts`, `src/lib/veto-charts-perpetual-orders.server.ts`: Binance/Bybit/OKX market snapshots, signed IOC paths.
- `src/routes/api.charts-live.ts`: Mainnet read-only for three CEX venues, managed Spot/Futures enrollment for Binance.
- `src/data/market/binance-markets.ts`, `src/domain/chart-venue-capabilities.ts`: precise Binance Spot/USDM and Hyperliquid/HIP-3 chart identity, evidence-scoped features.
- `src/domain/asset-catalog.ts`, `docs/VETO_MARKETS_V197.md`: US stocks / indices / gold / FX definitions, module/context states; not standalone certified live trading.
- `src/components/charts/veto-charts-live-trading-lab.tsx`: ten-venue directory, three supported Spot testnet adapters, new expandable capability matrix; server-driven Mainnet status instead of blanket banner.
- PRs: [#870](https://github.com/margaryanlabs/decision-command/pull/870), [#863](https://github.com/margaryanlabs/decision-command/pull/863), [#887](https://github.com/margaryanlabs/decision-command/pull/887), [#889](https://github.com/margaryanlabs/decision-command/pull/889), [#895](https://github.com/margaryanlabs/decision-command/pull/895).

## P0 — finish supported crypto venues before promising more
1. Confirm Render LABS deployed SHA, selected workspace, existing dedicated HELIX worker and isolated database; compare release branch before any deploy. Verify vault / service identity isolation and background worker idle/heartbeat. No printed secrets.
2. Establish venue-by-venue real connectivity: public catalog/quotes, authenticated balance/permission/account UID, network/testnet identity and IPv4 allowlist; disable unsupported modes rather than guess. Run both authenticated users' ownership/RLS tests.
3. Binance Spot: full preview → claim → exactly one signed order → provider ACK → fills/fees → terminal state → ledger reconciliation, plus cancel/partial/timeout/duplicate/restart tests. Do not mark LIVE complete without receipts.
4. Binance Futures: separate account UID / Futures permissions, contract filters, position mode, isolated margin, leverage, liquidation and funding risk, protective exit/stop guarantee, fill reconciliation, forced-exit and worker restart tests. No automatic LIVE rollout from a chart decision alone.
5. Bybit/OKX: provide separate mainnet Spot trade-key enrollment and Futures enrollment **only after** server-side permissions, market filters, trade and reconcile adapters, isolated account-key permissions, hosted QA and jurisdiction/provider checks are implemented. Never reuse read-only keys as trading keys.
6. Extra venues: prioritize Kraken + Coinbase, then Bitget, Gate, KuCoin, MEXC. Each is its own signed adapter, identity contract, limits, time sync, testnet/support reality, recovery and revocation package. Unsupported should stay non-clickable, with accurate label.
7. Produce a runtime-origin matrix with latest tested timestamps per venue, market, account permission, source health, quote freshness, worker dispatch and execution receipt; distinguish NOT_CONFIGURED / UNAVAILABLE / TESTED / CERTIFIED / LIVE_ACTIVE.

## P1 — add multi-asset observation, not pretend every instrument trades
**Recommended first symbols:** AAPL, NVDA, MSFT, AMZN, GOOGL, META; SPX / NDX reference series; XAU/USD; EUR/USD, GBP/USD, USD/JPY; XAG/USD and WTI second wave.

Pipeline: provider agreement and data rights → canonical `<provider>:<asset-class>:<instrument>` → market hours/calendar + currency + corporate actions/roll adjustment → closed OHLCV/quote validation + source timestamp → compare/AutoCharts/Decision research → risk model by asset class → broker routing as a separately authorized project.

Potential feed choices, not yet connected here:
- Massive stock/index REST and WebSocket: https://massive.com/docs/ ; business redistribution rights are separate from an individual API subscription: https://massive.com/knowledge-base/article/how-can-i-redistribute-massives-market-data
- Twelve Data equities/FX/XAU: https://twelvedata.com/docs and https://twelvedata.com/market-data ; public/commercial redistribution requires the appropriate agreement: https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage
- OANDA v20 for eligible account-based FX/CFD execution, not interchangeable with an anonymous FX price feed: https://developer.oanda.com/rest-live-v20/introduction/

Use research-only / context-only labels until licensed market observations are real and of known latency. Futures commodity contracts require contract multipliers, expirations, roll logic and exchange-specific margin; spot XAU is not a CME GC contract.

## Definition of Done
- One source-of-truth capability contract for each venue × instrument × operation; no UI-ready setting unlocks a server permission.
- Authenticated Mainnet account test (read-only), signed permissions and separate trading enrollment.
- Reconciliation and idempotency under timeout, 429/451, disconnect, stale data, partial fills and key rotation.
- Clean two-owner RLS and per-account emergency stop; auditable order-id → exchange-id → fills/fees → statement.
- Real production health, worker/DB inspection, release flags and completed CI + Chromium + Fold/phone/tablet/desktop UI.
- Explicit license proof and production source receipts for noncrypto display; **trade execution remains separate**.
- Run `npm run test:charts-live-spot`, both TypeScript checks, SSR build, `npm run qa:charts-v134-candidate` and live-origin QA before promoting this or parallel PRs.

**Status as of this audit:** UI truth changes are in an isolated Draft candidate; neither all exchanges nor all asset classes are verified in production.
