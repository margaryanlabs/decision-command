# FINANCIAL FRONTIER — E2B
## Transfer of an Hourly Market-Stress Forecast from Perpetual Futures to Spot
**Experimental run:** 2026-10-10 · **research only · no scientific discovery · no trading permissions**

### Why we tested this
E2A suggested that a simple OHLCV model can rank the chance of a large **unsigned** next-hour movement, and that adding a direct taker-flow proxy does not help on Binance USDT-M. E2B asks a narrower falsifiable question: **when E2A coefficients and validation threshold are frozen, do they work without refitting on Binance's independent spot instrument data?**

This is a **cross-market-type transport** challenge—not independent exchange/venue or calendar confirmation. Both contracts reference the same underlying assets, calendar dates, Binance infrastructure and market state; matching outcomes can result from shared underlying prices.

### Data and cutoff
Read-only connected Binance public endpoints:
- Futures USDT-M: BTCUSDT, ETHUSDT, SOLUSDT; 3 × 1500 hourly candles each.
- Spot: same symbols; 2 × 1000 hourly candles each.
- Fixed pagination cutoff: **2026-10-09 23:59:59.999 UTC**, exclude bars closing on or after cutoff.
- Futures: **4,499** bars/asset, **2026-04-05 12:00 through 2026-10-09 22:00 UTC**.
- Spot: **1,999** bars/asset, **2026-07-18 16:00 through 2026-10-09 22:00 UTC**.
- Instrument-local quality inspection: **no 1h timestamp gaps or invalid quoted OHLCV/taker-volume rows in these observed windows**.
- Features are calculated separately for futures and spot, using price and relative instrument-local 24-hour lookbacks. **No spot labels or spot features were used to fit or recalibrate the models.**
- Forecast cutoff: at close of hourly candle `t`, predict `abs(log(close[t+1]/close[t])) > 1.5 × trailing 24h RMS return as of t`.

### Preserved E2A fit (no retune on spot)
Four futures-only standardized OHLCV factors: |return|/RMS, current range/RMS, RMS ×1000, log-notional volume anomaly vs preceding 24h. Model = logistic ridge penalty 0.02, 550 iterations, rate 0.12, training-only standardization. Extended variant adds signed taker imbalance, absolute imbalance and absolute-return interaction.

Futures train: **8,049** rows (through pre-July-27 boundary, with purge). Futures validation: **2,682** rows (through pre-Sept-02 boundary, with purge). Baseline high-risk cutoff = **0.164831** (80th percentile of futures validation forecasts). Test: **2026-09-02 15:00 through 2026-10-09 21:00 UTC**, 895 hours per symbol, 2,685 rows in each *separate* contract type.

### Actual results
All scores are evaluated on the same fixed held-out calendar interval:

| Test cohort | Constant train rate Brier | Futures-trained OHLCV Brier | Futures-trained +flow Brier | OHLCV ROC-AUC |
| --- | ---: | ---: | ---: | ---: |
| Futures (2,685 / 338 events) | 0.110044 | **0.103220** | 0.103475 | 0.7092 |
| **Spot (2,685 / 339 events)** | 0.110321 | **0.103966** | **0.105158** | **0.7081** |

AUC of the flow-augmented forecast on spot = **0.6776**, versus baseline 0.7081. Spot log loss is 0.353316 (baseline) versus 0.357757 (+flow).

**Fixed high-risk cutoff from futures validation applied to spot, without refitting:**
- 517/2,685 (19.26%) of spot cases tagged as high risk; **124/517 = 23.98%** had the target event.
- Remaining 2,168 spot cases: **215/2,168 = 9.92%** had the event.
- Difference = **14.07 percentage points**, descriptive 700-replicate, 24h synchronized three-asset circular block bootstrap CI **[+9.54 pp,+18.86 pp]**.
- The indicator still produces **393 high-risk false positives** and **215 missed events** on this sample, and it predicts only *unsigned movement magnitude*, not down moves or trading returns.

**Paired spot bootstrap:** the frozen 4-factor futures model minus the training-rate constant has Brier difference **−0.006355**, descriptive 95% CI **[−0.008627, −0.004207]**. Extended taker-flow minus 4-factor model Brier difference **+0.001192**, descriptive 95% CI **[+0.000311, +0.002211]**. On this **same-period, same-exchange** sample, the flow augmentation is reliably worse under the chosen bootstrap setup. Multiple hypothesis development, dependence and post-hoc reuse prohibit broad significance/discovery claims.

### The critical adversarial check: almost identical future labels
Using the same three assets and test hours, futures and spot **large-move event outcomes are nearly identical**:
- BTC: 892 / 895 identical.
- ETH: 892 / 895 identical.
- SOL: 888 / 895 identical.
- Total **2,672 / 2,685 (99.52%)**.

**This completely changes the strength of the positive interpretation.** Transfer to Binance spot is *NOT* an independent validation of a general market risk law; its target is almost exactly a proxy for the original perpetual futures target. The modest similarity is expected from common underlying price action. An apparent strong cross-market replication would be deeply misleading.

We *retain* the negative finding: taker imbalance did not add useful information in the original futures test and made frozen transported scores worse on spot.

### By asset (spot)
| Spot instrument | Events / test | OHLCV Brier | +flow Brier | Baseline AUC |
| --- | ---: | ---: | ---: | ---: |
| BTCUSDT | 112 / 895 | 0.101893 | 0.103187 | 0.7283 |
| ETHUSDT | 111 / 895 | 0.101960 | 0.102728 | 0.7194 |
| SOLUSDT | 116 / 895 | 0.108044 | 0.109560 | 0.6947 |

Every spot asset has worse Brier after taker-flow augmentation in this test.

### Sources, replication and scientific limitations
- Actual read-only Binance futures and spot connector calls returned source data used to produce the numbers above. Data arrays were processed in-memory and **raw input hashes were not captured in this connected replay**. This is not a completed independent dataset passport.
- `research/financial_frontier_e2a/reproduce_spot_transfer.mjs` uses native Binance public REST APIs (or `--offline-dir` with six exact kline JSON arrays), emits SHA256 for each six raw source arrays and verifies fixed bar counts and continuity. Run in a permitted network-enabled Node environment to confirm raw-input hashes and numerical stability.
- The point of failure if spot migration changes candle quote fields or future exchange API pagination conventions is intentionally fail-closed, not silent fallback.
- The experiment does not use full historical L2 orderbooks and cannot confirm E1/E1B.
- Binance spot and perpetual are **not independent venues**. Samples share common shocks; cross-market transport evidence is weak because 99.52% of target labels match.
- Bootstrap draws sample BTC/ETH/SOL by synchronized blocks of 24 contiguous *hours*, not iid asset-observations. They remain descriptive, not a preregistered multiple-test corrected confidence guarantee.
- Data from 2024-early 2026, another exchange (Bybit/OKX/Coinbase), calmer and crash regimes, independent OOS, HAR/GARCH and expert nonlinear challengers, model calibration, event labeling robustness, and economic risk abstention costs have not been measured.
- No financial, causality or trading-profit claim is permitted; E2A/E2B are basic risk models and known volatility clustering may account for the effect.

### Next E2C preregistration (not executed)
Freeze E2A coefficients, do not refit after E2B. Demand a truly separate **exchange/venue** with intact kline history or a fresh future calendar sample, independent timestamps, drift checks, risk calibration and a strong HAR-style volatility baseline. Apply false-alarm costs and scenario-aware short/long risk; compare with purely volatility baselines before claiming incremental predictability.

**Scientific verdict:** This experiment supports an *expected weak transport* of conventional volatility-risk ranking and provides evidence against augmenting the model with naive taker-flow in these Binance markets. It does **not** establish any new financial principle.
