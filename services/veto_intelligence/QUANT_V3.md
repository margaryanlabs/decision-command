# VETO Quant v3 · internal integration contract

This opt-in ASGI application runs independently of the ingestion worker. It makes no database writes, has no exchange account keys and submits no orders. Keep the internal token on the server. Before exposing anything to a browser, use the existing application gateway for session, owner, resource and data rights, body limits, rate limits and caching. Market permissions require separate verification for each venue. Never embed this token in Vite or in AI Studio.

## Run from services/veto_intelligence

```sh
python -m pip install -e '.[quant-api,test,research]'
export VETO_QUANT_INTERNAL_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
export DATA_LICENSE_MODE=OFF
python -m uvicorn veto_intelligence.quant_v3.api:app --host 127.0.0.1 --port 8013
```

Send `Authorization: Bearer <server token>` and JSON. Missing or invalid credentials return 403. Invalid evidence or insufficient samples return 422. Successful responses have `schema="veto.quant.v3"`, `execution_authorized=false`, `environment` and `data`. POST requests are always SIMULATION. Only the GET snapshot is OBSERVATION. A LIVE channel indicates freshness at the specified clock. It does not certify a real account, a complete market feed or permission to trade.

Generate the request schemas offline with `python -c 'import json; from veto_intelligence.quant_v3.api import app; print(json.dumps(app.openapi(), indent=2))'`. The executable examples in `tests/test_quant_v3_*.py` also exercise the transport.

## Market data

- `GET /v3/markets/BTC` polls the fixed public URLs for one base asset. Requires INTERNAL. No retry through another venue. Inspect `data.provider_errors` and `data.markets[].channels[kind].status` independently. Deribit is limited to inverse BTC and ETH. Hourly candle requests exclude the open interval at request start. Binance uses the latest observed settlement spacing, which may change. Hyperliquid metadata without source timestamps remains DELAYED.
- `POST /v3/atlas` projects a server journal at a specified cutoff. Example with missing data is `{"assets":["BTC","ETH"],"as_of_ms":1728000000000,"events":[]}`. Event fields are venue, asset, kind, source_id, event_ms, received_ms and values. Use UTC Unix milliseconds. For candles event_ms is the exclusive hourly end, also for REST backfills. Do not substitute bar close for actual receipt. The exact numeric keys are enforced by Event.consistent in exchange.py.
- OFF or an unknown mode suppresses market values. DELAYED imposes a 60-second receipt embargo on replay and never labels channels LIVE. These are local policies, not a license grant. INTERNAL permits read-only polling. No redistribution mode is enabled.
- Markets expose channel status LIVE, DELAYED, STALE or UNAVAILABLE. Row status describes the candle only. Check per-channel age, source and receipt before use. Missing observations, including liquidation channels, must never be displayed as zero. Native liquidation decoders accept individual records, with +1 for a liquidated long and −1 for a short. Bybit/OKX liquidation prices can represent bankruptcy levels. A continuous feed, persisted history and gap repair are outside this slice.
- AGG is a median of at least two same-quote, same-close observations. No USD/USDT conversion. Regime uses the existing classifier on 25 consecutive closes and exposes only price-derived states. Scores are indicators. Liquidity stress is the spread divided by weak-side top-of-book quote depth in units of 10,000. Funding is scaled linearly to 8h for comparison only. Breadth reports sample coverage.

## HELIX

`POST /v3/helix` takes dataset_id, as_of_ms, axes, samples, train, test, embargo_ms, blocks and independent_trials. Each sample has decision_ms, features_available_ms, label_available_ms and net_returns. Supply a rectangular panel of aligned post-cost fractional returns for fixed, preregistered candidates. Send axis keys in lexicographic order and vary the last axis fastest. Unsorted keys return HTTP 422, including on the chart endpoint. Sorting the keys alone would silently relabel the return columns. Axis values must increase strictly. The service checks declared clocks and cannot audit how upstream features or costs were generated.

Use at least two full test folds. Training labels must arrive strictly before test start minus embargo. Incomplete tails are excluded. OOS length must divide evenly into 4, 6, 8 or 10 CSCV blocks. Forward choices only use past training data. PSR uses the same sample standard deviation (ddof=1) for per-period Sharpe and standardized residuals. Skew and non-excess kurtosis are means of their third and fourth powers. The overlapping_decisions count covers every decision in the available prefix strictly before the latest prior outcome timestamp. An exact timestamp tie is excluded from this diagnostic. The training purge still requires strict precedence. DSR uses the across-trial OOS Sharpe dispersion and a caller-estimated effective independent trial count. CSCV PBO counts median ties conservatively. PBO and the surface are retrospective diagnostics. Do not retune on them and reuse the same sample as a holdout.

The 2D/3D grid returns cells, a connected positive plateau above threshold times peak (default 0.9), and a grid point nearest its centroid. The research policy rejects nonpositive mean or PBO ≥ 0.5. It requests revision for fewer than 100 OOS observations, DSR below 0.95, absent plateau, insufficient trial dispersion/rank or overlapping outcomes. PASS is specific to these heuristic checks. Independent replication, dependence-aware inference and untouched holdout validation remain necessary.

## ORACLE, SENTINEL and Night Guardian

`POST /v3/risk` accepts a linear perpetual plan plus an optional observation. All money, size, rates and leverage fields are decimal strings. Example with illustrative costs and limits follows.

```json
{"plan":{"instrument":"BTC-USDT:perpetual","venue":"binance","side":"LONG","entry":"67520","stop":"67320","target":"68020","tp1":"67820","tp1_quantity":"0.05","quantity":"0.1","step":"0.001","tick":"0.1","min_notional":"5","entry_fee":"0.0004","exit_fee":"0.0004","slippage":"0","funding_cost_per_unit":"0","risk_budget":"50","max_notional":"30000","available_margin":"15000","leverage":"2","depth_base":"5"}}
```

Display data.math in quote units. Stop, both targets and first-target-then-stop P&L round to −25.39, +34.58 and −0.40. Slippage is an adverse fraction per leg. Funding is an explicit nonnegative cost per base unit over the scenario. Quantity is bounded by modeled loss, notional, margin including opening fee, depth and lot step. This model excludes gaps, maintenance margin, exchange liquidation mechanics and inverse payoffs.

The server-only assess function accepts an existing StructuredDecision and independent Evidence. The seven checks cover market freshness, permission, reconciliation, confirmed protection, portfolio limits, sizing and the hierarchical kill switch. The HTTP scenario accepts neither trusted object. Without a trusted decision, `data.oracle` is `"DECISION_UNAVAILABLE"` (DecisionState.UNAVAILABLE). Without sufficient risk evidence, `data.sentinel` is `"UNAVAILABLE"` (SentinelVerdict.UNAVAILABLE). An explicit sizing violation or active kill switch still yields `"VETO"`. Base asset and full instrument blocks combine by OR, preserving each reason once. Never turn missing evidence into PASS.

For an observation, send previous_event_ms, previous_mark, event_ms, received_ms, as_of_ms, mark, current_stop and activation_r. Stale or unordered transitions are unavailable. NG_SL identifies a breached stop. NG_BE identifies a favorable R crossing only when cost-adjusted break-even tightens protection and is behind the mark. Both are alerts for a single transition. No background monitor, delivery, order mutation or broker acknowledgement is implied.
