# VETO Charts V33 — Watch provenance + real browser QA gate

## Changes implemented

1. Watch level selection now checks a confirmed-pivots source, finite positive
   price, positive integer touch count, safe integer pivot timestamps and
   `firstTime <= lastTime <= last observed CLOSED candle`. Invalid, future,
   foreign or ambiguous levels fail closed, even if their price matches.
   `src/domain/veto-charts-watch-center.ts` is the shared guard.
2. Both the manual Watch dropdown and the VETO NOW/Scenario follow handoff
   use the same guarded selector with the actual last observed close time.
   An automatically selected level may never change the threshold.
3. Active-market Watch progression requires a fresh source anchor AND identical
   source-series last close. Cached READY data that are no longer fresh must
   never be advanced as current evidence. Entering a hidden tab pauses local
   evaluation; returning to the visible tab triggers the freshness gate again.
4. The core local source predicate is a pure function
   `canEvaluateLocalChartWatch` with regression cases for READY, STALE,
   mismatched timestamps, empty data and expired source freshness.
5. `tests/veto-charts-watch-center.test.mjs` now has **15 tests**. All 15 test
   bodies passed in an isolated V8 harness using the *current GitHub code*
   with TypeScript annotations stripped and mocked source-file reading.
   This is NOT a native Node/TS/React browser certification.

## Production browser acceptance added

`tests/veto-charts-watch-now-browser.mjs` is a Playwright Chromium check
that loads the **actual built React chart** on narrow mobile (390px) and
desktop (1440px), with a time-frozen real captured Hyperliquid BTC/4h source
in `tests/fixtures`. There are no randomly generated candles or market
predictions. It checks:

- VETO NOW is LIVE for a validated historical capture at its original clock.
- Following a source-backed condition opens the real Watch setup with an
  explicitly selected level.
- A watch is created only on user action and persists with the exact approved
  threshold and local-only source.
- A page reload restores the watch without generating phantom notifications.
- A second same-origin tab recognizes the first tab's concurrent archive
  modification and disables conflicting Watch creation.
- Source failure disables the VETO NOW follow action and preserves all saved
  watch data.
- No browser page errors or horizontal viewport overflow at QA widths.

The `test:charts-watch-browser` npm command is now inserted into the
**mandatory** `qa:charts:production` sequence (after V11 browser QA and
before the institutional browser suite). The existing preview-contract
test also asserts the new release gate cannot be silently omitted.

## What is NOT verified

The new Playwright test is **written, syntax-checked and wired**, but has
**NOT been executed** against the current review bundle. Full native
TypeScript, Node, browser, physical Android and live-provider testing are
still blocked or pending. Current GitHub Actions jobs report startup_failure,
and connected Vercel deployment status reports a build-rate-limit.

The isolated V8 test results above are not a substitute for the real
build and browser suite. The captured exchange fixture is real recorded
data, **not today's price** or a live-trading performance result.

## Release decision

**DRAFT / NOT RELEASE READY**. Do not merge PR #719 or deploy a market
product based on the isolated checks alone. No server-side background Watch,
push/Telegram delivery, order execution, profitability claim, immutable
historical ledger or cross-device account sync is implemented by V33.
