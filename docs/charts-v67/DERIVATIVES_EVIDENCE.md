# VETO Charts V67 — Derivatives Evidence, source-only integration

Base: V66 draft PR #742. Isolated read-only market context, not a Decision Engine change or live trading. Original OHLCV, Time Machine, Scenario Watch, Market Memory, institutional inference and VETO Intelligence workers remain unchanged.

## Implemented
- Existing VETO LIVE component lazy-loads a Derivatives view only when explicitly opened.
- V67 parsers/collector: Hyperliquid metaAndAssetCtxs (perps mark, OI base × mark, hourly funding), Binance USD-M premiumIndex + openInterest, Bybit USDT linear v5/market/tickers with venue-provided openInterestValue.
- Strict BTC/ETH/SOL perpetual allowlist, no cross-symbol substitutions.
- Each row shows instrument, venue, quote unit, open-interest notional, mark, native funding, observation timestamp and provenance; missing venues stay marked unavailable.
- Same-origin GET /api/charts-derivatives?symbol=BTC with 15-second in-process cache and bounded public-source requests.
- Static Vite preview has no API: client falls back to Hyperliquid ONLY; Binance/Bybit are not called in the browser.
- Server Binance/Bybit connectors DISABLED by default until operator verifies data-display/redistribution rights and regional availability. Operator flag: VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED=true. Code is not a license.
- Pure contract tests included in review build and strict QA scripts.

## Integrity boundaries
1. No aggregated OI across exchanges, no invented funding normalization or historical data. Contract units and funding periods can differ. USD and USDT are not treated as equivalent.
2. Hyperliquid context has no assured event timestamp; mark it RECEIVED, not EXCHANGE. Binance/Bybit timestamps are validated.
3. Observational only. No effect on BUY/SELL, admission, execution, risk, Replay, regimes or AI prompts. tradingAuthorized=false and replayEvidence=false.
4. No secrets, wallet access, database migrations or production deployment.
5. Source error or stale/mismatched payloads fail closed, not fake zeros.

## Acceptance before release
1. In a clean V67 checkout run: npm run test:charts-derivatives-v67, npm run typecheck:charts, npm run typecheck, npm run build:charts-render.
2. On supported Ubuntu run playwright install --with-deps chromium, npm run qa:charts:review-browser and npm run qa:charts:production.
3. Browser test VETO LIVE → Derivatives for BTC/ETH/SOL, fast symbol changes, spot, Replay, offline/online and stale feed at 390px/1440px.
4. Verify real provider samples, commercial display rights, API and CDN limits, and physical Android touch/viewport.
5. Supabase remains PAUSING and Sentinel not active; V67 does not activate them.
6. GitHub Actions startup_failure (zero jobs) is not a passing test. Source-pinned preview READY is not certification.

## Next scoped slices
- Historical OI/funding capture with source-time/contract identity, after storage and license review.
- Bounded execution CVD with coverage gaps.
- Read-only derivatives receipts within existing Decision Evidence Chain (not trading authorization).
- Frozen historical holdout benchmarking; missing data never imputed as certainty.

V67.1: deterministic, read-only VETO FUNDING CONTEXT compares **only funding signs** across fresh verified perps; no rate normalization, position inference, exchange-wide conclusion or order authorization.

Offline transitions and timed freshness checks retire previously shown OI/funding observations rather than retaining a stale OBSERVED badge.
