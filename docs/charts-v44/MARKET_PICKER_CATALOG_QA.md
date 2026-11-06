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

## Confirmed hosted TypeScript blocker and fix

Two real Vercel preview build attempts on early V44 commits reported `TS2322`
and `TS2345` at `src/components/charts/veto-charts-context-panel.tsx`
(lines 652 and 688): the selected chart symbol is now `string`, but
`ChartMemoryObservation.symbol` was still restricted to `"BTC" | "ETH" | "SOL"`.

- Fixed `src/domain/chart-memory.ts`: retain a `string` market identifier
  in browser-local memory and validate via the existing bounded
  `isChartMarketCoin` used by V43 exchange selection. This accepts properly
  formed Hyperliquid spot `@107` and `PURR/USDC` alongside perps while
  preserving chronology, price, field and duplicate safeguards.
- Added local observation regression cases to `tests/veto-charts-v10.test.mjs`
  covering DOGE/HYPE/spot and malicious/invalid identifiers.
- Evaluated the exact current GitHub validator and memory code with TS
  syntax removed in isolated V8: **18/18 assertions passed**, including
  legacy BTC, valid spot/perp, malformed IDs, duplicate archive and
  impossible chronology.
- Independently tested the current market catalog picker functions with
  TS signature removal in isolated V8: **5/5 assertions passed**.

These isolated V8 executions are **not** native Node/TypeScript, React,
Chromium or Android QA. **The two hosted failures are pre-fix builds**:
they are evidence of the bug, not evidence that the newer fix was built.
The exact latest V44 HEAD remains **NOT_RELEASE_READY** until native builds
and the mandatory Chromium browser suite execute successfully.

## Additional V44 provenance correction: restored market identity

A saved Spot instrument such as `@107` could previously be shown as
`@107 / USD · PERPETUAL` when its exchange metadata was missing. The
visual quote and market kind came from unconditional fallback values,
not from the actual Spot catalog. This is materially misleading.

- `resolveVerifiedSelectedMarket` in
  `src/domain/veto-market-catalog.ts` only returns a pair after its matching
  perp/spot metadata request succeeded.
- `VetoMarketPicker` now shows a neutral unverified/pending label when
  the selected market is unavailable, without inventing quote or type.
- Added catalog unit cases for partial provider failure, unknown/rejected
  symbols and legitimate `HYPE / USDC` Spot.
- Added a Playwright scenario restoring `@107` during HTTP 503 metadata
  failure and asserting no misleading `USD`, `SPOT` or `PERPETUAL` label.
- Isolated V8 current-source identity cases: 6/6 passed; updated market
  browser script and unit test syntax parsed in isolated JS checks. This
  is not a native Playwright run.

Do not merge or publish before the exact-head TypeScript/Vite/Node/security
and real Chromium/Android release gate passes.

## V44 continuation — real cloud TypeScript diagnostics and bounded Radar

Real Vercel builds (NOT hypothetical) exposed additional pre-release
type mismatches after the broader V43 catalog entered the existing panels:

1. Earlier V44 revisions failed at `veto-charts-context-panel.tsx:652`
   because Market Radar props required only `BTC | ETH | SOL`. Updated
   Radar props to receive a general active chart symbol and callback,
   while leaving the **actual scanned Radar universe explicitly limited
   to BTC/ETH/SOL**, not pretending Radar now supports all coins.
2. A subsequent cloud build of commit `f6ec26a` still failed
   `TS2345` at `veto-charts-intelligence-panel.tsx:205`: its legacy
   navigation callback also required `BTC | ETH | SOL`. Widened the
   legacy panel's displayed chart-symbol and callback types to `string`.
   The underlying chart market admission remains validated elsewhere.
3. Added source-contract assertions in `tests/veto-charts-radar.test.mjs`
   for both new Radar and old Intelligence prop boundaries.
4. Prospective **server** Market Memory still intentionally accepts only
   BTC/ETH/SOL (separate from multi-market charts and local observations).
   Exported its existing admission policy and reused it in the UI to
   disable unsupported capture requests and explain the limitation.
   Added prospective-memory unit/source-contract checks. Server storage
   and any existing receipts were left unchanged.

18/18 isolated source assertions/syntax checks on these current GitHub
files passed. These are *not* native TypeScript, Node/React, Chromium
or actual mobile-browser certification.

**Release decision remains NOT_RELEASE_READY.** Vercel/CI must compile
and test the exact new head; older cloud failures show genuine bugs
but cannot certify that their later fixes are clean. The GitHub Actions
runner continues to produce `startup_failure` before any QA jobs.
