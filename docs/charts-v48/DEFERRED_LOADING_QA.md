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
