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

## V50 Render verified QA receipt — November 6, 2026

**Public visual preview:** https://veto-charts-v10-review.onrender.com/
**Render deploy:** dep-dbn0jepsrm7s73a44rm0, review source commit
`31e99372172d6a5ee98067beb178025121d115ac`, state LIVE,
finished at 2026-11-06 17:11:03 UTC.

Native verification of the deployed visual preview:
- `typecheck:charts`: PASS.
- Full repository `npm run typecheck` after `generate-route-tree.mjs`: PASS.
- Standard `test:auto-charts`: 265 / 265 PASS, including source-integrity,
  Replay, Watch, historical evidence and market-selector regressions.
- Security and legal launch contract checks: PASS.
- V46 mobile UX, V49 Auth on Demand and V50 source contracts: PASS
  (V50 4 / 4).
- Browser review probe: PASS at 360, 390, 768, 1440 and 1920px.
- V46 mobile 390/1440: PASS; V48 deferred legal/market module flow: PASS.
- Market Explorer 390/1440: PASS, including >100 market search ranking
  and the restored unverified Spot market identity; no BTC source reused
  after a missing Spot candle feed.
- **V50 outage and recovery browser test: PASS at both 390 and 1440px.**
  Recorded Hyperliquid BTC candles stayed constant while metadata
  responses changed 503 -> real fixture. User Retry and simulated online
  event both refreshed the catalog. Source candles re-requested on restore;
  duplicate online/focus/visibility events were throttled.

Older preview tests were repaired to verify the actual lazy chart import
rather than an obsolete eager import; full TypeScript was re-enabled with
TanStack generated route types. The previous market-browser tests were
corrected to select a visible Spot row and accept intentionally **absent**
chart geometry when a selected Spot has no verified candle source. These
changes strengthen the existing fail-closed requirement rather than
manufacture market data.

V49 preview source archived at
`archive/veto-charts-v49-review-pre-v50-20261106`.

**NOT production-certified:** Render's preview receipt still reports
`productionQa: NOT_CERTIFIED`; the complete exact-PR production suite,
public legal signoff, physical Android acceptance, user auth/RLS, cloud
Market Memory database migration, server rights and genuine push Watch
are separate gates. Preview's pinned browser fixtures validate behavior,
not live exchange uptime or trading outcomes.
