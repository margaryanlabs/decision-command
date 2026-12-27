# Portfolio replay · Quant Core V3

[Parity and attribution](reports/sleeve_parity/README.md) · [Quant v3 service](QUANT_V3.md) · [ClickHouse DDL](clickhouse/quant_sleeve_hours.sql)

This is a research path. The result always carries `execution_authorized: false`. It cannot issue orders or approve live risk. The paper account starts with 100,000 USDT per independent sleeve and scenario. There is no combined portfolio allocator here.

## Reproduce the audit

From this service directory in a Python 3.12 virtual environment, install the optional embedded database only on the audit machine. Keep the two source caches separate. The following command uses public, read-only market endpoints and a disposable ClickHouse database per window.

```sh
python -m pip install -e '.[quant-api,test,research]' chdb==4.6.0
export DATA_LICENSE_MODE=INTERNAL PYTHONHASHSEED=0 OPENBLAS_NUM_THREADS=1
work=$(mktemp -d)
for period in 2026-01 2026-07; do
  python verify_sleeves.py --period "$period" --cache "$work/$period" \
    --download --audit "$work/traces" > "$work/$period.json" || exit 1
done
```

Add `--reference /path/to/unpacked/D06` to the Python command for the pinned comparison. The two original engine modules belong in that local directory. [reference.py](veto_intelligence/quant_v3/sleeves/reference.py) lists both filenames and the required digests. Only these verified sources are loaded in the optional CLI comparison. Without them there is no parity claim. Omit `--download` for subsequent offline runs. The cache, reference package and hourly traces stay outside Git. Check the dataset fingerprints in the two published JSON files before comparing numbers. Exchange archives can be revised.

The explicit `--configured-db` option writes the panel into the existing internal ClickHouse database using the Quant v3 connection settings. Apply the supplemental DDL in that database first. The embedded default executes the same insert and select SQL through chDB. This verifies the schema and queries independently of a hosted server.

## Time and identity

The portfolio uses hourly UTC observations across multiple markets. Archived inputs come from [Binance public data](https://data.binance.vision/), Binance USD-M funding history including actual settlement marks, and [Deribit DVOL](https://www.deribit.com/api/v2/public/get_volatility_index_data). Binance spot microseconds are normalized to milliseconds. Spot, perpetual and DVOL intervals use their exclusive end. PEPE and SHIB use their Binance 1000-unit perpetual identifiers for both prices and settlements. The pinned universes and funding schedules cover these audit windows. Validate contract changes before extending them.

- `ARCHIVE_MODEL` estimates availability at hour end plus 60 seconds, including any funding message received in that interval under the model. An entry decided then can first fill at the following hour's close proxy, after charging that hour's funding to previously held units. Fill quantities use the earlier decision equity. The original network arrival times were unavailable. This is a causal historical simulation on a reconstructed panel. It cannot certify actual historical publication latency or exclude vendor revisions.
- `RECEIPT` requires a trusted producer to supply completed Hour snapshots with the latest component receipt as availability. The service verifies all perpetual closes against the same normalized journal as ATLAS and ChartOverlayPacket, choosing only versions received by each historical decision. A late correction cannot replace an earlier value. A missing or conflicting close fails closed. The basic recorder alone lacks spot, quote volume, settlement marks and DVOL. Those inputs have to be provided by the producer. Neither indicative funding nor synthetic DVOL is accepted as a replacement for missing evidence.
- Both use the existing History connection with a separate content-addressed table for synchronized multi-asset data. Archive estimates cannot become live observations. Each dataset is sealed and must be entirely available by the run cutoff. The decision algorithm uses trailing windows only. Missing intervals, missing expected payments, off-schedule payments, mixed universes, wrong clock modes and hash mismatches fail closed. Missing DVOL suppresses S2. The two studies use 176 warm-up hours followed by hourly closes from 00:00 on the first day through 23:00 on the last day, inclusive.

## Replay contract

Use `await replay_sleeves(store, dataset, as_of_ms, switches=state, mode=mode, validate=True)` for the offline study. `append_panel` returns the dataset digest. The internal authenticated `GET /v3/replay/sleeves/{dataset}?as_of_ms=...&mode=RECEIPT` returns the six fixed scenarios from ClickHouse without a parameter search, downloads or reference execution. The host supplies `app.state.sleeve_replay_switches` as a trusted KillSwitchState. Missing risk state or incomplete history returns 503. The client cannot supply a trusted switch or permission. Access requires INTERNAL mode and the original service bearer token.

The response contains schema `veto.sleeves.replay.v1`, dataset ID, clock mode, warm-up length, coverage, unavailable DVOL timestamps and each run's costs, returns, drawdown, funding, veto reasons and trade count. `--audit` saves one JSON line per decision, including the raw proposal, accepted target, terminal exit and reduction marker. All amounts are in USDT and rates are fractional unless labeled bps or pct.

## Implementation choices

- **PM_LONG_ONLY** uses the fixed EXP-9 top-six basket BTC, ETH, SOL, BNB, XRP and DOGE. One leg is long spot and one is short the corresponding perpetual. The D23 runner uses a 35% capital cap, 1.08 capital per leg, 2% of trailing 24h mean hourly quote volume, a 50,000 minimum volume and 5% capital deadband. Entry requires at least 1.2 bp of rolling 8h-equivalent funding and basis of at least −5 bp. Exit after 240 hours at or below −0.2 bp, emergency at −2 bp or a −3% cumulative basis move, then 24h cooldown. A 1.5% delta mismatch triggers a paid resize. The drawdown halt is 5%. No reverse leg or yield on unused cash.
- **D02B_ENSEMBLE_50_50** retains the 48h and 96h rebalance clocks, 48h and 168h log reversals, 168h annualized RMS log volatility, funding coefficients 80 and 150, six positions per side with rank-12 retention, and the 0.030 deadband. D06's offline funding feature includes both endpoints from t−72 to t. DVOL targets 55 with 0.45–1.35 scaling of the second book. Optional RV_Q75 halves exposure above the expanding 75th percentile of past median RV values after 30 prior 48h observations. The current observation is inserted only after evaluation. The drawdown halt is 15%.
- **SENTINEL** checks the final post-deadband proposal against independently computed portfolio limits and the hierarchical switches. The CLI uses an explicit replay-only state with no historical switch incidents assumed. A missing state cannot open risk. S2 limits include 12% per name, 5% absolute net, the DVOL gross ceiling and 2% of actual hourly quote volume. A rejected target is discarded. On sizing-only vetoes a separate basket can trim existing positions, with no additions or reversals, subject to a second independent review. Otherwise the simulator exits to cash. Full-exit sensitivity results are retained. Live permissions, exchange reconciliation and protective orders are outside this research path.
- **Costs** are modeled per traded notional on each leg. Maker uses 2 bp perpetual, 5 bp spot and 1 bp slippage per side. Taker uses 5 bp perpetual, 10 bp spot and 2 bp slippage. Carry also charges 2.5 bp times the square root of participation on the larger leg, capped at 100% participation in the impact function. These are scenario inputs. There is no historical fee-tier proof, order-book queue, guaranteed maker fill, liquidation engine or borrowing model. A paid terminal exit is predeclared.
- **HELIX** evaluates nine candidates per study, with the last axis varying fastest. Carry varies entry bp and minimum hold. D02B varies DVOL target and deadband. The conservative DSR input counts all nine as independent trials and the report flags rank deficiencies. The diagnostic OOS curve switches between continuously simulated candidates. The supplemental flat-start test restarts each fold in cash and charges entry and exit. Both use the same training choices. There is no tuning on the OOS surface. The research windows were already known and the risk policy was investigated on them.
