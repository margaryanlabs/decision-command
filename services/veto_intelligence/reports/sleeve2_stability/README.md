# Sleeve 2 · sizing lock and walk-forward attribution

**REJECT the experimental lock.** Keep the existing research replay as the default. The lock reduced turnover on the retrospective test but cost 2.233 percentage points of net return for maker and 0.436 points for taker. The original strategy still has no HELIX pass. All results carry `execution_authorized: false`.

[Protocol frozen before retrieval](../../SLEEVE2_PROTOCOL.md) · [Machine-readable results](results.json) · [Previous replay](../sleeve_parity/README.md)

## What changed between +10.897% and −5.133%?

The July–November 2026 maker simulation spans 3,671 hourly intervals. HELIX scores three 672-hour tests. Each uses 1,536 prior training hours with a one-hour embargo and two rows purged. The original nine-candidate search and selected indices were reproduced on the two previously studied datasets. There was no parameter search on either new window.

| July–November maker calculation | Net % | Change in percentage points |
|---|---:|---:|
| Fixed v2.2 over the full run | 10.897 | — |
| Same simulation restricted to the 2,016 test hours | 5.737 | −5.160 |
| HELIX choices on continuous portfolios | 0.244 | −5.493 |
| Same choices with a fresh portfolio for each test | −5.133 | −5.377 |

This ordered decomposition depends on the comparison path. The continuous series inherits positions, state and capital from before each test. Starting each fold in cash also resets ranking history, sizing, prior weights and drawdown state, and pays entry and terminal exit costs. The restart difference includes all of those effects.

**Control for both dates and restarts.** With identical test hours and cash starts, fixed DVOL 55 and deadband 0.030 returned +7.281% versus −5.133% for selected parameters in maker, a 12.415-point gap. In taker the corresponding returns were +5.653% and −2.694%. The direction reversed in January–May, when selection improved the cash-start result by 0.971 points in maker and 0.186 points in taker. Both 2026 windows were previously examined. These differences cannot establish a preferred setting on future data.

The largest gap occurred in the first test, from September 3 through September 30 UTC. The next two tests also favored the fixed maker settings.

| Test start UTC | Selected DVOL / deadband | Fixed from cash % | Selected from cash % |
|---|---:|---:|---:|
| 2026-09-03 | 50 / 0.045 | 11.269 | 0.006 |
| 2026-10-01 | 60 / 0.030 | −5.421 | −6.338 |
| 2026-10-29 | 50 / 0.030 | 1.942 | 1.280 |

The selected July–November maker result includes −4.510 points of price P&L, +0.600 of funding, −0.816 of fees and −0.408 of slippage. Components use each preceding fold's compounded capital as the weight. Charges are positive amounts in JSON. Even before deducting charges, the realized holdings path lost money. A change in rates could also change future sizing and vetoes.

## Prespecified comparison

The only candidate blocks additions, re-entry and reversals after a portfolio sizing veto until the next scheduled 48-hour review. Each proposed reduction passes through SENTINEL again and fills cannot increase absolute units. Missing evidence and hard stops still exit to cash. Each cost scenario starts with 100,000 USDT in an isolated embedded ClickHouse replay. Maker, taker and doubled taker respectively charge 2+1, 5+2 and 10+4 bp per side for perpetual fees plus slippage. Settlement payments accrue on carried units before the next-hour fill.

Both return and maximum drawdown are percentages. Turnover sums traded notional divided by equity before each fill. Additions count hours with at least one new, enlarged or reversed leg during the interval after a sizing veto, measured using actual simulated quantities. Baseline and candidate have separate paths and separately measured intervals.

| Start UTC | Costs | Base net | Lock net | Base DD | Lock DD | Base turnover | Lock turnover | Base additions | Lock additions |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2024-09 | maker | 16.513 | 14.280 | 7.197 | 7.197 | 31.401 | 26.312 | 8 | 0 |
| 2024-09 | taker | 15.693 | 15.258 | 7.047 | 7.047 | 31.394 | 25.980 | 13 | 0 |
| 2024-09 | double_taker | 13.210 | 13.258 | 7.128 | 7.128 | 31.406 | 25.995 | 13 | 0 |
| 2026-01 | maker | 12.763 | 9.568 | 5.168 | 5.069 | 72.982 | 39.763 | 266 | 0 |
| 2026-01 | taker | 12.263 | 5.571 | 6.564 | 5.851 | 74.826 | 41.812 | 279 | 0 |
| 2026-01 | double_taker | 3.806 | 6.205 | 8.891 | 5.296 | 72.711 | 39.592 | 255 | 0 |
| 2026-07 | maker | 10.897 | 3.634 | 8.026 | 8.350 | 104.454 | 49.668 | 371 | 0 |
| 2026-07 | taker | 2.698 | 3.808 | 9.412 | 6.409 | 105.656 | 45.480 | 393 | 0 |
| 2026-07 | double_taker | -1.484 | 1.053 | 9.405 | 9.680 | 101.906 | 48.875 | 357 | 0 |
| 2026-12-25 | maker | -1.582 | -1.444 | 1.582 | 1.444 | 2.807 | 1.640 | 7 | 0 |
| 2026-12-25 | taker | -1.693 | -1.509 | 1.693 | 1.509 | 2.808 | 1.640 | 7 | 0 |
| 2026-12-25 | double_taker | -1.887 | -1.623 | 1.887 | 1.623 | 2.809 | 1.641 | 7 | 0 |

In September–November 2024, the lock saved 16.20% of maker turnover and 17.25% of taker turnover. The strict maker drawdown comparison also failed by 0.000000234 percentage points, too small to be material. Both ordinary net-return checks failed independently. The doubled-cost check passed, as did the unit restriction. The 65 December closes span 64 return intervals. This short check cannot validate a 96-hour book. None of the three December scenarios was profitable.

## Evidence and limitations

- The stress window has 2,184 closed hours and 40 perpetuals. Its universe was selected later, so survivorship bias is possible. The 65-hour December check starts on December 25, 2026 after the reference cutoff and ends December 27 at 16:00 UTC. Both start with 176 hours of warm-up. December excludes the inactive TON contract. Results use the archive availability assumption of close plus 60 seconds. Original receipt times, historical kill-switch events and actual fills are unknown.
- **Source discrepancy discovered during ingestion.** At 20:00 UTC on October 28, 2024 the monthly archive had zero volume for all 40 perpetuals. For that hour and the next, the REST hourly inputs also disagreed with the archive. All 94,320 other perpetual close and quote-volume pairs, including warm-up, matched. The two-hour reconciliation was chosen before scoring this window. Both variants use the same observations.
- For those 80 bars the loader verifies Binance daily trade and aggregate-trade ZIP checksums, reconciles individual prices and quantities within aggregate groups, checks consecutive aggregate IDs and requires prints in every minute. It uses the final individual price and summed quote quantity for each UTC hour. Some individual IDs skip numbers. Matching group quantities are required even across such skips. In ADA one group straddles the end of the second hour. Individual trade times prevent the following hour's volume from leaking into the calculation. Both archives originate at the same venue. No substitute asset or synthetic volume was used. Funding times and rates were also checked against monthly payment files.
- The two earlier 2026 datasets must match their published fingerprints. Their original coverage limitations remain, including the missing DVOL hour in November. The lock is opt-in only in the offline simulator. It is absent from the API. The reserved 2027 forward period has not been observed and requires actual receipts.

## Reproduction

Use Python 3.12 and the dependencies in [SLEEVE_REPLAY.md](../../SLEEVE_REPLAY.md). Run in the service directory. Use a new cache outside Git or reuse the previous period subdirectories. The download uses public Binance and Deribit endpoints. All subsequent calculation is offline. Missing or conflicting required evidence stops the audit.

```sh
export DATA_LICENSE_MODE=INTERNAL PYTHONHASHSEED=0 OPENBLAS_NUM_THREADS=1
cache=$(mktemp -d)
python verify_sleeve2_stability.py --cache "$cache" --download > "$cache/first.json"
python verify_sleeve2_stability.py --cache "$cache" > "$cache/replay.json"
cmp "$cache/first.json" "$cache/replay.json"
```

The report records all four sealed dataset digests. The original source archives and working caches stay outside the repository. Compare the digests before interpreting later replays because providers can revise history.
