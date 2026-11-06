# VETO Charts V31 — Watch Integrity Pass (isolated PR #719)

## Reason for change

Reviewing V29/V30 exposed a potentially dangerous behavior: the Watch form
used to silently fall back to the first available source level when its
previously selected threshold no longer matched the live chart. For a trading
research product, **substituting an unagreed threshold is unacceptable**.

The V31 changes harden the existing Watch subsystem without moving the
underlying VETO Intelligence research engine, chart renderer, production
deployment, billing, database schema, or user archives.

## Corrections committed

1. `resolveWatchSelectedLevel(levels, selection)` only resolves an explicit
   key to exactly one valid, finite, positive, source-backed support/resistance
   level. Empty, stale, invalid or ambiguous selections resolve to `null`.
2. The Watch level dropdown now starts with a deliberate "Choose a verified
   level" prompt. When source levels change, the stale previous selection is
   disabled and explained; the app never silently replaces its threshold.
3. Scenario Lab and VETO NOW prefill the **exact** verified threshold, not a
   different level within a floating-point tolerance. A missing match displays
   an explicit warning and disables creation until the user selects a current
   level.
4. Creation state updater rechecks the ten-watch capacity atomically. Rapid
   clicks never remove the oldest local observation through `slice(0, LIMIT)`.
5. Remote Watch polling resumes promptly when tab visibility returns while
   an in-flight request is aborting. This remains only an **open-page**
   feature, not a background notification service or guaranteed delivery.
6. "Other markets" now distinguishes active watches from already finished
   or data-gapped observations. The UI does not claim finished records are
   still being monitored.
7. `buildVetoNow` abstains from a safe-integer millisecond timestamp that is
   outside JavaScript Date's representable range; no toISOString render crash.

## Verification conducted

- 12/12 current `tests/veto-charts-watch-center.test.mjs` test bodies passed
  in an isolated V8 harness using current GitHub code with TypeScript
  annotations stripped. For source-contract cases, a mocked reader supplied
  current GitHub UI files.
- 11/11 `tests/veto-charts-now.test.mjs` test bodies passed in the same type
  of isolated harness, including unrenderable timestamp abstention.
- Existing `tests/veto-charts-scenario-watch.test.mjs` was previously
  evaluated (14/14) in an isolated V8 harness. This is NOT fresh native Node
  test certification for the current full branch.
- Native `npm run typecheck:charts`, full Node unit tests, actual Vite bundle,
  browser UI, Android WebView and live provider QA are **not passed** for this
  branch: connected GitHub Actions reports startup_failure, Vercel reports a
  build rate limit, and private GitHub cannot be cloned anonymously into the
  current local runner.

## Release decision

**DRAFT — NOT RELEASE READY**.

Do not merge, deploy, issue server/background monitoring claims or invite
paying users until the exact branch passes native TypeScript/build/security
checks and manual mobile + real candle tests. Real source corrections,
concurrent clicks, archive restoration, background/foreground transitions and
point-in-time replay all require interactive acceptance testing.

This release does not execute trades, generate calibrated forecasts, or create
an immutable server audit trail. These boundaries must remain visible.
