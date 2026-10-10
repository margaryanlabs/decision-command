# VETO × MARGARYAN LABS — FINANCIAL FRONTIER
## Public Research Note · Project Zero / P04
**Publication date:** October 10, 2026  
**Evidence:** EXPLORATORY · NOT INDEPENDENTLY REPLICATED  
**Trading authority:** NONE · **VETO production admission:** BLOCKED

### Research question
Does aggregate aggressive taker-buy flow improve the probability estimate of a large next-15-minute price movement compared with a simple volatility baseline?

This is the **E1a proxy**, **not** the E1 hypothesis about recovery times of full historical level-2 order-book depth. Full historical, sequence-complete L2 was not obtained for this pilot.

### Market sample and design
- Venue/data type: Binance USD-M futures; 15-minute closed OHLCV bars with aggregate taker-buy volume.
- Instruments: BTCUSDT, ETHUSDT, SOLUSDT.
- Original read-only retrieval: 1,000 contiguous bars per instrument; first open 2026-09-29 23:30 UTC; last close 2026-10-10 09:30 UTC.
- Features: 32-bar trailing RMS log-return, current absolute return relative to RMS, and aggregate signed/absolute taker imbalance.
- Label: whether next-bar absolute log-return exceeds 1.5 × current trailing RMS.
- Model: fixed logistic baseline versus a logistic model with taker imbalance; all feature scaling trained only on the training segment.
- Per instrument: 579 chronological training observations, 193 unused buffer, a one-bar purge and 193 test observations.
- Confidence intervals: descriptive 95% circular 8-bar block-bootstrap intervals on the paired Brier-loss difference; 250 draws. These are **not multiple-test-adjusted confirmatory intervals**.
- A lower Brier score is better. Delta = extended Brier minus baseline Brier.

### Observed results (rounded, from exploratory in-session computation)

| Asset | Positive test events | Baseline Brier | Extended Brier | Delta | Descriptive 95% bootstrap interval |
|---|---:|---:|---:|---:|---|
| BTCUSDT | 24 / 193 | 0.105863 | 0.108156 | **+0.002294** | [−0.000397, +0.005735] |
| ETHUSDT | 24 / 193 | 0.108675 | 0.107540 | **−0.001135** | [−0.003534, +0.000668] |
| SOLUSDT | 20 / 193 | 0.092744 | 0.092561 | **−0.000184** | [−0.001120, +0.000756] |

All intervals include zero. BTC worsened relative to its baseline; ETH and SOL had small inconclusive nominal improvements. **No defensible incremental predictive advantage** was established.

### Other Project Zero evidence
An earlier pooled three-asset exploratory E1a pilot used 870 test observations and reported baseline Brier 0.107451, extended 0.107225, delta −0.000226 with descriptive interval [−0.001254, +0.000973]. That interval also included zero. The earlier pilot and P04 cover overlapping dates and do **not** represent independent replication.

For E1 direct L2 hypothesis, a descriptive depth-resilience implementation and synthetic tests exist in the research code, but a licensed and sequence-complete historical L2 archive, independently validated outcomes and a confirmatory test remain unavailable.

### Provenance and limits
The numbers above came from a read-only Binance connector and separately executed in-session exploratory calculations. **The exact source CSV bytes and data SHA256 for this P04 run were not archived in this public publication.** This note is therefore a methodological transparency record, not a fully reproducible independent proof. The Project Zero source includes a subsequent explicit-fetch, source-receipt and offline-mission workflow for *future* properly archived runs.

The observation windows are short, and BTC/ETH/SOL share the same exchange and risk factors; multiple assets do not imply independent evidence. The reported uncertainties are descriptive; no correction for research selection, multiple-hypothesis testing or unseen external regimes has been demonstrated.

### Status of the autonomous lab
As of publication: code for bounded offline research missions, local experiment registry, qualitative red-team checks, bibliographic metadata discovery and an opt-in paid scientific discussion panel has been drafted. This is **not** a continuously operating 24/7 scientific institution, and no confirmed scientific discoveries have been produced.

### Forward scientific gates
1. Independently validate historical market data provenance and usage rights.
2. Reconstruct full historical order books from complete, sequence-verified L2 event streams.
3. Freeze novel hypotheses and statistical criteria before opening untouched holdout labels.
4. Replicate across venues, dates, regimes, assets and independently written implementations.
5. Reject weak or unstable hypotheses; production use requires a completely separate VETO shadow/governance review.

This publication is educational research commentary, **not investment advice, a trading signal, a trading-performance claim or a prediction that any user can earn money**.
