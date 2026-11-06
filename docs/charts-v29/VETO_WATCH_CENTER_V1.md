# VETO Charts V29 — Watch Center v1

## Decision and scope

This is an isolated, **stacked DRAFT branch** based on the current VETO ONE V28
head `a2949c4edfb7d0c6c582cf2cd2b1e72744ba41b3`. No main/production
merge, database mutation, secret, trading API, cloud service or billing change
is authorized by the branch.

User-facing product loop: **review a confirmed scenario → select its exact
observed boundary → start a local watch → re-check verified future closed
candles → inspect the observed condition status.**

VETO Watch Center is an incremental improvement to the existing
`veto-charts-scenario-watch` engine. It does not create a separate
signal-generating model or invent additional forecasts.

## What the code now does

1. Existing chart-market Watch checks continue using the parent chart's
   verified, non-Replay `AutoChartResult`.
2. While the VETO Charts **page is open and visible**, a Watch Center loop
   deduplicates active watches by other symbol/timeframe, requests real
   Hyperliquid candle snapshots, and checks each group every ~90 seconds.
3. Each request freezes its start time and applies a 15-second
   `AbortController` timeout + explicit `Promise.race` deadline.
   Only valid, fresh, *already closed* source candles may advance a watch.
   Missing sequence intervals create a `DATA_GAP`, never synthetic proof.
4. Previously completed or data-gapped watches are not evaluated again.
   `WATCHING → CONFIRMED` state transitions create an accessible **in-page**
   notice, including a route back to the exact symbol/timeframe.
5. Notices queue by unique watch id, so concurrent confirmations do not
   silently replace previous alerts.
6. Scenario Lab exposes a deliberate **Follow this condition** action. It
   preselects an exact matching source-verified level in the existing Watch
   form. If the level is no longer available, watch creation stays disabled
   until the user explicitly selects a valid level.
7. A first-fold **Watch** button opens the existing Scenario Watch workflow and scrolls directly to its setup (not just the top of Scenario Lab). Dialog focus is stable across quote refreshes.
8. The watch UI shows checking/degraded/paused status, last attempted check time,
   local-only boundaries and the existing source/data-gap warnings.
9. Nine regression tests (seven domain cases and two integration source contracts) cover grouped polling, cross-market
   isolation, confirmation chronology, missing bars, stale responses,
   no replay/backfill semantics and no duplicate hydrated notifications.

## Deliberate safety and privacy boundaries

- No server monitoring, notifications while the app is closed, Telegram push,
  browser OS push or guaranteed notification delivery in this version.
- Hidden/inactive browser tabs explicitly pause cross-market checks and abort their active request; visibility return restarts checking. This is NOT a server-side notification service.
- The watch list remains in localStorage, is not signed or synced across devices,
  and does not establish immutable historical evidence.
- No orders, stop-loss execution, price prediction, profitability calculation,
  calibrated probabilities or automated trading.
- A failed/stale provider request leaves watch evidence unchanged. It must not
  count a failed check as a profitable condition or an observed miss.
- Historical Replay disables watch creation and evaluation.
- The 240-bar lookback can lose old anchors. In that case the existing
  fail-closed data-gap behavior is intentional.
- Small providers may have outages/rate limits: 10 pending market groups can
  generate multiple requests on a visible browser. A server-side, quota-managed
  scheduler is a separate future production milestone.

## Proposed QA gate (NOT claimed as passed)

```sh
npm run typecheck:charts
npm run test:auto-charts
npm run test:charts-security
npm run build:charts-review
npm run test:charts-v11-browser
```

Interactive QA with the actual branch at 360, 390, 768, 1440 and 1920px:
- BTC watch at 1h, switch to ETH and verify remote BTC tracking.
- A separate ETH watch while viewing SOL: one provider query per market pair.
- Review Watch Center statuses with network blocked and source delayed >15s.
- Source request crossing a candle-close boundary; never include partial bar.
- Replay entry/exit; no remote progress while Replay active.
- Disable browser/localStorage and recover raw archive without overwrite.
- Revisit a previously confirmed record: never generate a new toast on hydration.
- Trigger multiple watches; queue + visit each notice without losing others.
- Change market during a delayed poll; stale result must not change old UI.
- Scenario Lab follow button must preselect exact matching level (or abstain).
- Android/WebView visual, keyboard focus, accessible announcements and scroll
  after prefill on both dark and light themes.

## Status of verification

GitHub writes and exact branch file readbacks are verified. In a V8 isolated
harness using actual GitHub source with TypeScript annotations mechanically
removed, **14/14 existing Scenario Watch and 7/7 new Watch Center domain test
bodies passed**. Two added source-wiring contract checks also passed using
the actual current GitHub UI source and a mocked file reader. These results
are stronger than a static review but do **not** certify the native TypeScript
build, React execution, source HTTP requests or mobile UI.

The new tests are committed and wired into `test:auto-charts`, but **the full
TypeScript/build/Node/Playwright/physical Android suite has NOT been run here**.
The upstream GitHub Actions runner has previously reported startup_failure.
Release stays a draft until executable QA and live source UX checks pass.

### Follow-up UX hardening

- An invalid scenario prefill does not poison another instrument/timeframe.
- A hidden tab pauses remote polling explicitly. No call is treated as a confirmation when aborted.
- The dialog close callback is referenced without causing repetitive keyboard-focus resets on market redraws.

## Next commercial milestone

An opt-in, authenticated server watcher with source receipts, quotas,
deduplicated event IDs, replay-safe audit history and Telegram/OS delivery.
Do **not** label any background-monitoring feature ready until this exists
and delivery is measured. Then conduct 10–20 trader beta sessions and verify
that regular monitoring produces actual repeat usage.
