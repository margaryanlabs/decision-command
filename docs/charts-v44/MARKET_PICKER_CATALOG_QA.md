# VETO Charts V44 — full-catalog ranking and P0 release checklist

Date: 2026-11-06. Isolated branch from V43 PR #719 head `ed9913028bf0760c916111082b6d1ff8bbef4594`. No main merge, production deploy, server trading, user-data migration, or billing change.

## User-facing bug fixed

V43 Market Explorer searched the correct full Hyperliquid market list but, with an empty search box, selected the first 100 symbols *before* sorting by favorites/recent usage. A starred symbol near the end of a large exchange catalog therefore disappeared from the default picker. Its source was available, but the visual ranking made it practically inaccessible without a manual query.

V44 uses `selectMarketPickerResults` to:
- Filter the full exchange market catalog by Perp/Spot and search term.
- Rank all no-query matches by stored favorites first, recently selected markets second, preserving provider ordering within ties.
- Apply the 100-row UI limit only after ranking.
- Preserve exact/prefix ticker-search relevance independent of favorite selection.
- Return the true total number of matches, display `visible / total`, and explicitly explain when more results exist beyond the cap.
- Keep the API discovery coverage truthful: Hyperliquid native Perp + Spot only, not a global cryptocurrency provider.

## Added release regression

- `tests/veto-market-catalog.test.mjs`: new unit and source-contract cases for 170 symbols, favorite #170, recent #169, stable source order, capped count, ticker search, empty Spot result.
- `tests/veto-charts-market-explorer-browser.mjs`: provider metadata with 165 perp + 1 spot symbols; at both 390px and 1440px, star the 160th extra symbol, clear search and assert it becomes first, then verify capped-count disclosure and favorites-only filtering. Existing recorded-source, BTC restore and theme tests remain intact.

## Release gates, not assumed PASS

```sh
npm ci --no-audit --no-fund
npm run build:charts-render
npm run qa:charts:production
```

The exact V44 commit must complete native TypeScript, Node, security and real Chromium/Playwright interaction testing. Also verify physical Android navigation and search, monitor source failures, and check page performance with large listings.

At baseline V43, GitHub Actions returned `startup_failure` with no jobs, and Vercel previews reported `productionQa: NOT_CERTIFIED` (builder Chromium missing `libnspr4.so`). Those environment issues remain until successful runs prove otherwise. Do not treat this source change or a static preview READY as release certification.

## Next P0 after this bug

1. Obtain an independent runner that has Chromium OS dependencies and run the native release gate for the exact commit.
2. Finish mobile/desktop exploratory UX and keyboard/screen-reader QA, including 320px/390px/1440px layouts and market failure states.
3. Validate Spot and Perp candles across liquid, illiquid and new markets; preserve fail-closed source integrity.
4. Freeze one release candidate, collect evidence/screenshots, and open a controlled closed beta.
