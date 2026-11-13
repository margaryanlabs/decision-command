# VETO Charts V152 — Binance Spot and USDⓈ-M Futures market data
Date: 2026-11-13
Branch: feat/charts-v152-binance-spot-usdm-20261113
Base: feat/charts-v151-hip3-market-explorer-20261113
Status: CODED / NOT EXECUTABLE-QA CERTIFIED / NOT DEPLOYED

## Scope
Adds a **separate read-only provider path** for Binance Spot and Binance USDⓈ-M perpetual symbols.
Preserves Hyperliquid core, HIP-3, symbol selection and the existing Charts SSR architecture.
No changes to the institutional Decision Command worker, consumer Supabase schema, payments, routes or production Render service.

## Provider truth
- Binance Spot discovery: `GET https://data-api.binance.vision/api/v3/exchangeInfo`
- Binance USDⓈ-M discovery: `GET https://fapi.binance.com/fapi/v1/exchangeInfo`
- Filter status `TRADING`, Spot pair/permissions and Futures `contractType=PERPETUAL`, coin underlyings only.
- Canonical IDs: `BINANCE:SPOT:BTCUSDT` vs `BINANCE:USDM:BTCUSDT`. NEVER map to `BTC` (Hyperliquid native perpetual) or `xyz:BTC` (HIP-3).
- Base and quote come from exchange metadata, never guessed by splitting the symbol name. Example: `ETHBTC` -> ETH / BTC.
- Binance Spot candles: `GET /api/v3/klines`; USDⓈ-M candles: `GET /fapi/v1/klines`.
- Interval, limit, exchange identity, integer UTC bar times, inclusive close, finite positive OHLC, volume (including exact zero), trade count and ordering verified before analysis.
- Binance provider errors never fall back to Hyperliquid OHLCV or order books.
- Native Hyperliquid mid quotes and derivatives panels are disabled on Binance instruments.
- Catalog is only a listing truth. HTTP 200 can still mean insufficient/invalid candles; closed-bar analysis must fail closed.
- Binance source availability is separately recorded for Spot and USD-M.
- Existing 15-minute catalog refresh, retry/visibility bounds and 60-second candle polling still apply.

## UI
- Existing Market Explorer adds a venue filter (All / Hyperliquid / Binance), preserving spot/perp, asset categories, favorites, recents and text search.
- Instrument identity always includes venue plus Spot vs USD-M Perpetual.
- Binance market research is **chart-only** until independent risk, funding, depth, strategy and cost models pass QA. Trading decisions and Paper Bot remain unavailable.
- Source receipt says Binance Spot/klines or Binance USD-M/klines; no false Hyperliquid label for verified Binance data.
- Do not show research-only exports or Hyperliquid-specific intelligence overlays on Binance.

## Commercial data rights gate (default OFF)
`VITE_VETO_BINANCE_MARKET_DATA_APPROVED=false` in `.env.example`.
This is an explicit operator gate, NOT a secret and NOT an authorization to redistribute Binance prices.
Enable only after independent legal/product signoff for public display, current API terms, geography restrictions, service-provider compliance and rate limits.
A feature gate is insufficient for enforcement of contractual rights: deployment must be reviewed separately.

## QA before merge or rollout
1. `npm run test:charts-binance-v152`
2. `npm run test:charts-multiasset-v151`
3. `npm run typecheck:charts`, `npm run typecheck`
4. `npm run test:charts-freshness-v51`, `npm run test:charts-market-links-v74`, `npm run test:charts-market-price-v53`
5. Build isolated Charts SSR preview with approval gate OFF first; verify unchanged Hyperliquid native Spot/Perp, HIP-3, auth, Paper, drawing and replay behavior.
6. For an authorized QA instance, enable gate on isolated Render service only, verify real Binance Spot/USDM discovery, CORS, 403/451 geo restrictions, 429, 5xx, abort/retry and no cross-provider quote fallback.
7. Verify live `BTCUSDT` spot vs USD-M candles are different source receipts and cannot be visually swapped. Test `ETHBTC` and cross pairs, narrow-width search and heavy/large catalogs.
8. Verify a Binance catalog failure revokes selection availability and current signal trust while allowing subsequent recovery; no stale Binance data presented as fresh.
9. Verify browser at 320/390/829/1440, mobile theme, keyboard, source clocks, empty states, permanent disabled paper/decision paths, revalidation after resume, and render rollback.
10. Confirm provider rights and user-facing source attribution before any commercial display.

## Next staged improvements (not in V152)
- Dedicated Binance REST + websocket quote adapter with true last/mid identity, depth and futures funding/OI (source-specific).
- Server-side rate limits/cache and optional backend aggregation for larger public audience.
- Provenance-native, fee-aware paper execution and per-venue strategy evidence.
- Proper equity-market provider for actual NASDAQ/NYSE listed shares and ETFs.
- Additional Binance products (dated futures/inverse contracts) require separate schemas, expiry/collateral and margin logic.

## Source references
- https://developers.binance.com/en/docs/products/spot/rest-api
- https://developers.binance.com/en/docs/products/spot/faqs/market_data_only
- https://developers.binance.com/en/docs/derivatives/usds-margined-futures/market-data/rest-api/Exchange-Information
- https://developers.binance.com/en/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data
