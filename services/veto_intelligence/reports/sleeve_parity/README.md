# D06 v2.2 and Quant Core V3 · parity audit

**Research only. No HELIX PASS.** Across 12 runs there were 43,764 hourly decisions. For the 43,760 comparisons with complete inputs, the independent proposal port produced the same weights as the pinned D06 engines to an absolute tolerance of 1e-9, given the same features, prior reference weights and equity. These are repeated observations across cost and gate settings. Economic parity failed. After independent risk review and portfolio evolution, the accepted targets differed on 29,142 of those comparisons.

[January–May JSON](2026-01.json) · [July–November JSON](2026-07.json) · [Replay instructions](../../SLEEVE_REPLAY.md)

## End-to-end results

Each period starts from 100,000 USDT in cash. All figures below are percentages except decisions, trades and counts. S2+ enables RV_Q75. D06 runs the original engine on the same reconstructed inputs. V3 includes one-hour execution delay, explicit units, fees, slippage, realized funding, risk decisions and liquidation of remaining positions at the end of the window. Δ is V3 minus D06 in percentage points. The last column counts divergent accepted targets out of comparable decisions.

| 2026 UTC | Sleeve | Cost | D06 net | V3 net | Δ pp | V3 max DD | Target differences |
|---|---|---|---:|---:|---:|---:|---:|
| Jan–May | S1 | maker | 0.001 | -0.007 | -0.008 | 0.037 | 0 / 3,623 |
| Jan–May | S1 | taker | -0.051 | -0.062 | -0.011 | 0.066 | 0 / 3,623 |
| Jan–May | S2 | maker | 20.384 | 12.763 | -7.621 | 5.168 | 3,618 / 3,623 |
| Jan–May | S2 | taker | 17.853 | 12.263 | -5.590 | 6.564 | 3,618 / 3,623 |
| Jan–May | S2+ | maker | 22.080 | 12.771 | -9.308 | 5.248 | 3,618 / 3,623 |
| Jan–May | S2+ | taker | 20.157 | 16.230 | -3.927 | 4.406 | 3,618 / 3,623 |
| Jul–Nov | S1 | maker | 0.496 | 0.438 | -0.058 | 0.064 | 1 / 3,671 |
| Jul–Nov | S1 | taker | 0.470 | 0.359 | -0.111 | 0.064 | 1 / 3,671 |
| Jul–Nov | S2 | maker | 14.088 | 10.897 | -3.192 | 8.026 | 3,667 / 3,670 |
| Jul–Nov | S2 | taker | 11.089 | 2.698 | -8.391 | 9.412 | 3,667 / 3,670 |
| Jul–Nov | S2+ | maker | 6.603 | 8.181 | 1.578 | 4.705 | 3,667 / 3,670 |
| Jul–Nov | S2+ | taker | 4.521 | -2.246 | -6.767 | 8.912 | 3,667 / 3,670 |

## HELIX and independent review

The 3 × 3 grids use three 672-hour test folds, 1,536 training hours per fold, one hour of embargo and six CSCV blocks. Two training rows are purged per fold. PSR, DSR, PBO and the Challenger refer to the selected continuous return panel. The separate flat-start return compounds the three test simulations with full entry and exit costs. It demonstrates the effect of having to establish the selected book. A veto rejects the original target. The cuts column counts separately checked, reduction-only alternatives. Full exit shows the adverse sensitivity of fully exiting after every veto for S2.

| Period | Sleeve | Cost | PSR | DSR | PBO | Challenger | Flat-start OOS % | Vetoes | Cuts | Full exit % |
|---|---|---|---:|---:|---:|---|---:|---:|---:|---:|
| Jan–May | S1 | maker | — | — | — | UNAVAILABLE | — | 0 | 0 | — |
| Jan–May | S1 | taker | — | — | — | UNAVAILABLE | — | 0 | 0 | — |
| Jan–May | S2 | maker | 0.833 | 0.736 | 0.750 | REJECT | 3.546 | 1396 | 1396 | -9.793 |
| Jan–May | S2 | taker | 0.453 | 0.296 | 0.600 | REJECT | 1.219 | 1280 | 1279 | -11.075 |
| Jan–May | S2+ | maker | 0.492 | 0.371 | 0.650 | REJECT | 2.874 | 1350 | 1350 | -9.859 |
| Jan–May | S2+ | taker | 0.782 | 0.570 | 0.300 | REVISE | -1.779 | 1309 | 1309 | -10.560 |
| Jul–Nov | S1 | maker | 0.887 | 0.804 | 0.650 | REJECT | -0.037 | 0 | 0 | — |
| Jul–Nov | S1 | taker | 0.876 | 0.282 | 0.100 | REVISE | -0.101 | 0 | 0 | — |
| Jul–Nov | S2 | maker | 0.528 | 0.251 | 0.750 | REJECT | -5.133 | 1930 | 1930 | -15.156 |
| Jul–Nov | S2 | taker | 0.405 | 0.192 | 1.000 | REJECT | -2.694 | 1765 | 1765 | -15.112 |
| Jul–Nov | S2+ | maker | 0.726 | 0.552 | 0.900 | REJECT | 1.312 | 1475 | 1453 | -15.156 |
| Jul–Nov | S2+ | taker | 0.533 | 0.257 | 0.300 | REVISE | 0.130 | 1611 | 1587 | -15.112 |

## Attribution in USDT

Positive funding is a receipt. Fees and slippage are positive charges. Slippage includes the carry impact model. Each run reconciles ending equity to beginning equity plus price P&L and funding less fees and slippage. Leg adjustments include fractional resizes.

| Period | Sleeve | Cost | Price P&L | Funding | Fees | Slippage | Ending equity | Leg adjustments |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Jan–May | S1 | maker | 21.60 | 21.84 | 38.55 | 11.46 | 99,993.44 | 50 |
| Jan–May | S1 | taker | 21.60 | 21.84 | 82.61 | 22.48 | 99,938.35 | 50 |
| Jan–May | S2 | maker | 12,494.43 | 2,694.12 | 1,616.83 | 808.41 | 112,763.31 | 24,923 |
| Jan–May | S2 | taker | 15,318.60 | 2,780.84 | 4,168.90 | 1,667.56 | 112,262.97 | 23,865 |
| Jan–May | S2+ | maker | 12,441.22 | 2,605.44 | 1,516.80 | 758.40 | 112,771.47 | 23,416 |
| Jan–May | S2+ | taker | 19,111.03 | 2,618.45 | 3,928.52 | 1,571.41 | 116,229.55 | 22,804 |
| Jul–Nov | S1 | maker | -0.70 | 510.85 | 55.32 | 16.61 | 100,438.22 | 324 |
| Jul–Nov | S1 | taker | -0.74 | 510.63 | 118.53 | 32.42 | 100,358.93 | 324 |
| Jul–Nov | S2 | maker | 13,011.84 | 1,181.95 | 2,197.99 | 1,099.00 | 110,896.81 | 35,493 |
| Jul–Nov | S2 | taker | 9,010.10 | 1,155.94 | 5,334.13 | 2,133.65 | 102,698.26 | 33,580 |
| Jul–Nov | S2+ | maker | 9,594.08 | 916.17 | 1,552.94 | 776.47 | 108,180.85 | 27,497 |
| Jul–Nov | S2+ | taker | 2,225.30 | 849.57 | 3,800.46 | 1,520.18 | 97,754.23 | 28,856 |

## What the comparison establishes

- The **shared-input parity** check runs the original D06 engines on identical feature snapshots and compares the candidate before independent portfolio review. It checks decision logic and state transitions under common inputs. It does not independently certify feature generation, original cache integrity or exchange fills.
- **Portfolio paths** diverge after the first risk intervention. The comparison includes terminal closeout and later hours carrying different positions. A differing target can persist for many hours. A discrepancy count is not a count of distinct code defects. D06 S1 compounds its returned net step series because its internal equity update precedes cost deduction. D06 S2 uses its internal equity path.
- **The two risk policies are materially different.** On January–May S2 maker, selling the entire book after a veto produced −9.79%. The reduction-only alternative produced +12.76%. The latter was introduced after observing churn in the former. Both are exploratory. Neither period is an untouched holdout. Order of maker and taker results can reverse because fee-dependent equity changes subsequent limits and trades.
- **Sparse carry evidence** prevents a complete Sharpe grid in January–May. Some candidate columns had zero variance. Individual defined scores and missing cells remain in the JSON. There is no aggregate PSR/DSR/PBO or validated plateau for that pair of scenarios. July–November carry has a six-cell plateau, with a negative flat-start OOS return for both fee assumptions. S2 has no qualifying plateau in either window.
- **Historical coverage** consists of 3,624 and 3,672 hourly closes plus 176 warm-up hours each. The first window covers 40 perpetuals. TONUSDT switched to settlement on June 23 at 09:00 UTC and its subsequent zero-volume bars are excluded. The second window covers 39. The Deribit interval ending November 20 at 21:00 UTC lacks both DVOL closes. V3 records UNAVAILABLE on each of the four affected S2 scenarios. D06 uses its own fallback in its return series. The missing hour is excluded from raw parity, with no interpolation in V3.
- **Historical EXP-4 is a different benchmark.** Its reported five-month returns of +8.46% maker and +5.64% taker do not reproduce here. The original full prehistory, fitted state and research panel were unavailable. The new panels use independently retrieved data and a fresh start. The D06 column is a fresh run of the pinned reference source, not a restatement of those numbers.
- Historical arrival times, historical kill-switch incidents, queue position and partial fills were unavailable. These tests use modeled timing and execution. They establish no live edge or permission to trade. Every report, including the sensitivity and reference sections, has `execution_authorized: false`.
