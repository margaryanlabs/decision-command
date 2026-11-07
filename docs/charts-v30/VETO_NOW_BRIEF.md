# VETO Charts V30 — VETO NOW × Watch

## Product outcome

One small, immediately readable research summary connected to a *real*
closed-candle chart. The user sees verified market structure and the nearest
current conditional boundary, then follows that exact scenario through the
existing local Watch system. No new decision model, fake prices or LLM prose.

This is an incremental layer in the V29 isolated branch, not a new app:
`feature/veto-watch-center-v1-20261106` / draft PR #719. Nothing is merged
or deployed to production by this change.

## Implemented

- Pure `buildVetoNow` projection in `src/domain/veto-charts-now.ts`.
  Requires READY analysis, 60+ real closed bars, valid observed last close and
  timestamp, scenario provenance, finite numerical inputs, and an exact
  `chartSliceKey` match. Otherwise it abstains.
- Distinguishes CURRENT / HISTORICAL / WITHHELD. Historical context displays
  facts available at the frozen replay cursor but never allows Watch creation.
- Nearest conditional boundary is chosen by observed distance, with priority
  for as-yet-approaching conditions. A crossed boundary is labelled **unconfirmed**;
  no profitable-trade language or numerical success probability is invented.
- Optional ATR-normalized distance only when positive, finite ATR14 exists.
- New VETO NOW brief in the existing `VetoTerminalIntelligence` first-fold
  research space. It retains all older research panels, scenarios, evidence,
  Time Machine and Ask VETO; does not rewrite native candlestick rendering.
- The first-fold **Follow condition** button passes an exact causal scenario
  to `VetoChartsContextPanel`, guarded again against revised candle history,
  stale source, wrong symbol/timeframe and Replay.
- The existing Watch form preselects the exact matching source-backed level;
  if the source no longer verifies it, creation remains disabled and explains
  why. No silent fallback to a different threshold.
- Dark/white neutral theme CSS and narrow-mobile stacking via
  `veto-watch-center.css` without changing the original chart canvas.

## Automated tests

`tests/veto-charts-now.test.mjs` is wired into
`npm run test:auto-charts`. Ten tests cover:

1. Nearest verified scenario and ATR-normalized distance.
2. Crossed condition is not mislabelled as a new breakout.
3. Replay is visibly historical.
4. STALE/INSUFFICIENT abstention.
5. Malformed price, candle time and insufficient history fail closed.
6. Forged or future-created hypotheses abstain.
7. Identical boundaries are deduplicated.
8. Source-level React integration/CTA and theme contract.
9. Foreign or revised snapshot identity is rejected.
10. Numeric overflow is rejected rather than displayed.

Isolated JS V8 evaluation of the actual GitHub domain source with TS
annotations removed, and simulated readFileSync for source contracts: **10/10
test bodies passed**. This is not an actual Node, TypeScript, browser or
physical Android certification. Prior V29 isolated Watch tests were 23/23,
covering separate functionality.

## QA / release blockers

- `npm run typecheck:charts`, `npm run test:auto-charts`,
  `npm run test:charts-security`, `npm run build:charts-review` and
  responsive browser/Android checks of the **current branch commit** have not
  passed in a real build runner here.
- The connected Vercel team reports a build-rate-limit (402); GitHub Actions
  showed startup_failure before tests could execute. No production deployment
  or public preview of this revision is certified.
- Watch runs only while the page is visible, on the user's device. Background
  push or Telegram alerts require a separate server scheduler and verified
  delivery architecture. Nothing here guarantees trade profitability.

## Manual acceptance scenarios

- With a live valid source, the brief renders an observed structure and the
  nearest source-derived condition; one press opens the Watch form with
  exactly that boundary.
- On a stale/error or insufficient source, no Follow action is enabled.
- During Replay, only historical context appears; no Watch action is enabled.
- Corrected OHLCV changes `chartSliceKey`, and a pending old scenario cannot
  be converted to a live watch.
- BTC/ETH/SOL market switching resets invalid prefill and preserves the
  independent local watch archive.
- Mobile widths 360/390/768 and desktop 1440/1920: no sideways overflow,
  overlapping chart, or inaccessible button; both dark and light.
