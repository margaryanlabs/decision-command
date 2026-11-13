# VETO Charts V151 — HIP-3 multi-asset explorer (isolated feature branch)
Date: 2026-11-13
Base: feat/charts-v150-product-hardening-20261112
Status: CODED, NOT QA-CERTIFIED, NOT DEPLOYED

## Goal
Extend the existing consumer Charts market picker; do not spawn a duplicate terminal or connect the institutional Supabase.
Phase 1 adds Hyperliquid builder-deployed perpetual DEX (HIP-3) discovery and chart data for exchange-listed markets.
This phase does **not** integrate conventional cash equities, SIP/NASDAQ data, Binance spot, FX feeds, or brokerage execution.

## Market contract
- Canonical instrument id for chart transport = EXACT Hyperliquid `coin`: `BTC` (native perp), `@107` (spot), `xyz:NVDA` (HIP-3).
- Provider and type must never be silently collapsed into base ticker (`NVDA` is not `xyz:NVDA`).
- Discover native `meta`, `spotMeta`, `perpDexs` and then each listed builder DEX `meta` with `dex` supplied.
- Use full prefixed coin in `candleSnapshot` and `l2Book`; use `allMids` with `dex` for HIP-3.
- Do not accept delisted markets. Cap builder DEX requests at 24 and mark a truncated registry as partial.
- On API/partial failures present DEGRADED coverage; never invent markets or candles.
- Source listing is discovery only; validated candle history, oracle quality, market rules, trading-hours differences and venue entitlements are separate approvals.
- Asset categories are conservative discovery hints from known ticker names. Unclassified products remain generic HIP-3.
- All stock/ETF, index/basket and commodity categories within this branch refer **only to perpetual derivatives**, not shares or commodity ownership.

## UI/behavior
- One VETO Market Explorer, with spot/perp tabs, asset classes, text search, favorites, recent, source health and retry.
- HIP-3 tickers show as contracts, not ordinary spot pairs; never use a crypto coin logo for a stock-linked perp.
- Unverified metadata disables selection; persisted HIP-3 symbol retains non-crypto risk classification during loading.
- Existing generic closed-candle analysis and chart research remain; the proprietary VETO Decision Surface and Paper Bot are explicitly disabled on HIP-3 until there is an appropriate instrument-specific quality and risk/execution contract.
- No fake prices, inferred funding, stock price equivalence, unsupported trades, backfilled fills or profit forecasts.

## Files
- `src/domain/veto-market-catalog.ts`: DEX registry and canonical HIP-3 identity, conservative classification, search.
- `src/data/market/market-intelligence.ts`: live market discovery, partial coverage and HIP-3 allMids.
- `src/components/charts/veto-charts-experience.tsx`: coverage truth, safe selection, observational/paper gating.
- `src/components/charts/veto-market-picker.tsx`: class filters, truthful identity and disabled unverified rows.
- `src/components/charts/veto-market-explorer.css`: existing VETO styling, compact mobile horizontal filter.
- `tests/veto-charts-v151-hip3.test.mjs`: isolated API mocks and safety tests.
- `package.json`: test hook in `prebuild`.

## Required checks before integrating
1. `npm run test:charts-multiasset-v151`
2. `npm run typecheck:charts`, plus standard `npm run typecheck` as applicable.
3. Existing `npm run test:charts-freshness-v51`, `npm run test:charts-market-links-v74` and `npm run test:charts-market-price-v53`.
4. Run the existing Charts SSR/Render QA build on a throwaway preview; inspect /veto-charts with real browser (320, 390, 829 and desktop).
5. Confirm real public HIP-3 metadata and candleSnapshot behavior, CORS/retry/timeouts and 429 rate-limit recovery; no "READY" from stale/partial catalog.
6. Check BTC native and a spot pair still retain original candles/favorites/replay; test HIP-3 market/interval changes and browser back.
7. Confirm Paper entry and crypto-specific Decision Card stay hidden for HIP-3 even when metadata is unavailable or reloads.
8. Verify downstream hyperlinks and overlays don't claim fully validated HIP-3 trading signals.
9. Inspect source/data usage permissions and redistribution terms for a commercial user-facing product.

## Deliberate non-goals and release firewall
- No new Supabase tables/migrations, keys, service creation, Render/DNS change, main branch merge, billing, portfolio or real-money execution.
- Do not publish alongside unmerged community/academy/commerce without the central release coordinator's integration audit.
- After HIP-3 QA: prioritize a separate Binance spot/USDT integration with a venue-scoped canonical instrument id, live and historical mapping, fee semantics and explicit provider license checks.
- Later: conventional equities/ETFs and indices through a licensed equity data provider; never label the HIP-3 stock perpetual as a NASDAQ share.

## External API contracts
- Hyperliquid documentation: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
- Asset mapping: https://www.hyperliquiddocs.io/for-developers/api/asset-ids.html
