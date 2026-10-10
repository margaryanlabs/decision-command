# MARGARYAN LABS — FINANCIAL FRONTIER
## Mission Pilot P04 · Three-asset taker-flow proxy diagnostics (EXPLORATORY)

**Computed:** 2026-10-10. **Authority:** RESEARCH_ONLY. **VETO admission:** BLOCKED. **Scientific discoveries:** NONE.

### Scope and scientific integrity

A new, read-only retrieval of public **Binance USD-M futures** 15-minute candlesticks and taker-buy volume for BTCUSDT, ETHUSDT, SOLUSDT. Connector method `get_futures_usds_kline_candlestick_data`, `interval=15m`, `limit=1000`, `endTime=1791624599999` (2026-10-10 09:29:59.999 UTC), per symbol. The returned sequence was checked for full 15-minute chronology, closed bars, and basic OHLC/volume validity; all three returned 1,000 closed and continuous bars with first open **2026-09-29 23:30 UTC**, latest close **2026-10-10 09:30 UTC**.

**These are not historical full order-book L2 data.** This does **not** test the E1 depth replenishment/recovery-time hypothesis. It tests only a weak aggregated taker-flow proxy hypothesis (E1a), which has already been explored in Project Zero. Therefore neither external independence nor pristine confirmatory holdout is available.

### Exploratory frozen model specification (in-session JS diagnostic, not Python-lab replay)

- For each 15-minute *closed* bar at index `t`, define log return `r_t=log(close_t/close_(t-1))`, rolling RMS volatility `v_t=sqrt(mean(r_j^2, j=t-31..t))`.
- Target: `|r_(t+1)| > 1.5*v_t`; realized only after the next bar closes.
- Baseline logistic model features: `min(50, |r_t|/v_t)` and `v_t`.
- Extended model adds `abs(2*taker_buy_base/volume-1)` and `2*taker_buy_base/volume-1`.
- Train-only feature normalization (mean/std), deterministic batch gradient descent: 600 iterations, learning rate 0.08, L2 penalty 0.02, clamped logistic score at ±30. Do not interpret this as a hyperparameter-selected best model.
- Chronological per-symbol split on 966 feature/label rows: **train 579 / unused buffer 193 / purge 1 / test 193**.
- Compare Brier loss for baseline vs extended on the held-out period. Brier delta **extended minus baseline**; negative implies lower error.
- Descriptive 95% circular block bootstrap on the 193 per-row paired loss differences, 250 draws, 8-bar blocks, per-symbol seeded xorshift pseudorandom generator (seed `1319 + 97*asset_index`). **This interval is NOT a confirmatory p-value or adjustment for multiple testing.**

### Actual numerical observations from the connected Binance read-only market feed

| Asset | Positive test events | Baseline Brier | Extended Brier | Extended − baseline | Descriptive 95% block CI | Includes 0? |
|---|---:|---:|---:|---:|---:|:---:|
| BTCUSDT | 24 / 193 | 0.105863 | 0.108156 | **+0.002294** | [−0.000397, +0.005735] | YES |
| ETHUSDT | 24 / 193 | 0.108675 | 0.107540 | **−0.001135** | [−0.003534, +0.000668] | YES |
| SOLUSDT | 20 / 193 | 0.092744 | 0.092561 | **−0.000184** | [−0.001120, +0.000756] | YES |

### Scientific interpretation

- **No defensible incremental predictive advantage identified.** Every descriptive uncertainty interval contains zero. BTC's flow proxy worsened Brier performance versus baseline; ETH's and SOL's nominal improvements were small and inconclusive.
- Same venue and overlapping dates introduce common shocks/correlations. Three coins here are **not three statistically independent experiments**.
- The test period contains only 193 bars (≈2 days), the full feed window ≈10.4 days; generality across different market regimes cannot be established.
- JS in-session implementation followed an E1a-inspired frozen specification but was **not executed by the new Python mission runner**. No canonical raw CSV bytes or dataset SHA256 were retained in the repository. Values must be reproduced from an archived, content-hashed exchange dataset with the exact specified cutoff before treating them as durable evidence.
- The prior E1a pilot in `FINANCIAL_FRONTIER_E1_2026-10-10.md` evaluated overlapping dates and had an interval crossing zero; this report must **not** be called independent replication.

### Red-team verdict

**RETAIN THE NULL.** No promotion to VETO, no profitable strategy inferred, no estimate of crisis-probability calibration, no scientific novelty claim.

**Next experiment requiring protocol approval:** obtain sequence-complete, licensed historical L2 depth updates with provider timestamp and update IDs; preregister non-overlapping future market windows, multi-venue benchmarks and joint time-block uncertainty / error-control methods before opening outcome labels. Research a regime-dependent causal mechanism only after controlling for known microstructure and volatility processes.
