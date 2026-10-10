# MARGARYAN LABS — FINANCIAL FRONTIER E2C

## The Predictability Boundary: Cross-Exchange and Unseen-Asset Falsification

**Research session:** 2026-10-10. **Status:** observational exploratory study, NOT a new financial law, trading signal or production admission.

### Why E2C exists

The E2A model on Binance BTC, ETH and SOL futures predicted whether the **magnitude** of the next hourly return exceeded 1.5 times the trailing 24-hour return RMS. E2B moved a frozen version of the model to Binance spot for the *same assets and dates*, but showed **99.52% identical future event labels**, a weak test of independent generalization.

This experiment is stronger on two separate dimensions:
1. **Another trading venue:** OKX USDT perpetual futures, not Binance.
2. **Never-trained assets:** XRP, DOGE and ADA, none used as model training instruments.

The test still shares the same global crypto time window. Selection of this challenge occurred after E2A/E2B, so it is exploratory and is not a statistically pristine independent confirmation.

### Actual acquired observations and integrity

- Training source: Binance USD-M futures public hourly candles, BTCUSDT, ETHUSDT, SOLUSDT. Three backward-paginated 1,500-bar pages per instrument, bounded end **2026-10-09 23:59:59.999 UTC**. 4,499 included consecutive hourly bars per symbol, starting 2026-04-05 12:00 UTC and ending 2026-10-09 22:00 UTC. Their last boundary-close bar was conservatively excluded.
- Independent-exchange source: official **OKX** market/history-candles, `bar=1H`, **10 disjoint 100-hour pages per instrument**, 6 instruments: BTC-USDT-SWAP, ETH-USDT-SWAP, SOL-USDT-SWAP, XRP-USDT-SWAP, DOGE-USDT-SWAP, ADA-USDT-SWAP.
- Each OKX instrument yielded **1,000 consecutive hourly candles** dated **2026-08-29 08:00 UTC through 2026-10-09 23:00 UTC**, all returned with `confirm=1`; no observed gaps or invalid rows in the retrieved window.
- OKX kline array `[ts, o, h, l, c, vol, volCcy, volCcyQuote, confirm]`; quote turnover `volCcyQuote` is used as the fourth feature. Normalization is separately computed in each instrument from the 24 previous observations and Binance training standardization. **No OKX labels, observations, thresholds or coefficients are used in training.**
- Sources: OKX official API https://www.okx.com/docs-v5/en/#order-book-trading-market-data-get-history-candles ; Binance USD-M https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data
- Acquisition was executed via read-only connected Binance and public-web retrieval. The combined in-memory result was scored and bootstrapped; **exact SHA256 hashes of that connector execution were not retained.** The separately created reproducer calculates all nine raw-source hashes during a later rerun.

### Frozen experimental design

Original E2A frozen model uses exactly four covariates: (1) current absolute log return divided by trailing RMS, (2) within-hour high/low log range divided by trailing RMS, (3) trailing 24-hour RMS scaled x1000, (4) current quote-volume surprise against the preceding 24 hours. Regularized pooled logistic regression, weight penalty .02, 550 full-batch iterations, learning rate .12. Standardization uses training only.

A second **range-only** comparator uses the identical training procedure with feature 2 only. Its inclusion was motivated by E2A post-hoc ablations, and should not be described as preregistered before all exploration.

Aligned UTC chronological cohorts: **8,049 Binance futures training** cases, **2,682 Binance futures validation** cases, 1-hour boundary-label purge. The futures-validation-only fixed upper-20th risk threshold is **0.164830994**. Test period: **2026-09-02 15:00 through 2026-10-09 21:00 UTC** (895 decisions/instrument).

### TEST A: Independent OKX exchange, previously seen BTC/ETH/SOL assets

| OKX BTC/ETH/SOL (2,685 cases) | Result |
|---|---:|
| True large-movement events | 340 |
| Train-rate constant Brier | 0.110598 |
| Frozen Binance 4-factor Brier | **0.103592** |
| Frozen Binance 4-factor ROC AUC | **0.7097** |
| High-risk bucket | 547 cases / 140 events (25.59%) |
| Remaining bucket | 2,138 cases / 200 events (9.35%) |
| Descriptive 650× 24h synchronized block 95% interval, model minus constant | **[−0.009362, −0.004570]** |
| Descriptive high-vs-low event-rate uplift interval | **[+11.91 pp, +20.67 pp]** |

**Adversarial dependence check:** BTC label matches Binance in 894/895 test hours, ETH in 893/895, SOL in 892/895. **2,679/2,685, or 99.78%, of next-hour event labels agree across the two exchanges.** Therefore the positive transfer to BTC/ETH/SOL is **not independent future-market event replication**, notwithstanding different trading venues.

### TEST B: Independent OKX exchange, previously UNSEEN XRP/DOGE/ADA instruments

These three contracts played **no role** in fitting the Binance BTC/ETH/SOL coefficients or choosing the threshold. The test covers the same historical dates and thus shares system-wide shocks and possible multi-experiment selection bias.

| OKX XRP/DOGE/ADA, 895 per instrument | Train-rate constant Brier | Simple range-only Brier | Four-factor Brier | Four-factor AUC | Large-move events |
|---|---:|---:|---:|---:|---:|
| XRP-USDT-SWAP | 0.105340 | 0.102411 | **0.101089** | 0.6987 | 107 |
| DOGE-USDT-SWAP | 0.110321 | 0.107143 | **0.106126** | 0.6946 | 113 |
| ADA-USDT-SWAP | 0.108661 | 0.106278 | **0.105488** | 0.6938 | 111 |
| **Pooled 2,685 cases** | **0.108107** | **0.105277** | **0.104235** | **0.6915** | **331** |

Descriptive clustered uncertainty (650 replicates, circular 24-hour blocks jointly resampling all three instruments):
- Four-factor Brier minus training-rate constant: **−0.003873**, descriptive 95% interval **[−0.005747, −0.002027]**.
- Four-factor Brier minus range-only competitor: **−0.001043**, descriptive 95% interval **[−0.001780, −0.000297]**. The interval does not cross zero under this **post-hoc, uncorrected resampling design**, but independent time-regime reproduction is required and the result is **not a general market principle**.
- Higher-risk classification using a frozen 0.164831 threshold tagged **296/2,685 = 11.02%** of observations (rather than 20% on the Binance validation set). **77/296 = 26.01%** had a large next-hour movement; the remaining **254/2,389 = 10.63%** did. The descriptive difference interval **[+8.70 pp, +21.88 pp]**.
- Important deployment finding: bucket coverage changed from an intended 20% (calibrated on Binance training-validation) to **11%** on different OKX assets. Thus the risk percentile *does not transport unchanged* and requires fresh calibration before any operational use.

### Scientific interpretation and falsification

**What holds in this sample:** without any fitting on OKX, the four-factor score **appears** to rank the probability of a large **unsigned** future hourly move across three assets that were never in the model training set. Some incremental discrimination beyond a single range factor is present on this retrospective sample.

**What has NOT been established:** a novel market regularity; causal order-book resiliency; trading profitability; directional returns; live predictive stability; independence of market regimes; license for production alerts, allocations or order execution. Volatility clustering is an older, well-known principle that could explain most of this effect. Model selection and experiment iterations mean nominal confidence intervals cannot be read as independent confirmatory statistical significance.

**Cross-exchange warning:** BTC/ETH/SOL OKX and Binance event labels were **99.78%** identical. An apparent "replication on a second venue" for identical underlying assets and the same calendar window says little about transfer to truly different systemic events. XRP/DOGE/ADA avoid exact matching-asset dependency but still share crypto market shocks during the same period.

**Error and welfare metrics remain missing:** the high-risk flag produced **219 false positives** among 296 flagged cases and **254 missed large moves** among low-risk cases on previously unseen assets. Nothing here supports actionable trading, crisis detection, or the premise that a model can avoid black swans.

### Reproducibility and open gates

Source code: `research/financial_frontier_e2a/reproduce_okx_transfer.mjs`.

~~~sh
node research/financial_frontier_e2a/reproduce_okx_transfer.mjs
# or re-run locally, without any external network requests:
node research/financial_frontier_e2a/reproduce_okx_transfer.mjs --offline-dir /absolute/path/to/raw-kline-json
~~~

The offline directory must include `BTCUSDT_futures.json`, `ETHUSDT_futures.json`, `SOLUSDT_futures.json` and `BTC-USDT-SWAP_okx.json`, `ETH-USDT-SWAP_okx.json`, `SOL-USDT-SWAP_okx.json`, `XRP-USDT-SWAP_okx.json`, `DOGE-USDT-SWAP_okx.json`, `ADA-USDT-SWAP_okx.json`. Inputs are JSON arrays in each provider's original format.

The script enforces a fixed historical cutoff, exact expected full windows, contiguity and confirmed OKX bars, training embargo, out-of-asset/venue isolation, full/range/constant comparisons, block uncertainty, provenance hashes, and zero trade authority. A standalone run in a network-enabled environment with saved cryptographic dataset passport and acceptance tests is **still outstanding**.

### Next E2D preregistration
Test only after the above procedure and source assets are frozen. Do not tune E2C after inspecting results. Acquire long historical windows spanning genuinely different volatility systems, independent crisis and low-volatility periods (not the same September–October window), ideally another venue. Include strong HAR-RV, GARCH or nonlinear volatility controls, proper probability calibration, cluster/time hierarchical uncertainty, multiple-testing correction and real false-positive/abstention costs.

**Verdict: useful but preliminary out-of-instrument/out-of-exchange risk-ranking evidence. No new financial law proven.**
