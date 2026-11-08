# VETO Charts V69 — Historical Evidence Benchmark

Base: V68 PR #744. No Supabase, pricing, registration, VETO Intelligence core writes, hosted services, migrations or trading execution.

## Scope actually implemented

- Pure point-in-time retrospective S/R evaluation from recorded **closed OHLCV**.
- Same existing VETO AutoChart algorithm is rerun separately on each historical prefix. Each origin timestamp is \`T + 1ms\`, where Hyperliquid \`T\` is the inclusive bar end. Never run today's chart analysis once and use its levels at historical dates.
- Strict contiguous, chronologically ordered, unique 4h/1h/etc candle input, validated by existing \`closedAutoChartCandles\` and exact interval boundaries. Malformed data causes **WITHHELD**, not silent interpolation.
- Fixed, pre-registered evaluation: start at 60 closed candles, every 4th origin, horizon 8 future bars; same origin/side for all three comparisons; chronological 70% training + 8-bar embargo + 30% holdout.
- Levels:
  1. **VETO**: nearest confirmed pivot-cluster S/R on the corresponding side of the origin close, from the current prefix only.
  2. **ROLLING20**: rolling minimum low / maximum high of the most recent 20 closed bars.
  3. **PLACEBO**: deterministic signed distance matching: VETO distance × factor in [0.75, 1.25], hash of origin/side/fixed seed, without future prices.
- Evaluate each candidate on the **same 8 future closed candles**. A valid touch requires a future OHLC range to include the price level (no assumed gap fill). Reaction/break requires a future *close* in the expected/opposite direction by 0.5× origin ATR14. Outcomes: REACTED, BROKEN, UNRESOLVED, NOT_TOUCHED, GAPPED_PAST.
- Ratios are conditional: REACTED/(REACTED+BROKEN) only. Touch rate, resolved rate, gaps, unresolved and no-touch denominators are displayed or returned separately.
- The **Research/Проверка** tab is loaded only when opened in existing VETO LIVE. It uses the already-verified chart candle objects and no additional API. It does not overlay or modify candles, scenarios, labels, levels, Watch, paper trading, Decision Engine, Replay or Market Memory.
- CLI source report uses the committed BTC 4h recorded Hyperliquid fixture only; no invented market history.
- Tests: reproducibility, fixture source metadata, no-lookahead via future tail perturbation, holdout-origin embargo, matched denominators, invalid candle rejection, non-trading boundaries, actual Chromium phone/desktop interaction.

## Integrity limitations

**This is reconstructed research, not a historical record of predictions VETO actually made.** It cannot claim that the product was live/predicting at earlier dates. No trading signal, wallet/account decision or return simulation.

- All three methods have the same eligible origin/side pairs. Sampling is **conditional on VETO producing a confirmed level**. Do not market the result as general performance across all market situations.
- The random placebo is a distance-similar sensitivity control, not an independently tradable competitor strategy.
- Adjacent evaluations use overlapping 8-bar outcome windows and share market trends. Standard binomial confidence intervals would be misleading here due to overlapping outcomes, so **none are displayed**. No independence or statistical significance claims are permitted.
- Trigger/close success rates are not trading win rates. There is no order fill, market impact, spread, fees, financing, funding or slippage model here.
- Holdout outcomes require **at least 30 resolved VETO touches** for descriptive reportability, and more time-separated, multi-asset/out-of-sample evidence is needed for any persuasive competitive claim.
- Dataset has market, venue, interval identity only because it is validated by the ingestion fixture. Standalone Candle type does not embed symbol/venue. Production multi-source benchmark must pass a strong source-bound envelope.

## How to evaluate

From the exact V69 branch checkout:

\`\`\`sh
npm run test:charts-level-benchmark-v69
npm run report:charts-level-benchmark-v69
npm run typecheck:charts
npm run typecheck
npm run build:charts-render
# Linux with Playwright Chromium and required system libraries:
npm run qa:charts:review-browser
npm run qa:charts:production
\`\`\`

The CLI JSON reports \`sourceType=RECORDED_OHLCV\`, training/holdout counts, provenance and caveats. A fixture is not proof of live provider uptime or current model quality. The browser test opens VETO LIVE → Проверка at 390 and 1440 px, checks the research-only status and preserved candle count.

A Vercel \`READY\` static preview is **not** Chromium-certified; production needs strict Ubuntu CI and physical Android signoff. If Vercel rate limits the build, do not claim a new preview exists.

## Next technical work without Supabase

- V70: improve the test protocol with independent non-overlapping event cohorts and block/bootstrap uncertainty only when sufficient multi-date, multi-asset evidence exists.
- Persist real prospective hypotheses only after Supabase + consent/RLS are correctly enabled.
- Add historical OI/funding only once source timestamps and snapshot storage exist; do not backfill future-discovered observations as archived forecasts.
- Continue VETO LENS plain-language source explanations and mobile chart touch QA.
