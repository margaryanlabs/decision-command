# VETO Charts V204 — integrated React mobile browser release gate

Date: 2026-11-15. **DRAFT / NO DEPLOY.**

## Why V204 exists

V203 Chromium hit-tests proved that the closed VETO Lens button was not pointer-accessible in its isolated DOM fixture and that the CSS override fixes that individual issue. That is **not** evidence that the full V194–V203 React terminal functions in a built application.

V204 adds an isolated reproducible **actual React/Vite end-to-end acceptance gate** on the source-pinned `/veto-charts/` route, instead of another CSS-only fixture.

## Exact implementation

- `tests/veto-charts-v204-integrated-browser.mjs`: starts the compiled **real** Vite preview at `127.0.0.1:4474`, navigates to `/veto-charts/`, and requires a source-ready chart with at least 20 closed recorded candles.
- Source is the existing captured `charts-hyperliquid-btc-4h.json` and its companion capture clock fixture. The endpoint for indicative MID is intentionally made **unavailable (503)** to check that the UI labels the result CLOSED instead of inventing a live quote.
- Mobile viewports `320,390,430,700`: Lens must respond to `tap()`; Mode closes Lens; More closes Mode; More→Time Machine opens history; opening Lens closes history; Decision HUD closes Lens; its four checks stay visible; close returns to chart; Escape restores Mode focus; Clean→Smart does not change the observed candle end.
- Desktop viewports `701,1440`: hidden phone More button, original chart action toolbar and Mode Escape support.
- All viewport checks also verify sourced market `data-end`, no horizontal scrolling and no uncaught React page errors. A screenshot is taken **only for a successful tested viewport** or for failure diagnosis.
- The read-only test does not start any trading bot, provide secret credentials, create fills, claim profitability, execute strategies or access private Supabase.

## Gate wiring

- `npm run test:charts-v204-browser`: browser script for an **already built** `dist/charts-review/`.
- `npm run qa:charts-v204-staging`: **V194–V204 source contracts → Charts TypeScript → real review Vite build → V204 Chromium integrated UI**. This is a manual reproducible command after `npm ci` and `npx playwright install --with-deps chromium`.
- `tests/veto-charts-v204-staging-contract.test.mjs` is included in standard `test:charts-ux-staging` to guard against a future mock-only browser substitution or missing build command.
- `.github/workflows/veto-charts-release-qa.yml` invokes the staging command after Chromium installation and before the existing mandatory full `qa:charts:production` gate, and uploads `docs/charts-v204-qa/browser-results.json` and screenshots even when a later step fails.
- Existing main/SSR workflow, server migrations and parallel HELIX/Exchange work are unchanged.

## Verification completed in this workspace

- Exact GitHub V204 browser script: V8 JavaScript syntax parse passed, SHA `5c4642a5507873fe7d964ec59a886d77721ef1b5`.
- Evaluated the five committed V204 contract assertions against exact GitHub source, React entrypoint, npm scripts and release workflow: **5/5 PASS**.
- **Not executed:** `npm ci`, `npm run typecheck:charts`, `npm run build:charts-review`, actual V204 React Chromium suite, full eight-suite native Node run, Render staging and authenticated two-owner Paper checks. The container lacks a complete private GitHub checkout and installed Vite/React deps; GitHub Actions continues returning `startup_failure` with zero jobs. This is a BLOCKER, not a pass.
- V203's **isolated DOM/CSS Chromium** 6/6 receipt is separate and must not be confused with V204 React end-to-end verification.

## Release acceptance criteria

1. Operator/authorized CI checks out the exact **V204 PR HEAD** and uses locked `npm ci` with Node 22/24 and installed Chromium.
2. Both `npm run qa:charts-v204-staging` and full `npm run qa:charts:production` must finish with exit code 0, recorded run IDs and uploaded screenshot/receipt on **the same SHA**.
3. Inspect screenshots and browser result JSON. All six widths pass; all market timestamps derive from captured CLOSED bars; MID unavailable is not labeled live; no hidden or stacked interactive sheets; no React errors.
4. Run actual Android device / Galaxy Z Fold and 200% zoom checks with the final Render staging build, as well as dark/light, source outage, replay and Paper receipt diagnostics.
5. Central release manager reconciles any parallel integration, HELIX bot, exchange and account PR heads. No silent merge or force-push.
6. Production deploy only after explicit approval, a healthy Render candidate, exact SHA and tested rollback. **Never enable real-money orders because a browser test passed.**

## Known limitations and rollback

V204 uses a **real React UI** but captured historical test data, not live market uptime verification. It does not prove authenticated Supabase, bot execution, exchange permissions or pricing/payment readiness.

Rollback: remove the V204 browser suite, its static contract, npm scripts, QA workflow step and this document, leaving all V194–V203 source changes untouched.
