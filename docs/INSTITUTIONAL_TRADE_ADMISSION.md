# VETO V56 — Institutional Trade Admission

## Purpose

VETO is not a price oracle and this layer is not a retail signal generator. The admission engine answers a narrower institutional question:

> Does the candidate trade have enough independent, fresh and economically positive evidence to justify exposing capital under the current portfolio and execution constraints?

The engine separates **operational readiness** from **trade admission**. A system can be operationally healthy while the correct trade decision is still `WAIT` or `VETO`.

## Decision states

- `ENTER_LONG` / `ENTER_SHORT` — the candidate clears data, risk, event, cost and evidence thresholds.
- `WAIT` — no hard failure, but evidence, confidence or net edge is insufficient.
- `VETO` — a non-negotiable data, venue, time, event or portfolio governor is breached.

The public intelligence worker never turns an `ENTER_*` into final capital permission. It deliberately downgrades that state to `WAIT` and attaches `PRIVATE_PORTFOLIO_CONTEXT_REQUIRED`; the terminal/preflight layer must merge the public market result with the user's actual book and risk policy.

## Evidence families

The admission contract is diversified across independent evidence families rather than one indicator:

1. **Market microstructure** — order-flow imbalance, microprice edge, depth imbalance, liquidation skew.
2. **Derivatives / crowding** — funding z-score, open-interest shock, basis stretch. Crowding can become contrarian when the candidate direction is already expensive.
3. **Macro regime** — broad risk impulse, dollar impulse, real-yield impulse and financial conditions. These are slower context variables, not 1-second triggers.
4. **Positioning / flows** — institutional positioning and aggregated flow impulse where trustworthy data is available.
5. **Event risk** — scheduled and geopolitical event severity × source confidence. Headlines are not treated as directional truth.
6. **Portfolio state** — risk budget, drawdown, concentration, correlated exposure and duplicate direction.
7. **Trade economics** — forecast/structural edge must clear spread, expected slippage and an explicit policy risk premium.

Evidence coverage is calculated from the presence of these independent families. It is not a cosmetic UI score. Current policy forces review when coverage is below 80%.

## External institutional context

`institutional_feeds.py` provides two production ingestion paths:

- **FRED** through `VETO_FRED_API_KEY` for slow macro context such as broad-dollar, real-yield and financial-condition series.
- **Operator-owned normalized gateway** through `VETO_EXTERNAL_CONTEXT_URL` for licensed positioning, flow, scheduled-event and geopolitical-event feeds.

The gateway contract intentionally accepts normalized observations rather than arbitrary raw headlines. Each observation carries category, value, observed timestamp, source, confidence, reliability and half-life. This keeps vendor secrets outside the core worker and prevents one untrusted headline from becoming a directional execution instruction.

`external_context.py` then applies freshness decay, reliability/confidence shrinkage and bounded aggregation. Directional families use a robust median after shrinkage; event risk uses the strongest credible event because averaging away a severe event is unsafe.

If FRED credentials or an external gateway are not configured, those evidence families are **missing**. They never become fake zero-valued evidence.

## Live runtime path

`main.py` now runs an institutional context polling loop alongside venue context, research, validation and runtime health. `MarketSafetyEngine` injects the latest external snapshot into every feature observation.

The live worker persists three separate decision layers in `veto.signal_observations`:

1. `market_safety` — whether the environment and market-data infrastructure are trustworthy;
2. `tactical_shadow` — research setup quality and directional lean;
3. `trade_admission` — cost-aware admission state with evidence coverage, hard vetoes, review reasons, factor decomposition and re-evaluation conditions.

This separation is deliberate: a tactical lean cannot bypass Market Safety, and public Trade Admission cannot bypass private portfolio preflight.

## Robust scoring rules

### Bounded features

Extreme z-scores use a soft-sign transform before weighting. This prevents one anomalous funding print, liquidation burst, wallet transfer or order-book imbalance from overwhelming the whole decision.

### Uncertainty shrinkage

The raw directional score is pulled back toward neutral using model confidence, calibration quality, independent evidence coverage and an additional penalty when market data is degraded. A high raw score with weak calibration therefore cannot masquerade as high conviction.

### Cost hurdle

The engine computes an all-in execution cost approximation from spread and expected slippage. The candidate edge must clear:

`minimum policy edge + cost_buffer × all-in execution cost`

This prevents a theoretically correct direction from being admitted when the trade is uneconomic after execution friction.

### Hard governors

The following can force `VETO` regardless of directional evidence:

- invalid or below-boundary data quality;
- degraded venue reliability beyond policy;
- stale evidence or failed time integrity;
- portfolio risk limit;
- drawdown governor;
- concentration limit;
- correlated-exposure limit;
- sufficiently severe and credible event-risk window.

## Macro, positioning and “whale” data

VETO should prefer public, auditable and aggregated positioning data over copying individual wallet activity. Suitable context includes regulated positioning reports, broad dollar and real-yield series, financial-condition measures, derivatives open interest/basis/funding, regulated fund-flow data where available, and cross-venue liquidity/price consensus.

Individual “whale wallet” transactions can be informative context, but they are not accepted as standalone direction because transfers can represent custody movements, collateral management, internal routing or hedges. One such observation cannot produce `ENTER` by itself.

## Production integration sequence

1. Keep the current microstructure and venue-quality engine as the fast evidence layer.
2. Poll slower macro/positioning/event collectors with independent freshness policies.
3. Persist source timestamps and normalized evidence into feature/signal observations.
4. Run public trade admission only after operational evidence is trustworthy.
5. Require the terminal to merge public admission with private portfolio/risk-policy context.
6. Log the complete admission result before paper execution: score, coverage, hard vetoes, review reasons, cost hurdle and factor contributions.
7. Keep live execution disabled until paper results, calibration and governance promotion criteria are satisfied.

## Non-goals

- guaranteed profit;
- hidden “AI confidence” without evidence;
- copying BlackRock Aladdin proprietary models;
- treating news sentiment or on-chain whale tracking as an oracle;
- optimizing a backtest until it fits historical noise.

VETO should be judged by decision quality, calibration, risk containment, explainability and out-of-sample behavior — not by how often it says `ENTER`.
