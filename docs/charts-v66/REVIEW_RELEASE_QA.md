# VETO Charts V66 — Deployable review, strict release certification

## Verified root cause
V65 Vercel deployment `dpl_4pXyNut5wsrJZ4FAYFvXc4Yhp5JZ` failed in the last stage of `build:charts-render`: direct Playwright `chromium.launch` during the bundled build attempted to load `libnspr4.so`, which is unavailable in the Vercel build runtime. The log confirms `typecheck:charts` and the deterministic checks ran, a real static preview bundle was built, and `qa-status.json` was produced with:
- `buildStage = STATIC_PREVIEW_BUILT`
- `browserProbe.verdict = UNAVAILABLE`
- `browserProbe.reason = CHROMIUM_SYSTEM_LIBRARY_MISSING`
- `productionQa = NOT_CERTIFIED`

The Vercel deployment had `state: ERROR`, not a user-visible ready preview.

## Change
`npm run build:charts-render` still performs:
- Charts TS check, closed-candle, source, institutional, security and UX unit gates through V66.
- Full repo TS typecheck and charts report, real Vite build, bundle contract tests, route setup.
- Non-blocking Chromium availability probe, writing `dist/charts-review/qa-status.json` for exact SHA and test-state transparency.

It no longer runs eleven *strict* Chromium suites inside Vercel's unsupported OS runtime. This is not equivalent to silently passing those tests.

Two separately invokable strict suites are retained:
- `npm run qa:charts:review-browser` includes **all** 22 browser suites on a Linux host with required libraries.
- `npm run qa:charts:production` **still** requires Linux Chromium and all TypeScript, security, unit, browser and institutional tests. A Playwright failure fails the release.

The dedicated release workflow now permits stacked PRs targeting `feature/veto-charts-*`, in addition to main/legacy targets. It still uses `ubuntu-24.04`, `playwright install --with-deps chromium`, and no `continue-on-error`.

V66 has an automated contract test preventing a later accidental reintroduction of Chromium suites into `build:charts-render` or removal of browser tests from `qa:charts:production`.

## Release criteria
- An isolated Vercel `READY` preview at the exact V66 SHA **does not** certify a release. Read `/qa-status.json` to confirm exact SHA and status.
- Inspect the rendered chart on actual Android: touch-pan, pinch, VETO LENS, V60 modes, Time Machine and back navigation. No claim of correctness without direct execution.
- Run strict release suite on Ubuntu runner. If Actions startup fails before scheduling a job, investigate organization settings/billing, not chart code. No fake PASS.
- No production merge or alias assignment unless QA and user approval are completed.

## Security
Preview project is the existing isolated VETO Charts Vite artifact; no main authenticated VETO app, server endpoints, secret retrieval, or new env vars. `noindex,nofollow` and existing safe headers remain intact. Published frontend does not include fixtures as market prices.
