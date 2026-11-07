# VETO Charts V43 — Market Explorer & mobile visual correction

**Date:** 2026-11-06. **Scope:** draft PR #719 only; no main/production merge,
no financial orders, no paid host/domain changes.

## Changes actually committed

### Theme
- Removed the oversized V19 two-button theme group in the header.
- Replaced it with an accessible, 38px, icon-only sun/moon toggle with
  reversible dark ↔ light animation and reduced-motion behavior.
- Existing persisted theme selection and Android browser-chrome color are
  retained. No candles, Replay state or drawings are changed by theme.
- The existing real-browser V11 theme acceptance checks were updated to
  target the new button instead of the removed dual-switch controls.

### Markets
- Removed the hardcoded three-choice BTC/ETH/SOL dropdown.
- Added exchange metadata discovery from Hyperliquid
  `POST /info` `{"type":"meta"}` and `{"type":"spotMeta"}`.
- **All currently listed markets returned by those two source endpoints**
  can be searched, selected and requested via `candleSnapshot`, including
  authentic HyperCore Spot coin IDs (`@<spot universe index>` and the
  special `PURR/USDC` genesis pair).
- Market menu includes live source-status, search, Perpetual/Spot filters,
  a bounded 100-row result view (all received markets remain searchable),
  locally stored favorites and recently used pairs.
- Pair labels display the base and quote rather than exposing internal
  `@107` source IDs to the trader. Chart headings use human-readable names.
- Market identifiers are validated before restoring saved views, creating
  Watches or sending exchange requests. Delisted and malformed metadata
  are not offered.
- Partial catalog failures are explicitly disclosed; the three initial
  fallback markets are NOT represented as the complete crypto universe.
  Catalog request timeout is bounded at 15s.

**Important scope:** this is not a universal global cryptocurrency data
provider. It covers Hyperliquid's currently listed **native perp + spot**
markets. Additional exchanges and tokens with trustworthy OHLCV are a
separate multi-provider build stage. Newly listed or illiquid assets can
return too few candles for supported VETO analyses; the existing
fail-closed insufficient/stale states remain the truth source. No token
price, liquidity, funding or probability is fabricated.

### Mobile, price formatting and context
- Consolidated mobile primary navigation into the existing bottom dock.
  History/Time Machine remains accessible through `More`.
- Reduced the maximum on-chart explanation overlay height so it does not
  cover most observed candles on portrait screens.
- Localized prominent mobile research destinations in Russian.
- Added a pure display formatter for tiny token quotes, so very small
  positive prices do not turn into misleading `0.0000`. Calculations,
  Watch thresholds and source candles retain their original numbers.

## Verification performed

- `tests/veto-market-catalog.test.mjs`: **6/6 isolated test bodies passed**
  on current GitHub parser source with TypeScript stripped and mocked
  source-code contract reads.
- `tests/veto-charts-scenario-watch.test.mjs`: **16/16 isolated bodies passed**
  using current Watch code and market identifier validation.
- `tests/veto-price-format.test.mjs`: **3/3 isolated bodies passed** using
  the exact GitHub price formatter.
- V43 preview contract assertion: **1/1** passed in isolated evaluation.
- Syntax parsing of five updated/new JavaScript suites passed.
- `test:auto-charts` now includes the market catalog and price suites;
  `qa:charts:production` now includes
  `tests/veto-charts-market-explorer-browser.mjs` plus V11, Watch/Now
  and institutional Chromium suites.
- The new browser scenario tests the genuine built React app at 390px and
  1440px against recorded BTC candles, controlled exchange metadata,
  spot/perp search, favorites, new theme, mobile navigation and clean
  provider-failure behavior. **It has not yet executed.**

The checks above are not full native TypeScript, Vite or Chromium QA.
Do not present V43 as published/ready until the exact V43 Git commit
has an inspectable READY build and the mandatory browser suite passes.

## Remaining improvements from the screen-recording audit

- Multi-provider exchange coverage to reach global cryptocurrency tokens,
  with explicit per-asset availability and venue.
- Single consistent user-navigation model across desktop and mobile
  inspector sub-tabs.
- Deeper Ask VETO conversational evidence integration (existing rules-only
  mode must not be mislabeled a connected LLM).
- Guest-to-account workflow for Market Memory without fabricated server
  persistence, stronger positioning and onboarding.
- Full native browser + physical Android verification and accessible screen
  reader flows.

## Release gate

```sh
npm ci --no-audit --no-fund
npm run build:charts-render
npm run qa:charts:production
```

Keep PR #719 in DRAFT until these pass for the exact commit. Existing
production sites, customer archives and trading infrastructure are unchanged.
