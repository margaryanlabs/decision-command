# HELIX · Fixed v2.2 versus plateau selection

**STATIC_PREFERRED for D02B. Scientific Challenger REJECT.** The train-only selector made zero switches at 14 decision points. No train surface met the preregistered 90% connected multi-axis plateau rule. The improvement test was never reached on these market panels. These observations establish no adaptive advantage. No execution is authorized.

[Protocol frozen before the new run](../../HELIX_PLATEAU_PROTOCOL.md) · [Results and training surfaces](results.json) · [Previous attribution](../sleeve2_stability/README.md)

## Like-for-like net returns

The first four rows compare three complete 672-hour test folds with identical timestamps, cash starts and exit rules. The last two rows add a single 167-hour test to cover the end of November 2024. The last two rows include the preceding 2,016 hours. They are not independent observations.

| First test and final mark UTC | Hours | Costs | Fixed v2.2 | Plateau + hysteresis | Difference pp | Max DD both |
|---|---:|---|---:|---:|---:|---:|
| 2026-09-03 00 to 2026-11-26 00 | 2,016 | Maker | +7.281% | +7.281% | 0.000 | 8.175% |
| 2026-09-03 00 to 2026-11-26 00 | 2,016 | Taker | +5.653% | +5.653% | 0.000 | 9.631% |
| 2024-09-01 00 to 2024-11-24 00 | 2,016 | Maker | +9.869% | +9.869% | 0.000 | 7.722% |
| 2024-09-01 00 to 2024-11-24 00 | 2,016 | Taker | +8.933% | +8.933% | 0.000 | 8.120% |
| 2024-09-01 00 to 2024-11-30 23 | 2,183 | Maker | +12.605% | +12.605% | 0.000 | 7.722% |
| 2024-09-01 00 to 2024-11-30 23 | 2,183 | Taker | +11.485% | +11.485% | 0.000 | 8.120% |

The July–November 2026 panel includes the preceding training history. Only its original 2,016 held-out hours are scored. Each fixed fold matches the prior report exactly. The old training winner approach returned −5.133% maker and −2.694% taker on that clock. The new results reflect retaining the initial candidate throughout. The evidence does not establish that switching improves returns.

The separate September–November 2024 panel was already examined in PR 1086. Its time range is disjoint from 2026. Earlier June–August observations provide 176 warm-up and 1,536 training hours before September 1. The original scored fingerprint and all overlapping warm-up rows must match. The trade reconciliation for October 28 is unchanged. The two methods returned +2.490% maker and +2.342% taker in the short final test alone. Resets at fold boundaries explain why the full 2024 compounded result differs from the uninterrupted PR 1086 simulation.

## Diagnostics and scope

| Complete folds | Costs | PSR | DSR | PBO | Challenger |
|---|---|---:|---:|---:|---|
| 2026 | Maker | 0.755 | 0.480 | 0.750 | REJECT |
| 2026 | Taker | 0.605 | 0.357 | 1.000 | REJECT |
| 2024 | Maker | 0.916 | 0.858 | 1.000 | REJECT |
| 2024 | Taker | 0.895 | 0.831 | 1.000 | REJECT |

PSR, DSR and PBO use the existing continuous return panel for the three complete folds. The decision table uses independent simulations from cash for each test. The partial fold never enters CSCV. All four diagnostics flag high PBO, low DSR and no retrospective plateau. No adaptive candidate passed validation. Simulated controls exercise centroid selection, a positive significant switch, an insignificant gain, no plateau, in-plateau retention and stability under changes to future labels.

The comparator and initial candidate both use DVOL 55, deadband 0.030, gate off and the regular SENTINEL policy. Every fold starts at 100,000 USDT. Maker costs are 2 bp fee plus 1 bp slippage per side. Taker costs are 5 bp plus 2 bp. The replay debits actual settlement funding on held units, uses a next-hour close proxy and pays exit costs. Archive availability assumes a 60-second delay. The original November 2026 DVOL gap remains in the source. The universes, prior exposure to both periods, unknown true delivery timestamps and modeled fills limit inference. A fresh forward trial would require actual receipts. The macro adapters supply separate ATLAS context and did not enter these simulations.

## Reproduction

Run from the service directory with the Python 3.12 environment in [SLEEVE_REPLAY.md](../../SLEEVE_REPLAY.md). No private D06 package or macro credentials are needed. Download public archives into a separate cache or reuse the existing period folders. Every run reads the sealed panels back through the shared ClickHouse implementation in a disposable embedded instance.

```sh
export DATA_LICENSE_MODE=INTERNAL PYTHONHASHSEED=0 OPENBLAS_NUM_THREADS=1
cache=$(mktemp -d)
python verify_helix_plateau.py --cache "$cache" --download > "$cache/first.json"
python verify_helix_plateau.py --cache "$cache" > "$cache/second.json"
cmp "$cache/first.json" "$cache/second.json"
cmp reports/helix_plateau/results.json "$cache/second.json"
```

The cache uses `2026-07`, `2024-09` and `2024-training`. Provider revisions can change the inputs. Never treat changed fingerprints as a replication.
