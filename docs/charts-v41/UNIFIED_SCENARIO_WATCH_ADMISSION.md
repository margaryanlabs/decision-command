# VETO Charts V41 — one scenario-to-Watch admission contract

**Scope:** draft PR #719, isolated Charts branch. Date: 2026-11-06.
This is not a main-branch merge, production deployment or brokerage feature.

## Concrete problem

V40 validated VETO NOW Follow against the current confirmed-pivot level,
but Scenario Lab's separate `onWatchScenario` callback checked only
`READY`, `!replaying` and non-null direction/trigger. If a prior scenario
card survived a rapid source correction, the UI could attempt to prefill a
Watch from the old slice. The Watch form checked current pivot prices, but
the source revision that originally justified the scenario was not checked
at this handoff. A coincidentally equal *new* pivot could conceal the mistake.

A second UX problem was that Scenario Lab still displayed an enabled Watch
button even when the handoff callback would refuse it.

## V41 implementation

- Added **`resolveChartScenarioWatchPrefill`** to the pure domain
  `src/domain/veto-charts-watch-center.ts`, sharing the existing
  `resolveWatchSelectedLevel` exact source-pivot selector.
- The resolver requires all of:
  - non-Replay, `READY` and latest source close matching the final bar;
  - a non-empty, exact current `chartSliceKey` matching the scenario's
    `contextKey`;
  - `CONDITIONAL` state, reconstructed-candle source, correct confirmation
    rule and a non-empty evidence object ID;
  - exactly `ABOVE` or `BELOW`, positive finite trigger and causally
    valid scenario creation time;
  - an **unambiguous, exact** confirmed-pivot threshold on the correct
    support/resistance side with pivot timestamps no later than the latest
    verified close.
- VETO NOW uses that resolver to determine `watchable`. The transparent
  nearest-vs-followable alternative UX introduced in V40 remains intact.
- **Both** Scenario Lab's handoff and the pending VETO NOW Follow handoff
  use that same resolver a second time when the panel receives the event,
  refusing a stale request rather than silently substituting another level.
- Scenario Lab itself now disables unavailable Watch buttons, exposes
  `data-watch-eligibility="WITHHELD"` and gives an explanatory message
  instead of accepting a click that does nothing.

## Executed verification

- `tests/veto-charts-watch-center.test.mjs` **18/18 passed** in an
  isolated JS V8 harness running the exact current GitHub source with
  TypeScript annotations stripped and mocked UI source-contract reads.
  New cases check legitimate exact-slice handoff, source-version mismatch,
  unsupported direction, forged/absent source, future creation time, price
  correction, ambiguous pivots, stale feed and historical Replay.
- `tests/veto-charts-now.test.mjs` **18/18 passed** in a corresponding
  isolated V8 harness using the shared resolver, including existing
  transparent verified-alternative logic.
- Both files are already part of the standard `test:auto-charts` gate.
  The new Scenario Lab display/source contracts also passed.

**These are 36 isolated test bodies, not native Node/TypeScript,
Vite/React/Playwright or physical Android certification.**

## Unfinished release gate

At the start of this iteration, Vercel listed no READY build for PR #719
beyond the old `dda70b1f27ede3698ecca98d19e1949973d3c727`.
Later V40 intermediary build `b6417765db06306525855e7c8f9e42b98bf8a258`
failed one stale source-contract matcher, subsequently corrected.
The latest branch has not been built and QA-certified yet.
GitHub Actions is still affected by runner startup failures; Vercel
previously reported build-rate limits, and the non-blocking Playwright
probe could not launch Chromium (`libnspr4.so` missing).

Before any public launch:
```sh
npm ci --no-audit --no-fund
npm run build:charts-render
npm run qa:charts:production
```
Require a true Chromium/Android interaction test for both VETO NOW
Follow and Scenario Lab Follow. Existing Watch archives and user data
were not touched. Client-local watchers remain open-page only;
there is no 24/7 server watcher, push-delivery guarantee or validated
profitability claim.
