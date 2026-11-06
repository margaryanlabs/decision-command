# VETO Charts V40 — visible, exact Watch target

**Scope:** isolated draft PR #719 in `margaryanlabs/decision-command`.
No main/production merge, paid plan changes, trading execution or data migration.

## User-facing fix

Previously, VETO NOW displayed the factually **nearest** conditional level
and only allowed `Follow condition` when that exact level still matched a
confirmed AutoStructure pivot. If that boundary's evidence was revised or
became ambiguous, Follow was disabled even if another real confirmed pivot
was available among the alternative conditional scenarios.

**V40 does not silently change the selected threshold:**

- `now.nearest` remains the nearest factual research scenario.
- `now.followable` is the first **currently verifiable** scenario among
  the ranked candidates, or null. It comes from the same current
  source-checked support/resistance evidence and exact candle revision.
- If they differ, the first-fold panel explicitly displays the alternative's
  direction **and price** (e.g. `verified alternative: above 105`), and
  the button says `Follow verified alternative` / `Следить за альтернативой`.
- When no verified alternative exists, the button remains disabled. Historical
  Replay and withheld-source states still cannot initiate a live Watch.
- The CTA carries `data-watch-direction` and `data-watch-trigger`
  matching the displayed, user-visible action, not a substituted price.

The Watch creation form still resolves the **exact** `kind:price` against
the current confirmed pivots and rejects stale or future evidence. V40 does
not create a Watch just by opening the first-fold market panel.

## Regression verification

`tests/veto-charts-now.test.mjs` now contains **18** cases, including:
- nearest not watchable but farther confirmed level available;
- nearest confirmed level remains the Follow target;
- no verified alternatives ⇒ Follow disabled;
- future or user-drawn pivots cannot activate Follow;
- source/JSX contract guards for both displayed action fields.

**18/18 test bodies passed** in an isolated JavaScript V8 execution of
the latest GitHub VETO NOW domain, with TypeScript annotation stripping and
mocked UI file reads. These are not native TS/React/browser results.

`tests/veto-charts-watch-now-browser.mjs` now captures the exact visible
direction/price **before clicking**. After opening the real Scenario Watch
form, it requires the selected `support:price` or `resistance:price`
to exactly equal that displayed target. This prevents a test falsely
passing if Follow silently selects an unrelated valid pivot.

The updated Playwright JavaScript parsed successfully. **Playwright has
not yet run** on this exact V40 commit. The native `qa:charts:production`
build and Android checks are still required.

## Release status

**DRAFT / NOT CERTIFIED.** GitHub Actions runner startup failures and
Vercel account build-rate limits prevent claiming an exact-V40 native
success. The last confirmed READY Vercel preview is for a prior commit,
not V40; that builder's nonblocking Chromium probe lacked `libnspr4.so`.
Full Playwright tests in a suitable environment remain release-blocking.

## Intermediate native Vercel test result

The Vercel builder ran an intermediate **V40 UI-only** commit
`b6417765db06306525855e7c8f9e42b98bf8a258`, deployment
`dpl_yJheWfmHcdtphW2aVfMBH8cKMAaj`:

- Native TypeScript typechecking progressed to the Node tests;
- TAP reported **242 passed / 243 tests**, one failure;
- **test #53** in `tests/veto-charts-now.test.mjs` used an old
  *source-code regex* `onFollowScenario(nearest.scenario)` and failed
  because the new implementation correctly calls
  `onFollowScenario(followable.scenario)`.
- That stale source-contract test was updated in subsequent commit
  `33b800517340585e679e1da21770126adc24ccfd`, and the current
  18-case VETO NOW suite passed in the isolated V8 harness.

The exact newer V40 head **has not** received a successful native
Vercel build, so do not extrapolate **243/243** or **246/246** from these
facts. The browser and Android release gates remain outstanding.
