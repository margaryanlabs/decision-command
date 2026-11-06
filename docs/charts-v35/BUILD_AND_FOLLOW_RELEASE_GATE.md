# VETO Charts V35 — Exact-pivot Follow and build-release gate

This document records **actual GitHub code changes and observed external build
results** as of 2026-11-06. The branch remains isolated as draft PR #719.

## Changes in V35

- `buildVetoNow` distinguishes an inspectable scenario from a **watchable**
  scenario. Watchable means the *exact* required kind and trigger are still
  uniquely available as a current, source-backed `confirmed_pivots` level,
  with valid touch count and pivot chronology no later than the last closed bar.
- The VETO NOW button is disabled when the scenario is not watchable. It
  explicitly states why, rather than offering a CTA that cannot be fulfilled.
  No nearest-level substitution or floating point tolerance is permitted.
- Follow handoff remains guarded a second time in the Scenario Watch form.
- The Scenario sheet no longer consumes a pending Follow nonce while the
  panel is still closed, on another tab, or not yet showing Scenarios. This
  fixes a mobile drawer opening race.
- `tests/veto-charts-now.test.mjs` now has **15 tests** including missing,
  corrected, forged and future pivots plus the closed-sheet handoff race.
  All 15 test bodies passed in a *local isolated V8 harness* evaluating
  current exact GitHub source with stripped TypeScript syntax and mocked UI
  source reads. This is NOT native build or browser certification.

## What hosted build logs actually showed

- Vercel project: `veto-charts-v28-isolated-qa`, team
  `labsmargaryan-5386`; preview builds only.
- Build `dpl_CodMKjHCeA3b7uKaJka4cnqo74sg`, head `801b232`,
  failed at `typecheck:charts` with **7 TypeScript diagnostics** in four
  files: keyboard focus first/last, missing Watch props in legacy panel,
  visibility-state narrowed across asynchronous requests, and unchecked
  indexed candle ordering. Fixes committed in PR branch.
- Build `dpl_954cQSeatmhmU1PwkKjtKD68kxrv`, head `2c7daae`,
  got past TypeScript and ran native Node tests:
  **226 passed, 1 failed out of 227**. The failure was a source-code contract
  still matching the old visibility expression. Fixed in commit
  `04d1a486` by asserting the new stable visibility predicate.
- Attempting one preview-only deployment of `04d1a486` was rejected with
  HTTP 402, code `api-deployments-free-per-day` (more than 100 deployments
  in the quota period). No further Vercel deploy was possible in this turn.
- Confirmed Render workspace `My Workspace` (margaryanlabs@gmail.com)
  holds **25 of 25 services**; a dedicated V34 static QA site creation
  failed with `Hobby Tier is limited to 25 services`. Existing V10 and
  other Render previews were not modified or deleted.
- The latest source at the time of this document extends `04d1a486` with
  V35 logic, so **no public deployment of the exact V35 commit is validated**.

## Required exact-commit release checklist

```sh
npm ci --no-audit --no-fund
npm run typecheck:charts
npm run test:auto-charts
npm run test:charts-security
npm run build:charts-render
npm run qa:charts:production
```

The `qa:charts:production` gate includes the new
`test:charts-watch-browser` acceptance test against the **real React
bundle** and recorded Hyperliquid BTC/4h candles at 390px and 1440px.
It checks NOW→Follow→Watch save/reload, two-tab archive conflicts,
and failure of the live source, but this browser test is **not yet run**.

Do not publish a new V35 preview URL until the host reports READY for
that exact SHA. Do not merge the draft PR into main, execute trades,
charge customers, claim background notifications or assert profitability.
Further hosting requires either the reset of the existing Vercel quota
or an owner-authorized decision about an existing Render service slot.
