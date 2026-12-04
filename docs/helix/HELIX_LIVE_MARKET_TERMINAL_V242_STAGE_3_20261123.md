# HELIX Private V242 — Live Market Terminal / Stage 3
Date: 2026-11-23
Status: DRAFT integration candidate — no deployment or production switch.
Base: V241 stacked Draft PR #941 commit `a1357cb2297ca398e4a116b9d9ac7772280d99fa`.
Branch: `feat/helix-live-market-terminal-v242-20261123`.

## Owner brief / intended result
Make HELIX Private ($149/month) feel and function like a professional Live-first trading terminal. Retain all original VETO Live execution, exchange, risk, positions, journals, membership and Paper modules. Show actual venue-bound market observations with an interactive chart, not a fabricated profit graph or invented strategy signal. Work in a separate stage without collateral changes to other VETO subsystems.

## Delivered in code
1. `veto-helix-live-terminal-v242.tsx`: market terminal lazily mounted in the existing HELIX Live Execution Desk, above owner-scoped runtime diagnostics, bot controls and Futures ledger; no rendering for non-HELIX Account use.
2. Calls the existing public Charts `fetchChartMarkets` discovered catalogue, then the same `fetchCandles` adapter used by VETO Charts. No hard-coded BTC/ETH/SOL whitelist. Source support in this slice is **Hyperliquid** (including its reported HIP-3 namespace and spot instruments) and **Binance** Spot/USDM already supported by Charts. This does **not** claim Bybit/OKX candles are implemented in this terminal.
3. `veto-helix-chart-source-v242.ts`: strict venue + market + instrument identity validation. Binance Spot versus USD-M and HIP-3 namespace cannot silently collapse into the wrong chart or execute on the wrong venue. Only exchange-reported instruments are selectable.
4. Actual observed OHLCV candle visualization in SVG, up to 56 validated closed bars, with candlestick hover inspection, price axis, date axis, volume columns and responsive mobile layout. Source / interval / instrument / observed close time are explicit. This is **not a live tick feed**.
5. Timeframes 5m / 15m / 1h / 4h / 1d; venue, segment, asset-class, search and instrument filters (crypto, equity-linked, index-linked, commodity-linked, HIP-3). A HIP-3 label describes a research derivative classification, not ownership of an underlying stock/commodity. Sources are never substituted following failures.
6. Reuses `analyzeAutoChart` (validated closed bars only), `buildChartSourceReceipt` (freshness/stale/error), `nextChartCandlePollDelay` (bounded polling). Shows RSI14, ATR14, observed regime and confirmed support/resistance **only when source is current**. Failure/invalid/stale means unavailable or old observations, never a trade signal.
7. LONG / SHORT / WAIT displayed as a **non-actionable taxonomy**, not as actual HELIX-issued decisions. For genuine member decisions, orders, fills, position and risk checks, users retain their existing server-backed operator modules below the market panel.
8. Scoped Obsidian/Graphite/neutral + restrained Burgundy CSS. Mobile widths 650 / 360, tablet 1200; accessible controls, focus and reduced motion.
9. `veto-helix-live-terminal-v242.test.mjs` includes exact source identity fixtures (including HIP-3), market discovery beyond 3 coins, module wiring, non-fabrication and safety invariants; added to canonical `npm run test:helix`.

## Explicitly unchanged
- Existing server `/api/charts-live` auth, `checkHelixPrivateAccess`, owner scope, strategy authorization, exchange credentials, live order dispatch, risk, halts, fees, trade reconciliation.
- Existing `VetoLiveBotControls`, `VetoManagedFuturesLedger`, `VetoHelixRuntimePulse`, `VetoHelixVenues`, HELIX Paper and membership views.
- Supabase, payments, Render LABS, production domain, background workers and trade flag configuration.
- No built-in chart toggle authorizes orders. Historical Binance/Hyperliquid candles cannot prove account fills, HELIX model decisions, PnL or exchange permissions.

## Current user journey
`/helix-private` → Live selected by default → HELIX Market Terminal observed bars → account-specific runtime/bot execution & ledger → position/risk/exchange workspaces.

The new market monitor is the foundational terminal module, not proof that a unified professional order-entry/portfolio chart has been completed. V242 uses an existing observed-candle adapter only; its venue list is limited to markets supported by this adapter.

## Release / acceptance gate
- [ ] Run `npm run test:helix` and compare all prior HELIX contracts with V242.
- [ ] `npm run typecheck`, `npm run typecheck:charts` and Nitro/Vite SSR release build.
- [ ] Actual browser source tests: valid Hyperliquid candleSnapshot; Binance Spot and USDM; HIP-3; no cross-venue fallback; 429/451/timeouts; no catalogue/no candles; invalid OHLCV; halted/offline and resumed browser; stale source marker.
- [ ] Test dynamic refresh and no stale state when instrument, timeframe, scope or user changes.
- [ ] Browser 320/360/375/390/430/600/700/820/1024/1440, Fold narrow/unfolded; responsive chart touch/keyboard, locales RU/EN, contrast and reduced-motion.
- [ ] Authenticated owner readout, membership loss and switching; no private details leak; stopped bot never implied to flatten exchange position.
- [ ] Reconcile #940 and #941 stacked branches and concurrent #913/#935/#939 market/exchange modifications.
- [ ] Only Render LABS isolated QA first; production after verified tests and separate explicit release decision.

## Next stage
Unify account/venue-selected market with operator positions/actual decisions, inspect authentic order receipts, funding, fees and safety controls. Reuse market and account selection rather than conflating market research candles with live trading identity. Expand providers only with working venue adapters and source verification. No new real-order capabilities are enabled in V242.
