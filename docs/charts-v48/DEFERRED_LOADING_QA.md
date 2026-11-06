# VETO Charts V48 — Deferred Loading and Trust Isolation

Date: 2026-11-06. Stacked on V47, PR #723. No paid DB or main/prod mutation.

## Verified reason for doing this

V47 isolated Render Vite build emitted a single initial chart JavaScript bundle
`index-dIhe1wkE.js` of **816.83 kB uncompressed** and one CSS bundle of
**239.72 kB uncompressed**. A user opening Terms or Privacy unnecessarily
downloaded the whole chart, prospective memory, Radar and research features.
On constrained Android networks this adds unnecessary transfer, parsing and
startup cost, but this number is **not** itself a measured page-load time.

The existing market source already has 60-second refresh, request timeouts,
failed-source and STALE state, time-of-fetch receipts, and replay-safe freezing.
V48 does not duplicate these safety features or pretend to make prices live.

## Code changes

1. `review/charts/main.tsx`: route-level `React.lazy` for actual Charts
   and bilingual legal document code. Both share an accessible `Suspense`
   fallback within the existing I18n provider. A reader who directly opens
   /privacy or /terms should not download the market chart or fetch exchange
   candles.
2. `veto-charts-context-panel.tsx`: optional Radar, Decision Delta Research,
   and server prospective Market Memory are loaded as async JS chunks only when
   their workspace is requested. Each has an accessible status fallback.
3. **Explicit exemption:** Scenario Watch stays imported and mounted even if
   the analysis sheet is closed or the user switches tabs; no regression in
   90-second in-page checks of new *closed* candles.
4. Keep original candle fetch, source-receipt stale guard, chart evidence
   calculations, playback/Replay, legal copy, account policy and UI unchanged.
5. Existing V45 source-contract tests updated for the new genuine Suspense
   wrapper, not weakened to allow a fake chart.

## Required acceptance

- `test:charts-performance-v48`: native Node tests that check both route
  chunks, optional-module split, in-page Watch exception and source safety.
- `test:charts-bundle-v48`: actual Vite output must have separate chunks
  for Charts, legal, Radar, Decision Delta and prospective Memory. Prints
  the index bootstrap bundle size and total built JS bytes for inspection.
- `test:charts-browser-v48`: real Playwright Chromium loads /privacy
  without any exchange network requests or chart JS, then opens the chart
  with pinned Hyperliquid closed-bar fixture. On a 390px viewport it visits
  Market Radar, Research Lab and Market Memory; the relevant deferred JS
  chunk must arrive only after clicking. Candle count must not change.
- Existing V46 mobile and V11 browser suites must also remain green.
- Full `qa:charts:production` remains a **separate release gate**, not
  implied by passing this isolated Render preview.

## Go/no-go

Only after native Vite output sizes and browser loading paths have been
verified on an actual Render build can a reduction in first-route payload be
claimed. No precise time-to-interactive or Web Vitals claims without
measured cold mobile sessions. Legal route deep-link support and unknown-market
fail-closed behavior remain prerequisites for release.

## Measured native & public Render results (2026-11-06)

V48 preview deploy dep-dbmvimbm8hqs73bhr4cg (source 2d897199)
reached LIVE. Actual Vite uncompressed JS output:

| Item | Bytes |
| --- | ---: |
| V47 original initial monolith | 816,830 |
| V48 initial index/bootstrap | 279,101 |
| V48 deferred chart route | 262,595 |
| V48 shared Supabase chunk | 207,535 |
| V48 deferred legal route | 34,005 |
| V48 deferred Radar | 6,897 |
| V48 deferred prospective Memory | 8,592 |
| All V48 JS files combined | 820,129 |

The bootstrap is **65.8% smaller** (uncompressed) than the V47
monolithic entry, but total JS is not materially smaller; first-time
chart visits must still download extra route/runtime chunks. This is
not a measured page-load speedup. Legal route avoids chart chunks.

Actual Render gates: native TypeScript PASS, V45 privacy tests 6/6,
V46 source 7/7, V47 source 5/5, V48 source 4/4, real bundle inspector
PASS, long Chromium V11 PASS at 360/390/768/1440/1920, V46
mobile Chromium PASS at 390/1440, and V48 deferred-module browser PASS.
V48 browser asserted /privacy without chart exchange requests,
then real pinned BTC candles, Radar/Research/Memory chunk loads on
tap, preserved candle count, and no React errors.

A second Render diagnostic deploy dep-dbmvljajnfac73bj5f6g
used headless Chromium against the PUBLIC HTTPS domain (not local Vite):
HTTP 200, BTC market UI, VETO NOW and Show details rendered, with
zero JavaScript console/page/network errors. This deploy reached LIVE.

**Independent browser discrepancy:** a separate HTML extraction service
returned a generic Something went wrong / Show Error screen for the
same public site, even though direct public Chromium rendered the chart.
Its interactive debugging mode could not start without a funded wallet.
Keep this as an unresolved cross-browser/extraction difference, not a
universal production error nor complete device compatibility proof.
Production QA, actual user's Android acceptance, security and database
signoff remain NOT_CERTIFIED.
