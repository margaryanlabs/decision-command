# VETO Quant v3 · internal integration contract

This opt-in ASGI application runs independently of the ingestion worker. It makes no database writes, has no exchange account keys and submits no orders. Keep the internal token on the server. Before exposing anything to a browser, use the existing application gateway for session, owner, resource and data rights, body limits, rate limits and caching. Market permissions require separate verification for each venue. Never embed this token in Vite or in AI Studio.

## Run from services/veto_intelligence

```sh
python -m pip install -e '.[quant-api,test,research]'
export VETO_QUANT_INTERNAL_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
export DATA_LICENSE_MODE=OFF
python -m uvicorn veto_intelligence.quant_v3.api:app --host 127.0.0.1 --port 8013
```

Send `Authorization: Bearer <server token>` and JSON. Missing or invalid credentials return 403. Invalid evidence or insufficient samples return 422. Successful responses have `schema="veto.quant.v3"`, `execution_authorized=false`, `environment` and `data`. POST requests are always SIMULATION. Live GET snapshots are OBSERVATION. The history route returns REPLAY. A LIVE channel indicates freshness at the specified clock. It does not certify a real account, a complete market feed or permission to trade.

Generate the request schemas offline with `python -c 'import json; from veto_intelligence.quant_v3.api import app; print(json.dumps(app.openapi(), indent=2))'`. The executable examples in `tests/test_quant_v3_*.py` also exercise the transport.

## Market data

- `GET /v3/markets/BTC` polls the fixed public URLs for one base asset. Requires INTERNAL. No retry through another venue. Inspect `data.provider_errors` and `data.markets[].channels[kind].status` independently. Deribit is limited to inverse BTC and ETH. Hourly candle requests exclude the open interval at request start. Binance uses the latest observed settlement spacing, which may change. Hyperliquid metadata without source timestamps remains DELAYED.
- `POST /v3/atlas` projects a server journal at a specified cutoff. Example with missing data is `{"assets":["BTC","ETH"],"as_of_ms":1728000000000,"events":[]}`. Event fields are venue, asset, kind, source_id, event_ms, received_ms and values. Use UTC Unix milliseconds. For candles event_ms is the exclusive interval end, also for REST backfills. Match the snapshot and candle timeframe. Legacy /v3/atlas input defaults to 1h. Do not substitute bar close for actual receipt. The exact numeric keys are enforced by Event.consistent in exchange.py.
- OFF or an unknown mode suppresses market values. DELAYED imposes a 60-second receipt embargo on replay and never labels channels LIVE. These are local policies, not a license grant. INTERNAL permits read-only polling. No redistribution mode is enabled.
- Markets expose channel status LIVE, DELAYED, STALE or UNAVAILABLE. Row status describes the candle only. Check per-channel age, source and receipt before use. Missing observations, including liquidation channels, must never be displayed as zero. Native liquidation decoders accept individual records, with +1 for a liquidated long and −1 for a short. Bybit/OKX liquidation prices can represent bankruptcy levels. The optional recorder below persists observed events. Gaps in liquidation coverage cannot be reconstructed from REST snapshots.
- AGG is a median of at least two same-quote, same-close observations. No USD/USDT conversion. Regime uses the existing classifier on consecutive closes spanning 24 hours and exposes only price-derived states. Scores are indicators. Liquidity stress is the spread divided by weak-side top-of-book quote depth in units of 10,000. Funding is scaled linearly to 8h for comparison only. Breadth reports sample coverage.

## ATLAS macro and cross-asset registry

`GET /v3/atlas/providers` polls four fixed read-only endpoints in INTERNAL mode. The existing internal bearer token is required. Configure each key on the server using [.env.example](.env.example). No request accepts a key, a URL or a macro receipt from the caller. An absent key skips the request and emits `UNAVAILABLE` with reason `MISSING_KEY`. The older institutional collector still uses its own `VETO_FRED_API_KEY`.

| Provider | Server variable | Reference and unit | LIVE before | STALE from |
|---|---|---|---:|---:|
| [Twelve Data](https://twelvedata.com/docs) | TWELVE_DATA_API_KEY | EUR/USD closed 1m, USD per EUR | 2 min | 15 min |
| [FRED](https://fred.stlouisfed.org/docs/api/fred/series_observations.html) | FRED_API_KEY | DGS10 daily yield, percent | 4 days | 8 days |
| [BEA](https://apps.bea.gov/API/_pdf/bea_web_service_api_user_guide.pdf) | BEA_API_KEY | NIPA T10105 line 1 quarterly nominal GDP, USD annual rate | 125 days | 165 days |
| [BLS](https://www.bls.gov/developers/api_python.htm) | BLS_API_KEY | CUSR0000SA0 monthly seasonally adjusted CPI-U index | 45 days | 65 days |

Both the registry read and `POST /v3/atlas` expose `data.data_provider_registry[]` with provider, series, unit, period_ms, received_ms, value, status and optional reason. These series provide context only. The existing exchange classifier is unchanged. BLS uses a query-only POST. No upstream redirect is followed. The server records receipt after reading the response and retains up to 512 receipts per source in memory per process. Restarting a worker loses that history. Workers do not share this cache.

`GET /v3/atlas/providers?as_of_ms=...` reads only locally observed receipts. The ATLAS POST is also a local read. Future cutoffs are rejected. A revision can enter only at or after its own receipt. DELAYED mode enforces a further 60-second receipt delay and forbids polling. OFF hides the registry values. A conflicting same-millisecond receipt, missing history or failed response yields UNAVAILABLE. A failed refresh does not silently expose a previous good value.

The reference clock is the exclusive UTC end of a closed FX minute, CPI month or GDP quarter, or the FRED observation date at midnight UTC. It describes the measured period. Publication and delivery may occur much later. The latest eligible receipt determines availability. Reference age determines freshness using the local thresholds above, with DELAYED between the thresholds. These are service assumptions. STALE and UNAVAILABLE always carry a null value. LIVE communicates freshness at the requested clock, without a claim of real-time vendor entitlement.

## Recording and replay

The optional `veto-quant-recorder` runs as a separate process. Use one writer for each venue/asset pair. Both the API and recorder need `DATA_LICENSE_MODE=INTERNAL`, `VETO_RAW_STORE_MODE=clickhouse` and `VETO_CLICKHOUSE_URL` configured server-side. Use the existing [ClickHouse schema](clickhouse/schema.sql) and provide `VETO_CLICKHOUSE_DATABASE`, `VETO_CLICKHOUSE_USERNAME` and `VETO_CLICKHOUSE_PASSWORD` through the server environment. The reader needs SELECT on normalized_observations. The recorder also needs INSERT on both observation tables. No exchange credentials are used.

For an initial read-only exchange poll and a local database write, run the following after configuring ClickHouse.

```sh
export DATA_LICENSE_MODE=INTERNAL VETO_RAW_STORE_MODE=clickhouse
veto-quant-recorder --venues binance --assets ETH --timeframes 5m 1h 4h --once
```

For continuous capture, replace `--once` with `--interval 30`. The interval is a delay in seconds between cycles. The worker accepts 5–300 seconds and at most 20 distinct assets. Use separate venue lists for unsupported combinations such as Deribit outside BTC and ETH. Check provider limits before expanding coverage. The recorder polls book, open interest and funding once per cycle and overlapping candle windows at close or restart. A missing close or internal gap leaves that interval due for another poll. HTTP 403, 418, 429 or 451 suspends that market for at least five minutes. Single-pass mode reports incomplete capture with a nonzero exit code.

- Add `--liquidations` in continuous mode for Binance and Bybit public WebSocket subscriptions. Other venues have no automatic liquidation subscription here. Only received messages are saved. Connection errors are logged as coverage gaps. Even an uninterrupted subscription can omit events. The worker retries transient insert failures twice with the original receipt times. There is no durable offline spool or automatic repair beyond the REST windows.
- Records use schema `veto.quant.observation.v1` with distinct candle channels per timeframe. The raw table stores a validated event envelope, without original network payloads. Replay reads normalized observations. The existing TTLs are 30 and 180 days respectively. A correction has a separate fingerprint. Receipt time and source time must both be at or before the cutoff. Initial backfills cannot establish historical availability before collection began.
- `GET /v3/history/binance/ETH?timeframe=5m&bars=289` returns `data.chart` (ChartOverlayPacket v1), `data.atlas`, `data.coverage` and `data.strategies` from one read. Pass `as_of_ms` for a fixed UTC cutoff, defaulting to the current server clock. A future cutoff returns 422. The candle window includes 1–10,000 expected intervals, default 300. Coverage counts missing closes, including those outside the recorded window. Other channels use a bounded recent window of up to two hours at the same cutoff. An unavailable database returns 503. Replay never calls a venue to fill a gap.
- Both research strategies require a LIVE close and a complete 24-hour regime window. `mean-reversion-v1` uses the last close return and a LIVE book (age below five seconds). `funding-basis-v1` uses a LIVE observed funding rate against the last rate in each of ten preceding consecutive minute buckets at the same funding interval. The baseline must have nonzero dispersion. These are indicative rate observations. No settlement, basis or trade flow is inferred. Evidence quality here measures required-input completeness only. Missing inputs yield `UNAVAILABLE` and a null signal. `SHADOW` is a research stance, with no order authority, fill model or performance claim.

An optional offline check uses an isolated temporary database. With `chdb==4.6.0` installed in a test environment, run `python verify_quant_history.py`. The check executes the sink SQL, merges parts, reopens the database and verifies both sides of a correction through the chart and ATLAS. It never connects to an external database.

## ChartOverlayPacket v1

[JSON Schema](contracts/chart_overlay_v1.schema.json) · [Synthetic response for UI development](contracts/chart_overlay_v1.example.json)

Both routes return the same typed response. Use the example only in a labeled simulation. Do not substitute it on provider errors.

| Internal route | Input and behavior |
| --- | --- |
| `GET /v3/chart/binance/BTC?timeframe=5m` | Single-venue observation with closed candles, levels and regime. Requires INTERNAL. A provider error returns UNAVAILABLE with a reason and no candles. No implicit provider switch. |
| `POST /v3/chart/overlay` | Server journal replay with optional plan and research layers. Requires asset, venue, timeframe, as_of_ms and candles. Each candle is an Event with explicit timeframe and kind=candle. |
| Optional `scenario` | The /v3/risk payload plus timeframe. Observation as_of_ms must match the packet clock. Trigger and invalidation are entry and stop from the scenario plan. |
| Optional `experiment` | The /v3/helix payload plus instrument, venue and timeframe. Use the same cutoff and canonical instrument. |

A minimal request with one closed synthetic candle is
`{"asset":"BTC","venue":"binance","timeframe":"5m","as_of_ms":1728000000000,"candles":[{"asset":"BTC","venue":"binance","kind":"candle","timeframe":"5m","source_id":"synthetic:1","event_ms":1728000000000,"received_ms":1728000000000,"values":{"open":100,"high":102,"low":99,"close":101,"volume_base":2}}]}`.

### Renderer rules

1. Require `schema=veto.quant.v3`, `data.version=veto.chart-overlay.v1` and `execution_authorized=false`. Match environment, active pane, venue, canonical instrument and timeframe before applying a response. Cancel or discard older requests on a context switch. Compare clocks only within the same context and replay session. Replace the full packet atomically. Use snapshot_id for equality, never ordering.
2. Draw candles from start_ms inclusive to end_ms exclusive in UTC. Gaps remain empty. Supported timeframes are 5m, 1h and 4h. Deribit 4h aggregates exactly four consecutive UTC hours with the last receipt timestamp. ATLAS uses 289, 25 or 7 closes respectively. Support and resistance are the low and high of the prior 24 hours, excluding the latest bar. A missing interval suppresses these levels and the regime. These are historical range bounds.
3. LIVE and DELAYED describe freshness of the latest close at the packet clock. A delayed feed may show historical price context. STALE and UNAVAILABLE clear price overlays. Only LIVE permits the optional scenario and HELIX layers. Always show the environment. A replay may be fresh at its historical cutoff.
4. Use the exact decimal strings in scenario.math and the supplied guardian marker. Display simulation levels as SIMULATION_PLAN. Server code can pass an owner-verified DecisionBinding to build_packet for an ORACLE_PROPOSAL with ID, model, validity and independent SENTINEL verdict. The HTTP request cannot supply trusted decisions, interlocks or permissions. A proposal horizon is separate from the chart interval.
5. Draw HELIX cells and plateau coordinates directly. The OOS equity curve compounds selected post-cost returns from one unit of capital and timestamps each point at label availability. Overlapping outcomes suppress the curve. Show missing layers as absent. Never carry prior values into a new packet or calculate missing financial metrics in JavaScript.

The binding and market routes remain internal. Account authentication, continuous stream delivery and order handling are outside this contract. A breaking packet change needs a new version and a matching schema and example.

## HELIX

`POST /v3/helix` takes dataset_id, as_of_ms, axes, samples, train, test, embargo_ms, blocks and independent_trials. Each sample has decision_ms, features_available_ms, label_available_ms and net_returns. Supply a rectangular panel of aligned post-cost fractional returns for fixed, preregistered candidates. Send axis keys in lexicographic order and vary the last axis fastest. Unsorted keys return HTTP 422, including on the chart endpoint. Sorting the keys alone would silently relabel the return columns. Axis values must increase strictly. The service checks declared clocks and cannot audit how upstream features or costs were generated.

Use at least two full test folds. Training labels must arrive strictly before test start minus embargo. Incomplete tails are excluded. OOS length must divide evenly into 4, 6, 8 or 10 CSCV blocks. Forward choices only use past training data. PSR uses the same sample standard deviation (ddof=1) for per-period Sharpe and standardized residuals. Skew and non-excess kurtosis are means of their third and fourth powers. The overlapping_decisions count covers every decision in the available prefix strictly before the latest prior outcome timestamp. An exact timestamp tie is excluded from this diagnostic. The training purge still requires strict precedence. DSR uses the across-trial OOS Sharpe dispersion and a caller-estimated effective independent trial count. CSCV PBO counts median ties conservatively. PBO and the surface are retrospective diagnostics. Do not retune on them and reuse the same sample as a holdout.

The 2D/3D grid returns cells, a connected positive plateau above threshold times peak (default 0.9), and a grid point nearest its centroid. The research policy rejects nonpositive mean or PBO ≥ 0.5. It requests revision for fewer than 100 OOS observations, DSR below 0.95, absent plateau, insufficient trial dispersion/rank or overlapping outcomes. PASS is specific to these heuristic checks. Independent replication, dependence-aware inference and untouched holdout validation remain necessary.

### Train-only plateau and hysteresis

The default selector on `POST /v3/helix` is `PLATEAU_HYSTERESIS`. Optional `initial_choice` is a zero-based flat column index. Omitting it uses the middle grid index along each axis, taking the lower index for even counts. The D02B 3 × 3 grid starts in cell 4 (55, 0.030). Each fold computes its own plateau using only purged training rows. Its selection trace includes the incumbent, train scores, plateau members, center, reason, gain and test thresholds. The retrospective surface cannot influence any training decision.

An absent plateau or membership of the incumbent keeps the current choice. Otherwise, a switch to the centroid member needs both higher training Sharpe and a positive paired improvement significant under the [frozen block sign test](HELIX_PLATEAU_PROTOCOL.md). The exact test assumes independent sign-symmetric block differences under the null. No p-value is emitted when the test cannot run. Incumbent state carries forward within the experiment. No client can opt into the archived argmax implementation through HTTP.

`mode` is a retrospective comparison with the fixed initial choice. Ties and fixed wins yield `STATIC_PREFERRED`. Overlapping labels suppress this comparison. Generic panels compare continuous columns. Sleeve reports use the separate flat-start replays for both controls. This preference never authorizes execution or overrides the Challenger. See the [paired study](reports/helix_plateau/README.md) for the 2026 and 2024 runs.

## ORACLE, SENTINEL and Night Guardian

`POST /v3/risk` accepts a linear perpetual plan plus an optional observation. All money, size, rates and leverage fields are decimal strings. Example with illustrative costs and limits follows.

```json
{"plan":{"instrument":"BTC-USDT:perpetual","venue":"binance","side":"LONG","entry":"67520","stop":"67320","target":"68020","tp1":"67820","tp1_quantity":"0.05","quantity":"0.1","step":"0.001","tick":"0.1","min_notional":"5","entry_fee":"0.0004","exit_fee":"0.0004","slippage":"0","funding_cost_per_unit":"0","risk_budget":"50","max_notional":"30000","available_margin":"15000","leverage":"2","depth_base":"5"}}
```

Display data.math in quote units. Stop, both targets and first-target-then-stop P&L round to −25.39, +34.58 and −0.40. Slippage is an adverse fraction per leg. Funding is an explicit nonnegative cost per base unit over the scenario. Quantity is bounded by modeled loss, notional, margin including opening fee, depth and lot step. This model excludes gaps, maintenance margin, exchange liquidation mechanics and inverse payoffs.

The server-only assess function accepts an existing StructuredDecision and independent Evidence. The seven checks cover market freshness, permission, reconciliation, confirmed protection, portfolio limits, sizing and the hierarchical kill switch. The HTTP scenario accepts neither trusted object. Without a trusted decision, `data.oracle` is `"DECISION_UNAVAILABLE"` (DecisionState.UNAVAILABLE). Without sufficient risk evidence, `data.sentinel` is `"UNAVAILABLE"` (SentinelVerdict.UNAVAILABLE). An explicit sizing violation or active kill switch still yields `"VETO"`. Base asset and full instrument blocks combine by OR, preserving each reason once. Never turn missing evidence into PASS.

For an observation, send previous_event_ms, previous_mark, event_ms, received_ms, as_of_ms, mark, current_stop and activation_r. Stale or unordered transitions are unavailable. NG_SL identifies a breached stop. NG_BE identifies a favorable R crossing only when cost-adjusted break-even tightens protection and is behind the mark. Both are alerts for a single transition. No background monitor, delivery, order mutation or broker acknowledgement is implied.

## Portfolio replay

[Hourly Sleeve replay and offline HELIX validation](SLEEVE_REPLAY.md) uses the shared ClickHouse connection. [D06 comparison and attribution](reports/sleeve_parity/README.md) records both 2026 audit windows.
