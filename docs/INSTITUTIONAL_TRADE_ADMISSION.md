# VETO V56 — Institutional Trade Admission

## Purpose

VETO is not a price oracle and this layer is not a retail signal generator. The admission engine answers a narrower institutional question:

> Does the candidate trade have enough independent, fresh and economically positive evidence to justify exposing capital under the current portfolio and execution constraints?

The engine separates **operational readiness** from **trade admission**. A system can be operationally healthy while the correct trade decision is still `WAIT` or `VETO`.

## Decision states

- `ENTER_LONG` / `ENTER_SHORT` — the candidate clears data, risk, event, cost and evidence thresholds.
- `WAIT` — no hard failure, but evidence, confidence or net edge is insufficient.
- `VETO` — a non-negotiable data, venue, time, event or portfolio governor is breached.

`WAIT` is intentionally a first-class outcome. Missing evidence never becomes fake confidence.

## Evidence families

The admission contract is diversified across independent evidence families rather than one indicator:

1. **Market microstructure** — order-flow imbalance, microprice edge, depth imbalance, liquidation skew.
2. **Derivatives / crowding** — funding z-score, open-interest shock, basis stretch. Crowding can become contrarian when the candidate direction is already expensive.
3. **Macro regime** — broad risk impulse, dollar impulse, real-yield impulse and financial conditions. These are slower context variables, not 1-second triggers.
4. **Positioning / flows** — institutional positioning and aggregated flow impulse where trustworthy data is available.
5. **Event risk** — scheduled and geopolitical event severity × source confidence. Headlines are not treated as directional truth.
6. **Portfolio state** — risk budget, drawdown, concentration, correlated exposure and duplicate direction.
7. **Trade economics** — forecast edge must clear spread, expected slippage and an explicit policy risk premium.

Evidence coverage is calculated from the presence of these independent families. It is not a cosmetic UI score.

## Robust scoring rules

### Bounded features

Extreme z-scores use a soft-sign transform before weighting. This prevents one anomalous funding print, liquidation burst, wallet transfer or order-book imbalance from overwhelming the whole decision.

### Uncertainty shrinkage

The raw directional score is pulled back toward neutral using:

- model confidence;
- calibration quality (`1 - calibration_error`);
- independent evidence coverage;
- an additional penalty when market data is degraded.

A high raw score with weak calibration therefore cannot masquerade as high conviction.

### Cost hurdle

The engine computes an all-in execution cost approximation:

`half spread + expected slippage`

The candidate forecast edge must clear:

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

VETO should prefer public, auditable and aggregated positioning data over copying individual wallet activity. Examples of suitable institutional context include CFTC Traders in Financial Futures categories, broad dollar and real-yield series, financial-condition measures, derivatives open interest/basis/funding, ETF/regulated flow data where available, and cross-venue liquidity/price consensus.

Individual “whale wallet” transactions can be informative context, but they are not accepted as standalone direction because transfers can represent custody movements, collateral management, internal routing or hedges. The engine is designed so one such observation cannot produce `ENTER` by itself.

## Event/news contract

News and geopolitics should enter through a structured event object, not raw sentiment:

- event class;
- severity;
- source confidence;
- timestamp/freshness;
- scheduled vs unscheduled;
- affected assets/regions;
- whether the market has already repriced the event.

Until multiple-source event ingestion is implemented, the correct production behavior is to mark this evidence family missing rather than fabricate a score.

## Production integration sequence

1. Keep the current microstructure and venue-quality engine as the fast evidence layer.
2. Add slower macro/positioning/event collectors with independent freshness policies.
3. Persist normalized evidence snapshots with source timestamps.
4. Run admission only after operational readiness passes.
5. Log the complete admission result before execution: score, coverage, hard vetoes, review reasons, cost hurdle and factor contributions.
6. Keep live execution disabled until paper results, calibration and governance promotion criteria are satisfied.

## Non-goals

- guaranteed profit;
- hidden “AI confidence” without evidence;
- copying BlackRock Aladdin proprietary models;
- treating news sentiment or on-chain whale tracking as an oracle;
- optimizing a backtest until it fits historical noise.

VETO should be judged by decision quality, calibration, risk containment, explainability and out-of-sample behavior — not by how often it says `ENTER`.
