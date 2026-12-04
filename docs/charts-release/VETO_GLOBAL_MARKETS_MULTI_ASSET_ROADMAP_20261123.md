# VETO GLOBAL MARKETS — multiproduct analytics rollout
Date: 2026-11-23. Product: **VETO Charts + VETO Markets**, not the separate VETO Intelligence research database.
Branch: `feat/veto-charts-global-markets-research-20261123`.
Upstream release at branch start: `c92025711cd465c2ad50cdaf48a227d0bace455a`.
Separate/parallel: PR #913 exchange truth, PR #910 Eye, HELIX Private, language/responsive and release projects.

## Product decision

VETO is not crypto-only. The correct order is **market data → research and comparisons → full chart source authority → broker account integrations → automated trading**, with independent acceptance for each market and broker.

Do **not** collapse the following into one toggle:
1. An asset is visible in the market **catalogue**.
2. A dated, licensed **reference** exists (ECB / FRED context).
3. Provider-verified **OHLC or quote history** is available.
4. VETO's asset-specific **analysis** has sufficient source evidence.
5. A broker account has separately proven **trading** permission.
6. HELIX has an explicitly approved and tested **strategy and live order** release.

## Phase 1 — implemented in this branch, not yet deployed

- Expanded the global catalog from 38 to 89 instruments: major/minor FX crosses, U.S. equities, ETFs, U.S./European/Asian cash indices, energy and metals.
- Added an official **ECB daily reference FX** source for supported pairs. Forex crosses are derived from **same-date ECB euro reference rates only**. A reference observation is **not** an OHLC candle, executable bid, ask, spread or intraday price. We explicitly link the ECB and disclose the transformation.
- Built a **server-only Twelve Data** OHLC adapter for stocks, US ETFs, explicitly mapped indices, XAU/USD and XAG/USD and FX intraday. It requires both `VETO_CHARTS_TWELVEDATA_API_KEY` and `VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED=true`; disabled by default. No key is bundled or sent to browsers. Source identity, instrument type, timestamp, timezone, order, uniqueness, OHLC validation and completed-bar logic are checked. Index symbols are verified against provider metadata; WTI/Brent futures are intentionally not guessed.
- New GET-only `/api/charts-multi-asset?symbol=EURUSD&interval=1day` returns source-linked observations and deterministic historical readouts. Rejects unknown symbols, intervals and missing licensed feed; does not write positions, orders, subscriptions or exchange credentials.
- Integrated a prominent **Multi-Asset Research Desk** in `/_shell/markets` before the existing crypto-focused featured decision and a corresponding historical research panel in `/_shell/asset/$symbol`. It shows a source-linked observation line chart, close/reference value, one- and twenty-observation change, non-annualized realized volatility, MA20/MA50, 20-point drawdown, market-specific drivers and source/limitations. No LONG/SHORT, no estimate of execution or backtested profits.
- Included `tests/veto-charts-global-markets.test.mjs` in the release QA pipeline. Tests are **committed but execution is still required**.

**Important:** This is a new public Markets / Asset Intelligence analytics surface, not yet a first-class instrument inside the existing VETO Charts crypto trading canvas. The latter assumes Hyperliquid/Binance source identities and must not silently interpret `EURUSD`, `SPX` or `XAU` as Hyperliquid/crypto perps.

## Phase 2 — licensed true market history and deeper research

- Verify Twelve Data exchange/symbol and plan-level coverage; confirm external-display, non-display analysis, storage/redistribution rights **for every instrument** (especially real-time US securities and indices). Official docs: https://twelvedata.com/docs ; https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage ; https://support.twelvedata.com/en/articles/5745849-timezones
- Separate data permissions: EOD/delayed vs real-time, quotes vs history, redistribution vs private research, display vs algorithmic use. Ensure the public license flag reflects the actual agreement, not merely a valid API token.
- Validate provider bar data on Render LABS with source timestamps and 429/451/network faults. Confirm exchanges/market types. Add stock splits/dividends corporate actions and correct adjusted vs unadjusted series labels. No futures continuous contract without a documented roll methodology.
- Add asset calendars/timezones: London, New York, Tokyo, stocks pre/post market, FX Sunday reopen and weekend, commodities settlement/roll. Never render a closed market as a stale live feed, or fabricate volume for OTC FX.
- Add real bid/ask and spread where the feed supplies them, and mark mid/reference as non-executable. Expand 120 bars to a properly paginated history pipeline, then build institutional-grade multi-timeframe chart and comparisons.

## Phase 3 — VETO Charts and AutoCharts are genuinely multi-asset

- Refactor symbol identity to canonical `DATA_PROVIDER:ASSET_CLASS:INSTRUMENT`, with an explicit **tradable vs non-tradable** instrument type, market hours and denomination. Examples: `TD:FX:EURUSD`, `TD:STOCK:AAPL`, `TD:ETF:SPY`, `TD:METAL:XAUUSD`, `TD:INDEX:SPX`. No cross-provider impersonation.
- Plug the verified research feed into the existing canvas, touch/zoom/pan, comparison view, drawing tools, indicators, levels/AutoCharts and risk-research surfaces **without making any crypto-only execution assumption**.
- Asset-specific analytics: FX session/regime, bank policy divergence, real yields, surprise-index events, cross-currency/volatility; equities earnings/valuation/sector breadth; gold real yields/DXY/flows; indices breadth/leadership/futures versus cash basis; energy inventory, OPEC and curve context.
- Cross-Market Eye: causal hypotheses and falsification checks; BTC ↔ dollar ↔ real yields ↔ gold ↔ S&P correlations with explicit window sizes and aligned timestamps, no causal certainty from correlation.

## Phase 4 — broker infrastructure, not automatically enabled

**Forex:** prioritize cTrader Open API (broker-account OAuth and app approval), OANDA v20 in supported account divisions, and **optional** MT5 expert-advisor bridge on a managed Windows VPS after technical/legal review. Standard broker-specific `Account → Instrument → Quote → Risk Mandate → Draft → Preview → Send/Cancel → Provider fills → Reconcile → Halt`. See https://help.ctrader.com/open-api/ and https://developer.oanda.com/rest-live-v20/introduction/ .

**Stocks and ETFs:** IBKR TWS/IB Gateway or supported Web API with account permissions and subscriptions; OAuth/distribution eligibility cannot be assumed for individual customers. See https://www.interactivebrokers.com/docs/web-api/introduction . Stocks and ETFs are feasible, but broker integrations are a separate product phase.

**Metals and indices:** broker may offer spot metal, CFD, exchange-traded futures or ETF shares. Each is a different contract with different legal availability, multiplier, margin, expiry, roll and PnL. `XAU/USD` reference, CME GC futures, and `GLD` shares are NEVER treated as one executable instrument.

**Bot authority:** no HELIX Forex LIVE orders until signed account permission, private vault/token rotation, consent, lot/pip-size precision, financing/swaps, currency conversion, leverage/margin, gap/spread limits, max loss, session handling, protective orders, idempotent client order ID, reconciliation, offline/restart recovery, emergency stop and paper/demo/live acceptance per venue. No real orders enabled in Phase 1.

## QA and release gates

1. Run `npm run test:charts-global-markets`, `npm run typecheck:charts`, server typecheck, `npm run build:charts-server-v124`, and full `npm run qa:charts-v134-candidate`; examine all errors. Do not claim tests passed based on source inspection.
2. Hosted FX: compare ECB single USD reference and USDJPY derived pair on **identical dates**. Verify the service returns official daily reference observations, not candles/quotes; verify date/source attribution and no synthetic data on outages.
3. Hosted licensed feed (once negotiated): correct symbol/asset class, metadata type, timezone and completed OHLC; confirm API token is inaccessible in JS, logs, query URLs and error JSON. Test unavailable market/401/403/429/451, duplication, stale/missing volume, provider source mismatch, weekends/DST.
4. UI: desktop, tablet, 320/360/375/390/430/600/700/820/1024/1440 and Samsung Z Fold-style layouts; verify keyboard controls and responsive SVG. Browser navigation from `/markets` to `/asset/EURUSD`, `/asset/NVDA`, `/asset/GLD`.
5. Reconcile parallel PRs #910/#913 and current release HEAD. No force-push, no unrelated deployment or shared Supabase/Auth/billing/exchange changes.
6. Production only after source proof, license authority, passing tests and Render LABS smoke. The changes are not **already deployed** merely because a PR exists.

## Truthful public messaging

- Catalogue assets without feed show **data not connected**, never a made-up number or signal.
- ECB FX = dated official **daily reference**, not FX trading price.
- Twelve Data = licensed source only when a real rights-approved key is configured.
- SPX/NDX = cash indices, not automatically traded; SPY/QQQ = ETF shares.
- No auto-trading claim for FX, stock, ETF or commodity until separately released and verified.
