# VETO Charts V49 — Auth on Demand / Lightweight Live Chart

Date: 2026-11-06. Stacked on V48 PR #724. Draft, no production/main changes.

## Discovery and goal

V48 measured initial index JS of 279,101 B, deferred chart route of
262,595 B and a large separate Supabase SDK chunk of 207,535 B.
The SDK was still imported at module scope by the always-mounted
`veto-charts-context-panel.tsx`, despite ordinary chart inspection and
most rule-based Ask VETO requests not requiring authenticated storage.

## Code change

- Context panel no longer imports `supabase` at file load.
- Only a user-initiated **recorded-history** question that passes the
  existing `isRecordedChartHistoryQuestion` and Replay guard triggers
  `import('@/lib/supabase')`. Ordinary rule-based questions never need Auth.
- The dynamic import, auth session and server response all race against
  the existing cancellation signal and 15-second hard deadline. A market
  or timeframe change still invalidates late server receipts.
- Prospective Market Memory remains lazy and can independently request
  the authenticated SDK when that module is opened.
- Local Scenario Watch remains eagerly mounted and keeps evaluating new
  closed bars while the page is open. No claim of background push alerts.
- The existing Hyperliquid OHLCV fetch, validated source receipts, stale
  data invalidation, conditionality and Replay causal guarantees remain
  unchanged.

## Verification plan

- Native source contracts: `test:charts-auth-v49`, ensuring the SDK
  import occurs after recorded-history intent and is guarded by abort.
- Extended real Chromium `test:charts-browser-v48` to verify no Supabase
  SDK is downloaded on legal pages, initial BTC chart, ordinary Ask VETO,
  Radar or Research; SDK downloads only after explicit Memory navigation.
- Compare actual per-chunk Vite output with V48 baseline; distinguish
  JavaScript transferred on first chart visit from total output bytes.
- `npm run audit:charts-deps-v49` reports the npm advisory tree read-only.
  Do not force-upgrade transitive dependencies or claim a security fix
  solely from this report.
- Rerun prior mobile, market source and full release gates before merge.

## Not ready until verified

Actual Render logs/Chromium will determine whether Supabase is truly
deferred and that no desktop/mobile UI regressions occurred. Native
full `qa:charts:production`, physical Android, operator identity,
Supabase/Neon staging, RLS and security review are separate prerequisites.

## Measured Render V49 results — 2026-11-06

- First live test deploy: dep-dbmvuru1egvs73do0sa0, source commit
  aedf6b3b734e42f2b42e200d3dbca2f25c12cbdb, status LIVE.
- Second audit-verified visual deploy: dep-dbn00jjbc2fs73b33810,
  source commit 563211732c349a52b458c52285aee66f5dbd769c, LIVE.
- HTTPS review: https://veto-charts-v10-review.onrender.com/
- Native TypeScript PASS; V45 legal/privacy 6/6 PASS; V46 UX 7/7 PASS;
  V47 UX 5/5 PASS; V48 source 4/4 PASS; V49 auth 3/3 PASS.
- Actual generated Vite JS: initial index 279,069 bytes, real chart
  route 262,701 bytes, Supabase Auth 207,577 bytes (deferred).
  All JavaScript output combined 820,252 bytes. These are
  **uncompressed output bytes**, not mobile timing results.
- Real Chromium: long V11 suite PASS at 360, 390, 768, 1440 and 1920px;
  V46 mobile suite PASS at 390/1440px; V48 extended lazy-browser PASS.
  Extended V48 scenario expressly checks that initial chart, ordinary
  Ask VETO, Radar and Research do NOT fetch a supabase-* JS file,
  and that opening prospective Market Memory DOES load that module.
  Pinned Hyperliquid BTC OHLCV candle count was preserved.
- Source code maintains a strict 15-second cancelable request deadline
  for history lookups, with no stale cross-market receipt display.

## Dependency safety evidence

- Npm audit of all dependencies: **7 moderate, 0 high, 0 critical**.
  All identified packages belong to TypeScript ESLint / minimatch
  tooling dependency chain, not chart trading execution.
- Npm audit with --omit=dev: **0 total advisories** reported,
  including 0 moderate/high/critical in production-only packages.
- This is an advisory snapshot; zero reported advisories is NOT
  proof of security or authorization correctness. No dependency
  upgrades, lockfile edits, force fixes or paid credentials were used.

## Still blocking production

- Full exact-HEAD npm run qa:charts:production has not been certified
  by this visual preview build.
- Physical Android usability, cloud auth permissions, server receipts,
  DSR, Supabase/Neon stage, legal/operator verification remain pending.
- A previous separate page-extraction browser returned a generic
  router error for V48 while public Render Chromium succeeded; user
  Android and diverse browsers need further acceptance checks.
