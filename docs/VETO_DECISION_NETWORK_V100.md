# VETO Decision Intelligence Network — V100

## Purpose

V100 extends the existing VETO V80 decision firewall into a cross-asset,
source-aware data and outcome architecture. It does not replace the working
product, invent live providers or turn an LLM into a market oracle.

The system question is:

> Should this proposed trade be taken under the current market regime?

The answer is a structured decision with evidence, counter-evidence, risk,
quality, versions, expiration and computable conditions that can change it.

## Audit baseline

The repository already contained a substantial V80 foundation:

- a React/TanStack decision workspace;
- a Python market-intelligence worker;
- Bybit public trade, L50 book and liquidation collection;
- cross-venue REST context, data-quality controls and fail-closed admission;
- ClickHouse/Postgres data-plane separation;
- model governance, shadow/OOS validation and runtime observability;
- decision memory, journal, portfolio, execution, performance and operations UI.

V100 preserves those surfaces and extends their contracts. The legacy
admission engine remains the deterministic risk gate beneath the new
`StructuredDecision` builder.

## Implemented code

### Data Core

- `canonical.py`: canonical instruments and normalized observations.
- `stream_adapters.py`: Binance, OKX, Coinbase, Deribit and Hyperliquid public
  WebSocket contracts.
- `auxiliary_collector.py`: opt-in collection, reconnect/backoff, bounded
  buffering, raw-first persistence and quality incidents.
- `historical_adapters.py`: Binance OHLCV bootstrap through the same canonical
  normalizer used for live observations.
- `market_storage.py` and `clickhouse/schema.sql`: raw observations, normalized
  observations, feature histories and regime histories.
- `provider_registry.py`: provider capability, adapter, requirement and data
  rights metadata.

### Intelligence Core

- `feature_store.py`: versioned structure, liquidity, flow, derivatives,
  options and cross-venue features.
- `quality_monitor.py`: stale/disconnected/gap/latency/disagreement incidents
  and a quality multiplier that caps decision confidence.
- `regime.py`: overlapping probabilistic market regimes.
- `capital_regime.py` and `capital_flow_graph.py`: cross-asset capital state and
  evidence graph.
- `event_risk.py`, `execution_engine.py` and `portfolio_risk.py`: scheduled
  event, size-sensitive execution and incremental portfolio effects.
- `pretrade_engine.py`: deterministic factor decomposition and decision mapping.
- `trigger_engine.py`: machine-evaluable reevaluation conditions.

### Asset-specific intelligence

- `options_engine.py`: Deribit chain, ATM IV, term structure, skew and OI.
  Twenty-five-delta risk reversal is omitted unless the required Greeks exist.
- `defi_intelligence.py`: DEX flow/liquidity, LP migration, price impact,
  stablecoin evidence, credit stress, CEX/DEX divergence and chain rotation.
- `onchain.py`: wallet → cluster → entity hypothesis → activity → market
  consequence, with conservative attribution metadata.
- `macro_engine.py`: release-aware, frequency-aware macro as-of snapshots.
- `gold_engine.py`: independent gold decomposition across macro, positioning,
  flows, options, volatility, events, liquidity and curve.
- `supply_engine.py`: token unlock, vesting, emission and treasury evidence
  constrained by what was known at decision time.
- `asset_modules.py`: staged activation and eligibility requirements for every
  asset family.
- `gateway_adapters.py`: HTTPS and license-envelope contracts for DeFi,
  on-chain, Gold and future institutional providers.

### Outcome and proprietary-data core

- `decision_object.py`: canonical versioned decision schema.
- `decision_repository.py`: atomic decision, factor, trigger and outcome-job
  persistence.
- `outcome_worker.py`: isolated pool, bounded claiming, retry/dead-letter and
  idempotent horizon resolution.
- `outcome_core.py`: return, MFE, MAE, stop/target, time-to-hit, volatility and R.
- `similarity.py`: comparable-state results with minimum-sample suppression and
  uncertainty.
- `historical.py`: as-of replay, non-overlapping walk-forward windows,
  transaction costs and look-ahead protection.
- `performance.py`: regime/asset/decision analysis with sample gating and no
  causal-alpha claims.

## Storage contract

### Analytical plane — ClickHouse

| Table | Purpose | Retention posture |
| --- | --- | --- |
| `raw_observations` | original payload, provider clock, sequence, schema and flags | shortest / provider-rights dependent |
| `normalized_observations` | canonical values with raw lineage | operational history |
| `versioned_feature_values` | feature value, lookback, inputs, version and quality | research history |
| `regime_history` | probabilistic market states | long-lived derived asset |
| `capital_regime_history` | cross-asset capital states and evidence | long-lived derived asset |

Existing V80 analytical tables remain intact.

### Decision plane — Supabase/Postgres

Migrations are ordered:

1. `20260814_v80_data_plane_split.sql`
2. `20260814_v81_decision_data_core.sql`
3. `20260814_v82_outcome_core.sql`
4. `20260814_v83_security_hardening.sql`

The new schemas cover:

- providers, licenses, instruments and mappings;
- feature/model definitions, regimes and events;
- quality incidents, entity hypotheses and experiments;
- private consent, hypotheses, immutable decisions and factors;
- reevaluation conditions, user actions and executions;
- outcomes, counterfactuals, overrides, failures and corrections;
- restart-safe background jobs and non-identifying flywheel counters.

Runtime write access is designed for a dedicated `veto_intelligence_runtime`
role. Browser roles remain read-only or owner-scoped through RLS.

## Decision contract

A persisted decision includes:

```text
identity and proposal
market and capital regimes
versioned feature evidence
signed factor contributions
decision state
confidence decomposition
expected-value estimate, if support exists
risks and counter-evidence
event / execution / portfolio analysis
machine reconsideration conditions
data-quality snapshot
model, feature and schema versions
created_at, valid_until and last_evaluated
```

Confidence represents evidence reliability: data quality, model agreement,
sample support, regime certainty and feature reliability. It is not a win rate.

## Outcome semantics

Every decision schedules the default horizons `5m`, `15m`, `1h`, `4h` and
`24h`. A configurable horizon can use the same contract.

Path-dependent measurements prevent a terminal return from hiding stop/target
order or adverse excursion. Decisions declined by the user still receive a
counterfactual result. Descriptive classes include true veto, false veto, true
approval and false approval, but the product must not call them causal proof.

The original decision is immutable. Failure classification and correction are
new linked records so history remains reproducible.

## Data quality and failure recovery

Collector failure is explicit:

1. disconnect is recorded;
2. exponential reconnect/backoff begins;
3. sequence gaps require recovery/snapshot semantics;
4. feed and feature quality are downgraded;
5. confidence is capped;
6. critical evidence failure returns `DECISION_UNAVAILABLE`.

Provider disagreement, timestamp drift, stale observations, abnormal values,
normalization errors and pipeline lag are first-class incidents. An incident
write failure cannot kill the collector loop.

## Privacy and data rights

Data is classified as public market, licensed third-party, VETO-derived,
user-private or aggregated/anonymized.

- User decisions, portfolios and executions are owner-scoped.
- Private data does not enter shared research without an active, versioned
  consent record.
- Entity labels require source, confidence, verification time and method.
- Provider licenses retain commercial-use, storage, redistribution and
  attribution metadata.
- A gateway response without an explicit rights envelope is rejected.

## UI

The `/network` route is a progressive-disclosure operating surface for:

- the canonical pipeline and separate data planes;
- structured decision anatomy and fail-closed semantics;
- provider implementation/runtime/license truth;
- asset-specific module activation;
- capital-flow architecture;
- outcome horizons and proprietary flywheel counters;
- privacy, data rights and model governance links.

The screen never supplies sample market values or fabricated dataset counts.
If a migration, authentication or runtime is absent, the corresponding status
is explicitly pending and the value remains blank.

## Activation checklist

### 1. Target and back up the database

- Confirm the exact Supabase project and environment.
- Take a recoverable backup.
- Apply migrations in order.
- Verify RLS and the dedicated runtime role before starting a worker.

### 2. Initialize the analytical plane

- Apply `services/veto_intelligence/clickhouse/schema.sql`.
- Review TTLs against provider storage rights.
- Configure TLS, scoped credentials and backups.

### 3. Start conservative collection

- Run one leased primary worker for BTC/ETH/SOL.
- Verify Bybit freshness and raw/normalized lineage.
- Add auxiliary venues one at a time through `VETO_AUX_STREAM_VENUES`.
- Confirm gap/reconnect incidents before adding another venue.

### 4. Start Outcome Core early

- Persist every real pre-trade decision.
- Confirm five horizon jobs are created atomically.
- Run the outcome worker with its isolated pool.
- Verify idempotent outcome and counterfactual records.

### 5. Enable external modules by evidence quality

- FRED: configure the server key and verify release timestamps.
- Gold/DeFi/on-chain: configure a rights-aware gateway and verify licenses.
- Liquid altcoins: activate only after venue, depth, history and supply gates.

## Verification

```bash
# backend
cd services/veto_intelligence
python -m unittest discover -s tests -v

# frontend
cd ../..
npm run typecheck
npm run test:firewall
npm run test:institutional
npm run build
```

Database migrations are committed as deployable contracts. They must not be
reported as live until the intended Supabase project has accepted them and the
post-deploy checks pass.
