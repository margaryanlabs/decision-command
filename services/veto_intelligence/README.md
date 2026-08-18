# VETO Intelligence Worker

Production-oriented market observation, data-quality, regime, decision and
outcome infrastructure for VETO.

The worker is deliberately **not** a price-prediction service. Its decision
core answers a narrower, auditable question:

> Should this proposed trade be taken under the current market regime, data
> quality, liquidity, portfolio and event constraints?

Its canonical decision states are `ENTER`, `WAIT`, `REDUCE`, `EXIT`, `VETO`
and `DECISION_UNAVAILABLE`. Every decision carries evidence, counter-evidence,
factor contributions, quality, versions, validity and machine-evaluable
reconsideration conditions.

## Data-to-outcome architecture

```text
provider adapters
  -> immutable raw observations
  -> canonical normalization
  -> versioned feature store
  -> market + capital regimes
  -> structured decision object
  -> capital governor + trade planner
  -> PAPER / ASSISTED execution boundary
  -> restart-safe order lifecycle + reconciliation
  -> immutable decision / execution record
  -> horizon outcome jobs
  -> counterfactual / failure / correction records
```

Critical calculations run in the worker. The frontend renders a structured
result and never invents market facts, probabilities or factor weights.

## Trading execution rollout

Execution is staged by design:

1. **PAPER** — deterministic fills with explicit fees, slippage, funding and liquidity caps.
2. **ASSISTED** — a user must issue a durable, time-bounded, notional-bounded approval before an order may leave the decision layer.
3. **LIVE_CANARY** — reserved for tightly capped production trials after paper/assisted evidence, reconciliation and operational gates pass.
4. **AUTONOMOUS** — remains an explicit future permission mode, not a default.

The trading core includes risk-based sizing, daily-loss/drawdown kill switches,
a portfolio-level capital governor, entry/stop/target planning, position
management, idempotent client order IDs, partial-fill state, cancel/replace
semantics, restart reconciliation and reduce-only protective orders.
Exchange-specific private adapters must implement the common
`ExchangeExecutionAdapter` contract and remain server-side.

The recovery policy is fail-closed: position drift, unresolved reconciliation
incidents, missing protection or degraded venue/data state blocks new entries
until the system has reconciled its local ledger against the venue.

Paper performance is measured net of fees, slippage and funding. The harness
reports win rate, net P&L, expectancy in R, profit factor, drawdown, a
Sharpe-like stability measure, holding time and regime-level performance.
A profitable curve alone is not enough to permit real capital.

`LIVE_CANARY` is evidence-gated. The default engineering admission gate
requires at least 200 paper trades, win rate at or above 42%, expectancy of at
least 0.08R, profit factor above 1.15, maximum drawdown no greater than 8%,
execution costs no greater than 35% of gross profit, at least three completed
recovery drills, zero unresolved execution incidents, verified private adapter,
verified server-side credential vault, verified protective-order path and
verified reconciliation. Even after passing, initial canary equity is capped
at 1%.

These thresholds are conservative engineering admission gates, not claims that
the strategy is profitable or safe. They must be recalibrated from real paper
and canary outcomes before broader deployment.

## Credential boundary

The credential vault is a server-side contract. Runtime code receives an opaque
credential reference rather than exposing raw API keys to browser state. VETO
forbids withdrawal permission. Trade permission requires account-read
permission so fills and positions can always be reconciled.

## Data planes

VETO separates storage by workload:

- **ClickHouse** is the analytical plane for raw payloads, normalized
  observations, versioned feature histories and regime histories. Retention is
  explicit in `clickhouse/schema.sql`.
- **Supabase/Postgres** is the identity and decision plane for provider
  metadata, governance, private trade hypotheses, immutable decisions,
  actions, outcomes, corrections and restart-safe jobs.

`VETO_RAW_STORE_MODE=none` is an explicit no-history mode. The worker never
falls back to writing every market tick into Supabase.

## Provider architecture

Each provider owns its parser, subscription and recovery semantics. Provider
symbols are retained alongside canonical identities.

| Provider | Code state | Coverage boundary |
| --- | --- | --- |
| Bybit | primary collector | trades, L50 book, liquidations; REST context |
| Binance | opt-in stream + history | trades, book, mark/funding, OHLCV import |
| OKX | opt-in stream | trades, book, mark/funding with sequence lineage |
| Coinbase | opt-in spot stream | market trades, level 2 and spot confirmation |
| Deribit | opt-in stream + options adapter | public 100ms book, chain, IV, Greeks, OI, term/skew |
| Hyperliquid | opt-in stream + public context | perp-DEX book, trades, funding, OI and account evidence |
| DEX / DeFi | typed gateway contract | pools, swaps, LP migration, credit and stablecoins |
| FRED | key-gated adapter | release-aware macro observations |
| Gold / on-chain | typed licensed gateways | source- and rights-aware ingestion |

An implemented adapter is not a claim that its runtime feed is active. The
operator must configure infrastructure, credentials where needed, data rights
and health monitoring.

## Canonical normalization

The canonical core handles:

- venue symbol mapping (`BTCUSDT`, `BTC-USDT-SWAP`, `BTC-PERPETUAL`);
- asset, quote, market type, contract type, expiry and multiplier identity;
- linear, inverse and spot separation;
- provider timestamp versus ingestion timestamp;
- duplicates, stale/future events, sequence gaps and rewinds;
- out-of-order observations and raw-payload lineage.

Unknown instruments fail instead of being guessed.

## Versioned features and regimes

The feature store covers price/structure, liquidity, flow, derivatives,
options and cross-venue evidence. A feature value includes its definition,
calculation version, lookback, source inputs and quality.

The regime engine emits overlapping probabilities for trend/range,
volatility, risk-on/off, liquidity expansion/contraction, crowding,
deleveraging, event risk and stress. The capital-regime engine separately
classifies cross-asset states such as risk-off, monetary hedge or USD
liquidity stress.

Regime probability is not probability of profit.

## Asset modules

- BTC / ETH / SOL are the primary decision universe.
- Gold has its own factor decomposition: macro, positioning, flows, options,
  volatility, event risk, liquidity and curve. Crypto weights are never reused.
- DEX / DeFi intelligence models AMM liquidity, LP migration, price impact,
  stablecoin flow, lending stress, CEX/DEX divergence and chain rotation.
- BNB, XRP, DOGE, AVAX, LINK, SUI and AAVE are liquidity- and history-gated.
- equities, rates, FX, oil, silver and copper use module contracts and remain
  context-only until their source and admission requirements pass.

## Outcome Core

Persisting one decision atomically creates jobs for `5m`, `15m`, `1h`, `4h`
and `24h`. The background worker measures the full observed path:

- return;
- maximum favorable/adverse excursion;
- stop/target hit and time-to-hit;
- post-decision volatility;
- risk-adjusted R.

`WAIT` and `VETO` decisions still receive counterfactual measurements. Labels
such as true/false veto are descriptive validation categories, not causal
proof. Failures can be classified and linked to correction hypotheses without
rewriting the original decision.

## Run locally

Python 3.12+ is required.

```bash
python -m venv .venv
. .venv/bin/activate
pip install -e .
cp .env.example .env
veto-intelligence
```

Required minimum:

```bash
VETO_DB_URL=postgresql://...
VETO_SYMBOLS=BTC,ETH,SOL
VETO_RAW_STORE_MODE=none
```

For durable raw history and auxiliary collectors:

```bash
VETO_RAW_STORE_MODE=clickhouse
VETO_CLICKHOUSE_URL=https://...
VETO_AUX_STREAM_VENUES=binance,okx,coinbase,deribit,hyperliquid
```

Initialize ClickHouse with `clickhouse/schema.sql`. Apply repository database
migrations in timestamp order only after targeting and backing up the intended
Supabase project.

Use a persistent VM/container worker. A long-running WebSocket collector must
not be deployed as a short-lived request function.

## Tests

The suite uses the standard library and has no external market dependency:

```bash
python -m unittest discover -s tests -v
```

Coverage includes calculation contracts, canonical normalization, provider
parsers, data quality, admission, regimes, deterministic triggers, historical
look-ahead protection, outcome paths, counterfactuals, similarity suppression,
gateway rights envelopes, capital governance, trade planning, protective
orders, order lifecycle, restart-safe reconciliation, paper performance,
credential scope validation and live-canary evidence gates.

## Production boundaries

- API credentials are server-side only; no `VITE_*` secret variables.
- Private account integrations remain read-only until an explicit execution mode is enabled.
- Withdrawal permission is never accepted.
- Assisted execution requires a durable user approval with expiry and maximum notional.
- Live canary/autonomous modes require separate operational approval and must not be enabled from the browser.
- No live mode should be activated until exchange-specific private adapters, durable approval persistence, secret vaulting, reconciliation drills and failover tests pass.
- Positive paper P&L by itself does not unlock live trading; the canary evidence gate must pass.
- Insufficient or stale evidence must reduce confidence or return `DECISION_UNAVAILABLE`.
- Entity attribution requires source, confidence, method and verification time.
- Premium data adapters require an explicit commercial rights envelope.

See [`../../docs/VETO_DECISION_NETWORK_V100.md`](../../docs/VETO_DECISION_NETWORK_V100.md)
for the full implementation and rollout contract.
