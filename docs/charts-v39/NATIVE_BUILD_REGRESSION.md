# VETO Charts V39 — native build regression repair

As-of 2026-11-06, draft PR #719. This is an isolated Charts review
branch, not a merged production release.

## Exactly what failed on the hosted runner

Vercel deployment `dpl_3May5F4bv6erwUhYefVC3D6e53wm` built commit
`e138864ff66c0c9d9bf0c5d2699b8c17ad44c49f` and then failed
`npm run build:charts-render` after TypeScript had passed.

Its **actual native Node TAP summary** was:
- Tests: **243**
- Passed: **242**
- Failed: **1**

The one failure was:
`not ok 180 - Scenario Watch fails closed on contradictory/invalid future
candles, not false confirmations`
in `tests/veto-charts-v10.test.mjs:1232`. The assertion
`assert.ok(watch)` failed because the legacy test had supplied a level
with **only kind and price**. The V37 domain now correctly requires
confirmed-pivot source, safe historical timestamps and a touch count.
The test did not get as far as testing future/contradictory candles.

## Fix

Updated the **legacy unit test fixture**, not the domain guard:
- `source: "confirmed_pivots"`;
- positive `touches`;
- `firstTime` and `lastTime` from already-closed historical fixture
  candles, preceding the test's anchor candle.

The test still checks duplicate/corrupt OHLCV, gaps, confirmation
streaks and retrospective audit of confirmed records. It is a
controlled unit-level fixture, not a claim of actual BTC trading
performance or a signed market-pivot receipt.

The **exact previously failing test body** was extracted from current
GitHub source and re-evaluated against the current Watch domain with
recorded fixture candles in an isolated V8 harness: **1/1 passed**.
Other 44 V37 Watch/Archive/Center test bodies had passed in isolated
V8 evaluation before this fix.

The full **243-test native Vercel suite has NOT yet been re-run on the
updated head**, so it is premature to claim 243/243. All release gates
remain closed until that exact-commit result is obtained.

## Browser QA still blocked

A previous successful static preview build
(`dpl_AcdRmRnHkgBB35RBfsF6APMnToHz`) logged
`@@CHARTS_BROWSER_VERDICT FAIL`, caused by Chromium's missing
`libnspr4.so` shared library on the Vercel builder. That preview was
READY because its browser probe was explicitly non-blocking.

V38 code now emits an exact-commit static `qa-status.json` receipt
for future previews, **always setting productionQa to NOT_CERTIFIED**,
and classifies the missing runtime as UNAVAILABLE. The mandatory
`qa:charts:production` still requires all native Playwright suites
and is separate from the non-blocking preview diagnostic.

## Release decision

Draft PR #719 remains open. No merge, production change or user data
migration. Run native `npm run build:charts-render` and
`npm run qa:charts:production` with Chromium system dependencies
in an appropriate runner before customer launch.
