# VETO Charts V51 — Source-Identity Freshness

Date: 2026-11-06. Source branch stacked on V50 PR #726.
Scope: existing Hyperliquid Spot/Perpetual market picker and source integrity.
No paid database, server notification service, trading orders or production merge.

## Discovered weaknesses in V50

- Exchange `meta` and `spotMeta` were verified once at startup. A fully
  "ready" market listing could remain marked verified indefinitely in a
  days-old open Android tab. Real listed instruments can change.
- A real offline → online transition within the first 30 seconds of mounting
  hit the same focus debounce as accidental duplicate focus events. An
  initially failed catalog could therefore remain unavailable even after the
  browser regained connectivity.

## Code changes

- Extract strict, deterministic market-catalog time policy into
  `src/domain/veto-market-catalog-freshness.ts`. Unit-test boundary inputs
  and non-finite clocks, not just JSX string matching.
- **Ready catalog:** revalidate exchange metadata after a 15-minute TTL
  while the document is visible and online; invalidate previous verification
  status throughout the new request. On return from a hidden tab, compare
  the last exchange attempt against the same TTL before marking verified.
- **Incomplete catalog:** allow an automatic recheck at a bounded 2-minute
  interval while visible and online (manual Retry remains available).
- **Real reconnect:** track an `offline` event and permit the next matching
  `online` to re-fetch genuinely untrusted metadata and candle snapshots
  without the ordinary 30-second focus delay. Once used, the exception is
  cleared, so a focus/visibility burst does not produce duplicate requests.
- **Existing guarantees retained:** only actual `meta`/`spotMeta` response
  can mark Spot/perpetual identity as verified; all catalog requests abort after
  15 seconds; chart source follows independent 15-second request deadline;
  closed-bar cutoff is frozen at request start; Watch is in-page only; failed
  markets never inherit another coin's candlesticks.

## Tests and acceptance

- `test:charts-freshness-v51`: five native Node tests, including exact
  15-minute TTL, 2-minute degraded retry, reconnect within five seconds,
  suppression of rapid focus storms and invalid clock handling.
- `test:charts-freshness-browser-v51`: genuine Chromium test at 390 and
  1440 px, pinned BTC/4h bars and intercepted Hyperliquid metadata:
  HTTP 503 → offline/online within five seconds → exchange verified →
  simulated 16-minute expiry → old identity unverified while request pending
  → reverified from actual mock provider metadata → no duplicate polls.
- V50 tests remain in production acceptance, updated only where they asserted
  the obsolete inlined debounce code rather than new equivalent pure helpers.
- Await exact-tree native TypeScript, existing 265 AutoCharts tests, all
  source/security contracts and full browser suite before publishing the
  existing isolated Render visual review. A preview receipt does **not**
  certify full production, cloud account privileges or physical Android QA.

## Avoid overclaiming

The 15-minute metadata policy is a refresh cadence, **not** a guarantee
that all global cryptocurrencies are listed or that every tick is real-time.
The app remains bound to actual Hyperliquid venue listings. Catalog source
success is separate from candle-source readiness.
