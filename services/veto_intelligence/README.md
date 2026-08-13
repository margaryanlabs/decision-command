# VETO Intelligence

Research/shadow market-microstructure service for VETO.

## Purpose

This worker does **not** generate BUY/SELL calls and does not execute orders. It measures whether the current market is structurally safe to expose capital to, then emits bounded tactical guidance such as `SKIP`, `REDUCE_SIZE`, `DO_NOT_CHASE`, `LIMIT_PREFERRED` or `EXECUTION_ACCEPTABLE`.

## Current V1 feed

Bybit public linear WebSocket:

- public trades
- L50 order book
- all-liquidation stream

Target universe defaults to `BTC,ETH,SOL` and is configurable with `VETO_SYMBOLS`.

## Feature layer

- bid/ask depth within 10bps
- normalized depth imbalance
- spread
- microprice and microprice edge
- aggressive order-flow imbalance
- rolling CVD
- liquidation velocity / skew / z-score
- liquidity-vacuum z-score
- OI-change hook and OI-shock z-score
- funding z-score and crowding score
- cross-venue dislocation hook
- volatility-shock z-score
- market-integrity score

## Market Safety

`score_market()` combines independent risk dimensions into a 0–100 safety score:

- integrity risk
- liquidity risk
- crowding risk
- liquidation risk
- volatility risk
- flow risk
- venue risk

Verdicts:

- `CLEAN` ≥ 75
- `CAUTION` 55–74.99
- `HIGH_RISK` 35–54.99
- `VETO` < 35

Every score includes explicit reasons and `reevaluate_when` conditions. A VETO is not a prediction that price must fall; it means the execution/market environment is abnormally risky relative to the observed baseline.

## Storage

VETO uses two explicit data planes:

- ClickHouse stores high-frequency trades, liquidations, order books and full
  feature snapshots with TTL-based retention.
- Supabase/Postgres stores identity, policy, decision memory, research outputs,
  five-second hot projections and RLS-protected latest-state read models.

`VETO_RAW_STORE_MODE=none` is an explicit no-history pilot mode. It never falls
back to writing raw ticks into Supabase. Set the mode to `clickhouse` and provide
the `VETO_CLICKHOUSE_*` server variables for production history. Initialize the
tables with `clickhouse/schema.sql`.

Public RLS-protected latest-state tables expose only bounded non-user evidence
to the product UI. `anon` / `authenticated` are read-only and cannot write them.

## Running

Use a persistent worker host (VM/container/Fly/Render/etc.). Do **not** use short-lived request functions for the long-running WebSocket collector.

Environment:

```bash
VETO_DB_URL=postgresql://...
VETO_SYMBOLS=BTC,ETH,SOL
VETO_RAW_STORE_MODE=none
```

Then install the package and run `veto-intelligence`.

The worker reserves separate PostgreSQL connection pools for latency-sensitive
market ingestion/health checks and bounded background research jobs. This keeps
readiness and fresh order-book scoring responsive while calibration or outcome
evaluation is busy.

## Research discipline

Model version `safety-v0.1` is registered as `research` first. The `backtest.py` calibration job measures forward absolute moves by safety verdict at 5s / 30s / 5m. Do not promote a feature/model to `active` until it has adequate sample size, out-of-sample stability and venue robustness.

## Next

1. Binance / OKX / Hyperliquid public collectors.
2. Cross-venue consensus and dislocation computed from independent live feeds.
3. OI and funding pollers / streams.
4. Quote churn and wall lifetime for book-instability risk.
5. CVD/price divergence and liquidation-cascade state machine.
6. Shadow-mode calibration, then VETO product UI integration.
