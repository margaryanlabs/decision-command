# VETO Charts V50 — Network Recovery & Honest Market Catalog

Date: 2026-11-06. Stacked on V49 PR #725. Preview-only; no production, billing or DB changes.

## Diagnosed failure modes

1. The original exchange metadata discovery ran only once on mount. If Hyperliquid `meta`/`spotMeta` failed at startup, a user could continue seeing the degraded list after the provider recovered until reloading the whole page.
2. The closed-candle feed already failed closed on stale/error and polled each 60 seconds, but foreground Android tab restoration or browser connectivity restoration did not trigger an immediate revalidation.
3. An unavailable catalog must never show the previous market's Spot/Perp quote as freshly verified by exchange metadata.

## Actual fixes

- Metadata is still fetched exclusively from Hyperliquid `meta` and `spotMeta` through the existing strict parsers; a `catalogReload` counter triggers an explicit retry.
- Immediately before a new metadata request, market coverage is marked **loading**, and `perpOk` / `spotOk` are reset to false; stale previous listings are never presented with current verified identity.
- Market picker explicitly explains partial coverage with a finger-sized **Повторить / Retry** button; no fabricated full crypto universe and no synthetic prices.
- On `online`, `focus` or visible `visibilitychange`, after a 30-second quiet window, refetch the selected chart's candles and *only if degraded* the market catalog.
- One Android unlock may emit several events; a shared timestamp throttle prevents duplicate requests. The existing 15-second hard candle deadline, closed-bar-at-request-start cutoff, stale source status and market-switch abort remain intact.
- The pre-existing in-page Watch still runs; this patch does not promise 24/7 notification or cloud streaming.

## Real regression checks

- `test:charts-recovery-v50` checks source trust, verified-identity reset, event attach/detach/throttling and unchanged closed-bar policy. Source-isolated JS execution passed 4/4 prior to native build.
- `test:charts-recovery-browser-v50` drives real Chromium at 390px and 1440px with a pinned captured BTC 4h candle fixture: metadata HTTP 503 -> degraded/unverified display -> user Retry -> market catalog verified with 5 real fixture markets -> reload with 503 -> 31-second simulated time -> online -> both metadata and candles re-requested; repeated online/focus/visibility events do not flood requests, chart bar count unchanged.
- Existing `tests/charts-poll-deadline.test.mjs` and multi-viewport V11/V46/Market Explorer browser suites should remain green.
- Both new source and browser suites are required by production acceptance scripts. The Render preview build runs a focused selection; **not** an automatic certification of the full suite.

## Release boundary

Do not merge to `main`, apply database migrations, purchase hosting, or claim fully verified mobile usability until exact-commit native Chromium, real Android screen recording, and security/operator/cloud QA complete.
