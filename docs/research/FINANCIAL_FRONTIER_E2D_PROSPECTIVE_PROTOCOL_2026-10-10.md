# FINANCIAL FRONTIER — E2D prospective research protocol
**Protocol authored:** 2026-10-10, before the proposed holdout begins.
**Status:** preregistration candidate / research-only. **No data from the future period have been used or observed.**

## Hypothesis
H0: On previously unseen OKX XRP-USDT-SWAP, DOGE-USDT-SWAP and ADA-USDT-SWAP, the **frozen** four-factor E2A model does not improve next-hour unsigned-large-movement Brier error over the fixed **range-only** E2A model.

H1: The four-factor model provides real, reproducible incremental risk information on a **later, unexamined** calendar cohort, surviving cost, calibration, strong baseline and cross-asset dependence checks.

Neither a rejected H0 nor discrimination AUC by itself demonstrates a new law of finance or a trading edge.

## Chronological prospective holdout: fixed now
- **Decision-hour opens** `t` from **2026-10-11T00:00:00Z inclusive** to **2026-11-10T00:00:00Z exclusive** (720 candidate decision times per instrument).
- For each `t`, use only OHLCV/quote notional available through close of that hour.
- Label at `t+1`: whether **|log(C[t+1]/C[t])| > 1.5 × RMS(previous 24 return hours ending at t)**.
- Evaluation is allowed only once **all** necessary next-hour observations are closed/confirmed, including the final t+1 bar at the end of the window; never attempt to use the last incomplete live bar.
- Warm-up outside the holdout starts no later than 2026-10-10T00:00Z (24 hours before first decision hour), with market-integrity checks.
- Provider: **OKX public market/history-candles**, native 1H bar, `confirm=1`, source state, instrument details and all raw provider columns retained locally as licensed/allowed.
- Require all **720 hourly decision opens per asset**; no silent dropping of interruption points. If ANY gap appears, stop the confirmatory test and publish a data-quality failure or a prewritten sensitivity analysis, not the favorable subset.
- Primary cohort: **new assets XRP/DOGE/ADA**, pooled, 2,160 candidate decisions under full data availability.
- Secondary diagnostics: BTC/ETH/SOL on the same OKX hours, *not independent price shocks*, and individual new-asset outcomes.

## Model and scoring are FIXED, not recalibrated
Four-factor and range-only logistic models are fitted solely on **2026-04-06 through 2026-07-27** Binance USD-M BTCUSDT/ETHUSDT/SOLUSDT, following E2A's original one-hour label purge. Training-specific means/std, logistic penalty 0.02, 550 gradient iterations, learning rate 0.12 remain fixed. No retraining on E2B, E2C or E2D labels, no retuning any thresholds or feature transforms.

Risk decision threshold is the old Binance validation 80th percentile **0.16483099425274403**. Its frequency of use, probability calibration, false alarms and missed events are measured rather than adjusted.

**Data-passport blocker:** raw SHA256 of the original E2A training slices from the connected execution is not yet frozen. Reproduce and cryptographically archive the nine-source inputs & metrics from `reproduce_okx_transfer.mjs` before claiming this candidate protocol is formally locked. If inputs differ beyond frozen golden tolerances, mark E2D blocked; do NOT quietly re-select the training snapshot.

## Primary decision rule, fixed before observations
- Main score: paired Brier-difference `Brier(four-factor)-Brier(range-only)` on the 2,160 candidate XRP/DOGE/ADA observations.
- Main null is **nonnegative** difference; the challenger beats the simple baseline only when the upper **one-sided 97.5%** jointly-timestamp-resampled block-bootstrap confidence bound on the paired difference is strictly below zero.
- Resampling groups all assets by shared UTC hour, **24h contiguous blocks**, 2,000 repetitions, fixed seed 20261010. Report the full two-sided 95% interval as well. This test does NOT automatically handle all nonstationarity; it is necessary but insufficient.
- Conservatively require no single new instrument to show a meaningful deterioration in paired Brier. If all three do not show the same sign, report failure/heterogeneity.
- Secondary scores: training-rate climatology Brier, log loss, ROC AUC, reliability diagram/calibration intercept+slope, Brier by volatility tercile, false-positive/false-negative counts at frozen threshold, high-risk coverage fraction, local top-quantile risk enrichment.
- Secondary sensitivity: 12h/48h time blocks, shocks clustered by asset/time, ±25% event-label volatility threshold, a HAR-like 1/24/168h non-model stress comparator after a separate registered baseline specification. **No post-hoc promotion of sensitivity wins to primary success**.
- Never translate hourly movement risk into BUY/SELL or black-swan alarm quality without separate data.

## Publication firewall
The public VETO `/frontier` may display a research record only after the observation window closes, inputs are stored with hashes, independent reproduction completes and results (positive or negative) receive editorial review. Any outcome remains **exploratory** until checked over additional unseen market regimes and scientific critics. No VETO risk model, trade bot, allocation engine, live score or production decision code may import research experiments.

## Failure conditions
The E2D experiment explicitly fails or becomes non-evaluable upon missing data, broken sequence, a changed frozen model, lookahead in labels, material source drift, wide uncertainty including zero, contradictory individual-asset outcomes or degraded probability calibration. These outcomes must be documented and not hidden.

**This is a concrete future hypothesis protocol, not evidence that the experiment has already run.**
