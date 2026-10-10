# MARGARYAN LABS — FINANCIAL FRONTIER
## E2A: The Predictability Boundary — Selective Market-Stress Risk
**Research date:** 2026-10-10 · **State:** exploratory historical pilot, NOT a new law, NOT a trading signal.

### Research question (fixed in advance)
Can a simple historical-candle risk forecast distinguish more fragile from less fragile near-term conditions *on unseen chronological data*? Does aggressive taker-flow imbalance add incremental risk-prediction information? An "abstention" boundary is operationally meaningful only if calibration, uncertainty and false-alarm tradeoffs justify it.

**Null 1:** No reduction of future hourly large-move Brier loss beyond the fixed training-climatology prediction.
**Null 2:** Taker-flow augmentation has no conditional Brier improvement beyond the regularized OHLCV baseline.
**Null 3:** The upper validation-calibrated fifth of forecast risk does not have a higher observed event rate than its complement in the untouched test window.

Rejecting any of these hypotheses within a single period does **not** prove a new financial principle. Ordinary volatility clustering and volume effects are long known.

### REAL market data acquisition (Binance connector, read-only)
- Venue/instruments: Binance USDT-M futures **BTCUSDT / ETHUSDT / SOLUSDT**, 1-hour OHLCV plus **taker-buy quote notional**. No book snapshots, trades-by-ID or L2 reconstruction.
- Endpoint contract: `get_futures_usds_kline_candlestick_data` / public `/fapi/v1/klines`; per asset, **three backward-paginated blocks of 1,500 candles**, ending at fixed cutoff `2026-10-09T23:59:59.999Z`. As a conservative guard, a candle closing **exactly** on cutoff is omitted.
- **4,499 hourly bars per instrument** after that boundary exclusion; initial observed opening `2026-04-05 12:00 UTC`, last included opening `2026-10-09 22:00 UTC`.
- Continuity check: **zero missing 1h intervals in these three instruments** and zero detected malformed OHLCV/quote-volume rows, in the retrieved 4,499-bar windows.
- Warm-up: 24 hours; each row uses a one-bar future label. **4,474 candidate rows per instrument** (13,422 across instruments).
- Actual connector computation was performed. `reproduce.mjs` is provided to obtain and re-run the same source dataset in a network-enabled Node environment, or to re-run against locally stored JSON arrays using `--offline-dir`. An independent rerun using a separately downloaded, hashed frozen dataset remains to be done. Do not invent a checksum.

### Pre-specified causal-time constraint
At close of hour `t`, features may use hourly candles through `t` only. Event at `t+1` is `1{|ln(C[t+1]/C[t])| > 1.5 sqrt(mean(r[t-23..t]^2))}`.

All features available at `t`: normalized same-hour absolute return, normalized range, trailing return RMS, quote-volume log surprise relative to preceding 24 hours. Added candidate features: signed taker imbalance, absolute imbalance, and imbalance × normalized latest absolute return. They are **not** genuine book depth or a price-direction target.

Fixed regularized pooled logistic models: training-only standardization, coefficients updated with 550 full-batch gradient iterations (learning rate 0.12, weight penalty 0.02; intercept unpenalized). No random parameter search. Models fit **training only**.

**Chronological splits by aligned UTC hour across all assets (one-hour boundary purge)**:
- Training 8,049 rows: begins 2026-04-06 12:00 UTC, through 2026-07-27 06:00 UTC (one final boundary-crossing label discarded).
- Validation 2,682 rows: starts 2026-07-27 08:00 UTC, ends 2026-09-02 13:00 UTC (one final boundary-crossing label discarded).
- Test 2,685 rows: 2026-09-02 15:00–2026-10-09 21:00 UTC, containing 338 large-move events.
- Validation outcomes were **not** used for fitting or model-choice search. Validation **predictions only** set a single fixed baseline high-risk cut at the 80th percentile.

### Actual out-of-sample performance

| Pooled test: 2,685 observations / 338 events | Train climatology | OHLCV baseline | + taker imbalance |
|---|---:|---:|---:|
| Brier loss, lower better | 0.110044 | **0.103220** | 0.103475 |
| Log loss, lower better | 0.378518 | **0.351296** | 0.352309 |
| ROC AUC | 0.5000 | **0.7092** | 0.7006 |

**Taker-flow augmentation does NOT improve performance**: extended minus baseline Brier **+0.0002544** (worse; 650 draws, 24-hour circular bootstrap resampling **synchronized BTC/ETH/SOL hourly observations**; descriptive 95% interval **[−0.000408, +0.000906]**, includes 0).

**Selectivity boundary (validation-derived 80th-percentile baseline risk threshold 0.164831):**
- Test coverage marked high risk: **542 of 2,685 (20.19%)**.
- Realized next-hour large move among marked high risk: **137/542 = 25.28%**.
- Realized next-hour large move outside marked high risk: **201/2,143 = 9.38%**.
- Difference **15.90 percentage points**, descriptive 24h cluster bootstrap interval **[+11.64 pp, +20.27 pp]**.
- This is evidence of *within-period* risk ranking, not a forecast of direction, crash or profitability. The high-risk subset still contains **405 non-events** and the lower-risk subset **201 missed events**; no claim of reliable early crisis warning is justified.

### Additional ablations (post-hoc, exploratory; same untouched test cohort reused)

To assess whether the 4-feature model merely echoes a simpler measure of market turbulence, the **same frozen training regime** was used to fit an additional fixed set of nested 1–2 feature logistic baselines. This analysis was conducted *after* seeing the first E2A metrics. It is a diagnostic/falsification exercise, not an independently pre-registered confirmatory comparison.

| Exploratory model, test 2,685 | Brier ↓ | ROC AUC ↑ |
| --- | ---: | ---: |
| Latest normalized abs return only | 0.107406 | 0.6281 |
| Latest normalized candle range only | **0.104229** | 0.6842 |
| Trailing 24h return RMS only | 0.108226 | 0.6281 |
| Abs return + candle range | 0.104275 | 0.6846 |
| Four-feature original OHLCV baseline | **0.103220** | **0.7092** |

The range-only model accounts for much of the apparent risk discrimination. The extra OHLCV features show a modest *nominal* improvement, but no independently computed difference interval against the range-only benchmark was available at the time of this report. These ablations strengthen the interpretation that already-known volatility clustering is the dominant mechanism, not a newly discovered law.

### Falsification and weakness check
- The basic OHLCV model appears to stratify hourly return amplitude within this holdout. **But extreme-move autocorrelation and known volatility clustering are strong simple explanations.** This is not a new law and may deteriorate under different conditions.
- Adding simple taker-buy imbalance did **not** outperform the simpler baseline on heldout Brier and AUC. A generic statement that "order flow predicts crises" is unsupported by this pilot.
- Correlation of BTC/ETH/SOL is severe. Even a shared-time block bootstrap is *not* independent multi-venue replication.
- Only approx. six months of market context, approx. five-week test window, limited risk outcomes, no stress-regime test holdout, no sensitivity to different exchange designs, fees, slippage or actual execution.
- The current positive risk segmentation result does not yet establish calibrated individual probabilities or causal mechanisms; a proper calibration intercept/slope, expected calibration error, PR-AUC, uncertainties in longer crisis windows and realized false-alarm operational costs are still needed.
- The trial was designed under active iterative research. While the test cohort was not refit after inspection, it cannot be treated as a formally locked independent registered experiment.
- No source input SHA256 from the connected tool was archived during this run. The `reproduce.mjs` script computes a real SHA256 of locally fetched source arrays when separately executed and should be used to create a frozen data passport.

### Next planned experiment (E2B; NOT executed)
1. Freeze this simple OHLCV model and threshold **without any more tuning**.
2. Acquire >=18 months of hourly data including independent stress episodes and periods NOT used above, preferably an independent exchange as well.
3. Compare to trivial last-hour absolute return, rolling range, HAR/GARCH/realized volatility, and calibrated nonlinear baselines; apply complete label purging and perturbation tests.
4. Evaluate conditional **cost of abstention** separately from raw event precision (missed risk, prevented exposure, false positives).
5. Report asset/venue/market-phase-specific confidence and multiperiod calibration; reject it if uplift disappears under those controls.

### Reproduction
Run from repo root with Node 22+:
```sh
node research/financial_frontier_e2a/reproduce.mjs
# or, to avoid network:
node research/financial_frontier_e2a/reproduce.mjs --offline-dir /absolute/path/to/raw-klines
```
The offline folder must have three full reverse-paginated Binance kline-array JSON files named `BTCUSDT.json`, `ETHUSDT.json`, `SOLUSDT.json`. The script enforces the expected 4,499 nonboundary bars, timestamps, lack of gaps, loss metrics, bootstraps and no-production authority. It does **not** place orders.

**Classification:** one exploratory, real-market forecasting-risk pilot. A scientifically new, independent, generalizable financial principle has NOT been demonstrated.
