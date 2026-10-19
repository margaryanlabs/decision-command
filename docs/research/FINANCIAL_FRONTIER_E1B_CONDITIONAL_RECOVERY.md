# Financial Frontier — E1B: Conditional Liquidity Recovery / Competing-Risks Protocol
**2026-10-10 · Research-only · PROPOSED · Independent L2 empirical test NOT RUN**

## Scientific novelty check (important correction)
Order-book *resiliency itself* is established in financial microstructure. E.g.:
- *Resiliency of the limit order book* (Journal of Economic Dynamics and Control, 2015): depth and spread recovery following liquidity shocks; evidence that recovery away from best levels can be slower. https://www.sciencedirect.com/science/article/pii/S0165188915001797
- *Liquidity Recovery Dynamics Following Volatility Shocks: Evidence from an Emerging Equity Market*, Int. J. Financial Studies 14(5):111 (2026), DOI https://doi.org/10.3390/ijfs14050111.
- Bybit official data contracts (not an archive): https://bybit-exchange.github.io/docs/v5/websocket/public/orderbook

Therefore simply publishing **depth recovery time** cannot qualify as a new market law. Potential novelty (requiring literature review and experiments): *conditional incremental predictability of adverse liquidity outcomes from completed recovery histories in different market states, robust to volatility, instantaneous depth, order-flow, trade clustering, venue-specific mechanics, and cross-venue dislocations*. This is a proposal, not a novelty finding.

## Pre-registered research question
When the current level of bid/ask depth and historical volatility are controlled for, do **past completed recovery episodes** provide incremental, independently reproducible information about the probability and severity of a new market stress episode? Does the signal persist after separating true replenishment from repricing/migration of quotes?

## Observation model
For venue `v`, instrument `i`, side `s`, prediction time `t`:
- `D[v,i,s,t; epsilon]` is notional available within a fixed price band around contemporaneous midprice. The band must be fully covered by a sequence-reconstructed L2 book; if truncated, feature is unavailable.
- `N[v,i,s,t; delta, Q]`: state-verified displayed depth at a **fixed absolute tick-price grid** anchored at event start. Repricing effects are reported separately from depth appearance/disappearance.
- An event occurs when depth is depleted relative to a baseline computed strictly from observations earlier than event start. A recovery event is defined by crossing a pre-registered fraction of *that frozen baseline*.
- `T_R`: recovery time; `T_J`: first adverse midprice move exceeding volatility-scaled threshold. Both are right-censored if not observed in an uninterrupted window. For a shock whose state crosses into price jump before recovery, treat it as a **competing risk**, not a successful recovery.
- `Z_t` includes previous completed recovery-time quantiles, time-since-last-depletion, event frequency, censor share, depth asymmetry, spread, flow impulse and cross-venue synchrony. All fields must have observation and **availability** timestamps, so `Z_t` excludes post-cutoff data.

## Model family / falsifiable incremental test
Aalen–Johansen cumulative incidences or cause-specific Cox / discrete-time competing hazards with transparent regularization will be considered; do **not** claim independent censoring without diagnostics.

```math
lambda_k(u | Z_t, X_t)
  = lambda_{0k}(u) exp(beta_k^T X_t + gamma_k^T Z_t),  k in {recovery, adverse_jump}
```

`X_t` comprises baseline volatility, price displacement, instantaneous L2 depth + imbalance, spread, trade and funding context, market-hours/event/time fixed effects and *data completeness / venue quality*. An alternative regularized discrete-time logistic hazard avoids proportional-hazards assumptions if diagnostics reject them.

Null hypothesis: `gamma_jump = 0` and no OOS improvement in proper scoring rules vs `X_t` alone. Compare additional standalone predictive information conditional on `X_t`, rather than confounding simple liquidity-shock clustering with market instability.

Confirmatory target: survival-aware integrated Brier score and/or competing-risk logscore, calibration/coverage and lead-time false alarm rates **at fixed, pre-specified horizons** (1m/5m/15m). Report confidence intervals with block/bootstrap clustered by calendar time and venue; use an untouched test set after model selection. Never select horizons or features on confirmatory OOS.

## Model baselines
1. Constant event hazard + time-of-day.
2. History of returns and realized variance; volume and spread.
3. Current instantaneous depth, imbalance, OFI and shock indicators (fair strong baseline).
4. Strong regularized nonlinear/tabular baseline (if data volume permits).
5. Challenge #4 with *historical, completed replenishment/survival information only*.

## Falsifiers / negative controls
- `gamma_jump` insignificant or incremental proper-score improvement ≤0 on held-out venues/dates.
- Benefit vanishes after conditioning on volatility clustering, instantaneous spread/depth and flow.
- Effect disappears with fixed absolute-price bins or disappears when quote migration and live cancellations are separated.
- Out-of-order timestamps, gaps or venue clock drift drive the result.
- Label permutation **within regimes/calendar hour** yields similarly large purported uplift.
- Lag-shift sanity: improvements arise only if feature windows overlap future label observations.
- Unchanged results when feature historical episodes are shuffled within matched volatility/volume strata.
- Result cannot reproduce on ETH/SOL after BTC design/selection is frozen.
- Economic risk-avoidance benefit fails when alert latency, spread/slippage/fee, false positives and event opportunity costs are included.

## Data rights / obtainable evidence
- VETO's implemented Bybit collectors are **not** proof that continuous historic L2 data exists or has correct sequence in persisted ClickHouse.
- Official Bybit WebSocket publishes snapshot/delta streams with restart semantics, update ID and cross sequence. Continuous event reconstruction must start from a valid snapshot. Missing update sequence requires resync and invalidates the missing interval.
- Third-party candidate historical provider publishes normalized hourly Parquet/Zstd with snapshot/update event types and update IDs; **requires access, licensing/rights verification and actual file download before any scientific result**: https://www.cryptohftdata.com/datasets/bybit-orderbook-data .
- Public Bybit trades and Binance OHLCV/taker volumes are not substitutes for L2. The E1a proxy result remains exploratory with confidence interval crossing zero.
- Reproducibility artifact must include provider, first/last event timestamps, read rights, schema/hash, gap counts, book coverage, exact filtering and market halt days.

## VETO integration gate
No new capital permission, trade bot feature, confidence or market probability may depend on these proposed features until:
(i) sequence-complete independent L2 sample,
(ii) preregistered held-out improvement,
(iii) independent replication,
(iv) calibration and stress/drift controls,
(v) explicit risk authority approval.
A standalone research module can evolve without importing into worker runtime.

**Status: SPECIFICATION / HYPOTHESIS ONLY. No empirical E1B test or new discovery claimed.**
