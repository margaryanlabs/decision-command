# VETO Global · Cross-PR and data-source isolation — 23 November 2026

## Current basis

- **Production reference (untouched):** Render LABS Charts release `ffdffb47165f4820ff82f228d87a1c2f30c491fb`.
- **Global release candidate:** Draft #925, `bbb8531cd2d34151a0412e613a7731c427d16d95`; Includes Global Markets #918/#919, SEC Invest #920, Hyperliquid Scalp #921, Portfolio #922 and IPO #924.
- **Public spot branch:** Draft #927, `1044d2d56177f59603d7cc88ea544f0e795765e6`, additive to #925. Exchange-discovered Kraken/Coinbase USD spots; no static 3-asset ceiling.
- **This branch:** Stacked **on #927**, not the Render release branch. Adds World Bank WDI **annual country fundamentals**, which the existing projects do not provide.
- **Parallel #926:** Binance/Bybit/OKX Scalp book/trades and limited Chart flow surfaces. Touches `src/routes/_shell.markets.tsx`, Scalp and chart source/UI; this branch does **not** touch those files or replicate WebSocket order-flow/venue connector logic.
- **Parallel #910:** VETO Eye macro events, BLS US macro releases, news, causal relationship research; this branch does **not** touch EYE components/routes/logic.
- **Parallel #913/#915:** Exchange/HELIX capability and execution. This branch does **not** touch account, exchange, paper, live trade, authorization, pricing, or database code.
- **Parallel #923:** VETO AI model lab. This branch does **not** touch its model training/benchmark service.

## Exact files owned by this branch

- `src/domain/veto-world-macro.ts` — WDI annual observation & comparison validation.
- `src/lib/veto-world-macro.server.ts` — source-bounded, cached server reader with no key.
- `src/routes/api.charts-world-macro.ts` — GET-only directory and series.
- `src/routes/_shell.world-macro.tsx` — independent World Macro route.
- `src/components/markets/veto-world-macro.css` — route-scoped visuals.
- `tests/veto-world-macro.test.mjs` — validation/identity/date fixture checks.
- Additive **one-link** research navigation change in `src/components/markets/veto-multi-asset-research.tsx` and its stylesheet: same files as its **parent** #927; do not treat the stacked diff as an independent merge.
- `docs/charts-release/VETO_WORLD_MACRO_NO_DUPLICATE_20261123.md` — this report.

## Source and semantics

- API v2: `https://api.worldbank.org/v2/country?format=json&per_page=400&page=1` supplies an **exchange-independent global economy** catalogue, excluding aggregates.
- The four allowed WDI indicators are GDP growth, consumer inflation, current account/GDP and FDI inflows/GDP.
- Annual series are requested by **exact country ISO3 and indicator** for 2000–current year. Null years stay null and are excluded, not manufactured. Shared-year comparison uses the newest year **available for both** countries.
- Server validates accepted source payload, country, indicator, UTC year, positive/negative numeric values, duplicate year, result pagination and size. No credentials, broker orders, trading projections or simulated/live execution labels.
- Source attribution: **The World Bank, World Development Indicators (WDI), CC BY 4.0**, and links to the dataset/indicator. This is country/macro context, **not stocks, FX executable prices, a live quote, or a substitute for exchange feeds**.

## QA / integration status

- Fixture tests committed but have **not been executed** in this connector-only session. Required: `node --experimental-strip-types --test tests/veto-world-macro.test.mjs`.
- Next: `npm run typecheck:charts`, server typecheck, Vite/Nitro SSR build, integration suite and browser QA at 320/360/375/390/430/600/700/820/1024/1440, then physical Galaxy Z Fold 5.
- Hosted QA must exercise real WDI directory and annual series (multiple countries, all indicators, country with missing year, API outage, non-200, 429, data revisions). Verify raw WDI country ISO, indicator and annual year.
- Parallel merge gate: review current exact SHAs for #926, #910, #913, #915 and #927 again before cherry-picking; **do not squash unrelated histories or accept CI `startup_failure` as a passed test**.
- Do not change Render LABS production/domain, Supabase projects, payment routes, secrets, broker keys or LIVE execution.

**Reason for incremental scope:** while the future multi-asset terminal and professional OHLC history remain open, this isolated official-data source expands global economic coverage without duplicating the trading engine being developed in other chats.
