# VETO Charts V37 — Watch creation, source chronology and storage safety

Scope: draft PR #719; no main-branch merge, production change, new hosted
service, billing or customer announcement.

## Problems fixed

1. Browser storage access can be revoked *after* Watch hydration. The
   cross-tab `storage` event handler previously accessed
   `window.localStorage` without protection. A late `SecurityError`
   could throw in the listener and leave monitoring active.
   - Pure `classifyWatchArchiveStorageEvent` accepts a storage getter
     and distinguishes IGNORE / CONFLICT / UNAVAILABLE.
   - The React handler suspends Watch persistence and monitoring on
     CONFLICT or UNAVAILABLE; irrelevant events remain ignored.
   - `localStorage.clear()` (null key) is treated as a conflict.
   - This is best-effort browser storage protection, not an atomic
     multi-tab database transaction.

2. The `createScenarioWatch` domain accepted an arbitrary level object
   if its price was finite, even when a caller bypassed the guarded UI.
   It now independently requires:
   - source `confirmed_pivots`;
   - positive integer touch count;
   - safe positive integer pivot timestamps;
   - `firstTime <= lastTime <= latest observed closed candle`;
   - positive finite threshold and fresh observed anchor.
   - Thus UI, future Telegram consumers and programmatic callers share
     the fail-closed creation rule. A label is not independently signed
     exchange provenance: the chart's higher-level source validation
     remains required.

3. `canEvaluateWatchedMarket` checked only the last candle's freshness.
   A malformed caller could supply a future candle earlier in the array
   while keeping its final candle apparently fresh.
   - It now checks **all** supplied candle close timestamps are
     safe integers, no later than the frozen request start and strictly
     increasing.
   - Invalid slices never advance any Watch, create a confirmation or
     emit a notification.

## Tests actually executed

Using current GitHub domain source with TypeScript type syntax stripped
in an isolated JavaScript V8 harness (UI source files mocked for
source-contract assertions):

- `tests/veto-watch-archive.test.mjs`: **13/13** passed
  (including storage access revoked mid-session).
- `tests/veto-charts-scenario-watch.test.mjs`: **15/15** passed
  (including future/forged pivot creation).
- `tests/veto-charts-watch-center.test.mjs`: **16/16** passed
  (including a hidden future bar and unsorted/duplicate timestamps).

**44/44 isolated test bodies passed.** This does not certify an
actual Node TypeScript loader, a Vite bundle, mobile browser interaction,
market transport reliability or background delivery.

All added tests are part of their existing `test:auto-charts` suites.
No existing watch archives were modified.

## Remaining release gates

1. `npm run build:charts-render` on the exact V37 branch SHA.
2. `npm run qa:charts:production`, including Playwright at 390px and
   1440px, NOW→Follow→Watch save/reload, concurrent tabs and source failure.
3. Live-exchange freshness and Android/WebView manual QA.

The last confirmed Vercel READY deployment was for an earlier PR SHA,
`21fe2e873f84acbcfca3cf786017752a20300516`. Do not advertise it
as a V37 deployment. No server-side watcher, scheduled push notification,
order execution or validated trading profitability is delivered by V37.

**Release status: draft / do not merge or charge customers yet.**
