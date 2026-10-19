# MARGARYAN LABS — FINANCIAL FRONTIER E1
## Structural Market Resilience · Research protocol & exploratory pilot
**As of:** 2026-10-10 · **Authority:** RESEARCH_ONLY · **Production admission:** NOT APPROVED

### Decision / scientific status
- **E1a completed (exploratory):** Historical Binance USDT-M futures *OHLCV + reported taker-buy volume* used to test a **price-impact proxy**, NOT actual L2 book replenishment.
- **E1 (direct L2 hypothesis) NOT evaluated on historical markets:** a sequence-complete, historical L2 order book was not available through the tools used in this run.
- **Six synthetic invariant tests passed locally** for `research_e1_resilience.py`. They establish implementation behavior on fixtures, not predictive ability on real markets.
- **No signal, score, trade execution, production API, or decision behavior was modified.**

### Hypothesis — pre-registered for subsequent direct-L2 study
Conditional on current spread, depth, aggressive-flow imbalance, recent volatility and market/asset fixed effects, **historically observed recovery time of order-book depth after depletion shocks** contains incremental information about the probability of an adverse future price event.

Null: conditional incremental information = zero. A positive result within the same market period is insufficient; require a frozen OOS test set, cross-venue checks, calibration and model risk analysis.

### Mathematics & data contract
At each time `t` let `m_t = (best_bid_t + best_ask_t)/2`.
Define side-specific quote notional within a fixed relative band `epsilon`:

`D_bid(t,eps) = sum(price_i * size_i for bid levels with price_i >= m_t(1-eps))`,

`D_ask(t,eps) = sum(price_i * size_i for ask levels with price_i <= m_t(1+eps))`.

For each side, an event begins if `D_s(t) < 0.5 * median(D_s(t-8),...,D_s(t-1))`. Its baseline is **fixed at event start**. It completes only when subsequent observed `D_s >= 0.8 * event_baseline`. `tau_s` is time to observed completion. Current active events are right-censored and cannot contribute future durations. E1 feature at `t` uses only completed historical episodes with completion time <= t.

Prototype returns depth ratios, median previous completed `tau`, spread, event counts and censor counts. A **minimum of 3 completed events per side** is an engineering floor, NOT statistically adequate for production. Output explicitly marks insufficient evidence. It rejects missing/unsorted/locked books, inadequately covered band and timestamp gaps. Price-band recovery is an *observational proxy*: cancellations, replenishment, midprice migration and quote repositioning cannot yet be separated.

**Proper data required:** exchange + instrument ID, correct tick/lot/contract normalization, UTC exchange timestamps, ingest timestamps, exchange sequence IDs, full L2 snapshot and every depth update with REST/WebSocket reconstruction, trade aggressor side, exchange outages and delisting metadata, associated price, provider rights, and gap flags. Reconstruct sequence before measuring; for an unrepairable gap, the experiment fails closed. A one-off book snapshot or an OHLCV/aggregated bookDepth archive cannot measure L2 recovery time.

### 2026-10-10 historical pilot E1a — Binance market facts
Source: Binance connector `get_futures_usds_kline_candlestick_data`, `BTCUSDT/ETHUSDT/SOLUSDT`, interval `15m`, limit `1500`, `endTime=2026-10-09T23:59:59.999Z`. Returned **1,499 closed bars each**, from **2026-09-24 09:00 UTC through 2026-10-09 23:30 UTC**. Every matched feature row uses 48 warm-up bars and next-bar labels only after the 15-minute bar is complete; 1,450 aligned feature timestamps per asset.

Target: the next 15-minute absolute log-return exceeds 1.5 times the trailing 32-bar RMS return, where the threshold is known as of bar close. This is an event magnitude forecast; no directional alpha or trading profitability is inferred.

Pooled three-asset logistic regression with training-only scaling, L2-penalized weights and fixed pre-experiment settings (750 iterations, learning rate 0.08, penalty 0.018). Same chronological split by timestamp across assets:
- Train: 2,610 observations, 2026-09-24 21:00 to 2026-10-03 22:15 UTC.
- Buffer/validation (unused in training/tuning): 870, 2026-10-03 22:30 to 2026-10-06 22:45 UTC.
- Test: 870, 2026-10-06 23:00 to 2026-10-09 23:15 UTC; 115 positive events.

**Baseline**: latest |return|/trailing RMS, candle range/RMS, log-notional-volume standardized against previous 32 bars, trailing RMS. **Extended proxy**: baseline plus absolute taker imbalance, approximate return-per-imbalance impact ratio, lagged flow persistence and same-bar signed flow×return. These proxy features are not identified L2 depth/replenishment.

| Out-of-sample, pooled 870 | Training-rate constant | Baseline | Extended proxy |
|---|---:|---:|---:|
| Brier (lower better) | 0.114740 | 0.107451 | 0.107225 |
| Log loss (lower better) | 0.390646 | 0.360243 | 0.358911 |
| ROC AUC (higher better) | 0.5000 | 0.7258 | 0.7317 |

Brier delta = **−0.00022605** (extended minus baseline), equivalent to a small nominal improvement. A **700-replicate, 16-bar circular block bootstrap**, resampling simultaneous cross-asset observations together, estimated a descriptive 95% CI of **[−0.001254, +0.000973]**. **Interval crosses zero. No statistical evidence of robust incremental forecasting benefit.** Do not promote the hypothesis or report this as a discovery. The short ≈3-day test period, sample selection and bootstrap limitations materially weaken inference. No repeated model tuning was performed after observing this result in the reported run; this is nevertheless exploratory and should not be reused as final confirmatory OOS.

By asset, extended-minus-baseline Brier is approximately BTC **+0.000215**, ETH **−0.000083**, SOL **−0.000810**, inconsistent across assets.

### Live book feasibility (NOT an experiment in recovery)
Binance USD-M orderbook REST snapshots at **2026-10-10 09:40 UTC**, limit=500 levels/side, showed:
- BTC: 7.20 / 7.02 bps bid/ask coverage: **10 bps depth CANNOT be measured from this truncated snapshot**.
- ETH: 20.82 / 20.53 bps coverage.
- SOL: 453.24 / 454.15 bps coverage.

Because each is only an isolated real-time observation, **no actual replenishment speed, time-to-recovery, or probability forecast has been measured**. REST captures alone lack all intervening change events; a sequence-aware collector is required.

### Existing VETO system — preservation
Repo `margaryanlabs/decision-command` (private). Inspected `services/veto_intelligence/README.md`, `docs/VETO_DECISION_NETWORK_V100.md`, `feature_store.py`, `orderbook_impact.py`, `quality_monitor.py`, `historical.py`, `research_experiment.py`. They already provide provider/feed-quality abstractions, static orderbook impact, non-leaky historical windows and offline research. E1 does not overwrite them. The connected GitHub code does **not** prove that chronological L2 ClickHouse history is available, licensed, reconstructable or correctly running in production.

The module here is intentionally standalone and never imported into `main.py`, admission, decision, bot or execution path.

### Replication / gates
Local invariant test command (repo root):

```sh
PYTHONPATH=services/veto_intelligence python -m unittest discover \
  -s services/veto_intelligence/tests -p test_research_e1_resilience.py -v
```

**Next real-data experiment (not completed):**
1. Inventory actual historic L2 in ClickHouse or acquire timestamped/sequence-complete archive, with data-rights validation.
2. Verify order-book reconstruction against replayed snapshots and exchange sequence/checksum rules; quarantine gaps.
3. Fix 5 and 10 bps bands and 1m/5m/15m adverse-event targets *before* inspecting held-out labels; log pre-registration, hypothesis ID and data hashes.
4. Compare (a) volatility-only, (b) volatility+depth+spread, (c) +OFI, and (d) +historic completed replenishment-times. Include strong gradient boosted or regularized nonlinear baseline and simpler nested alternatives. No information arriving after prediction cutoff may enter features.
5. Chronological train/validation/test with purging/embargo where labels overlap, nested tuning on training periods only, final untouched crisis and calm regimes, cross-venue and cross-asset replication.
6. Report Brier/logloss, calibration intercept/slope, reliability diagrams, precision-recall for rare shocks, block bootstrap uncertainty, multiple-test correction and explicit false alarms. Measure practical risk benefit separately, with fees/latency/impact.
7. **Reject** if uplift disappears with controls/lagging, is not stable on held-out regimes, or depends on incomplete L2. No production promotion without independent review and VETO's existing shadow/governance barriers.

### Literature and data cautions
- Meldrum & Sokolinskiy (2025), *The Relationship between Market Depth and Liquidity Fragility in the Treasury Market*, Federal Reserve FEDS 2025-014: https://www.federalreserve.gov/econres/feds/the-relationship-between-market-depth-and-liquidity-fragility-in-the-treasury-market.htm
- Dobrev, Liu, Kim & Rodriguez (2025), *Order Flow Imbalances and Amplification of Price Movements*, Federal Reserve FEDS Notes: https://www.federalreserve.gov/econres/notes/feds-notes/order-flow-imbalances-and-amplification-of-price-movements-evidence-from-u-s-treasury-markets-20251103.html
- Binance market-data archive: https://github.com/binance/binance-public-data (aggTrades/trades/klines not equal complete historical L2).
- Futures `bookDepth` archive sampling and definitions remain a risk, and inconsistencies have been reported (https://github.com/binance/binance-public-data/issues/437 and https://github.com/binance/binance-public-data/issues/431). Verify against independent trade/mark data; never assume `bookDepth` represents per-level order updates.

**Classification:** exploratory proxy effect; direct-L2 hypothesis unverified; mathematical definitions/implemented invariants only. No scientific discovery or trading advantage established.
