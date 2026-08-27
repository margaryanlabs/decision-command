from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


CAPITAL_ALLOCATION_VERSION = "capital-allocation-v1"


@dataclass(slots=True, frozen=True)
class AllocationContext:
    equity_usd: float
    current_gross_notional_usd: float
    maximum_gross_leverage: float
    current_factor_exposures: Mapping[str, float]
    maximum_factor_abs: float
    proposed_factor_exposures: Mapping[str, float]
    stress_loss_budget_pct: float
    proposed_stress_loss_pct_per_1x_equity: float
    execution_capacity_usd: float
    personal_risk_state: str = "INSUFFICIENT_HISTORY"
    personal_risk_confidence: float = 0.0


@dataclass(slots=True, frozen=True)
class CapitalAllocation:
    state: str
    maximum_notional_usd: float
    maximum_notional_pct_equity: float
    binding_constraint: str
    constraint_limits_usd: dict[str, float]
    reasons: tuple[str, ...]
    version: str = CAPITAL_ALLOCATION_VERSION


def _personal_multiplier(state: str, confidence: float) -> float:
    state = state.upper()
    confidence = max(0.0, min(1.0, confidence))
    if state == "VETO" and confidence >= 0.60:
        return 0.0
    if state == "WAIT" and confidence >= 0.45:
        return 0.50
    return 1.0


def allocate_capital(ctx: AllocationContext) -> CapitalAllocation:
    if ctx.equity_usd <= 0:
        raise ValueError("Equity must be positive")
    if ctx.maximum_gross_leverage <= 0:
        raise ValueError("Maximum gross leverage must be positive")
    if ctx.maximum_factor_abs <= 0:
        raise ValueError("Maximum factor exposure must be positive")

    reasons: list[str] = []
    max_gross_usd = ctx.equity_usd * ctx.maximum_gross_leverage
    gross_capacity = max(0.0, max_gross_usd - max(0.0, ctx.current_gross_notional_usd))

    factor_capacity = float("inf")
    factor_binding = None
    for factor, loading in ctx.proposed_factor_exposures.items():
        loading = float(loading)
        if abs(loading) < 1e-12:
            continue
        existing = float(ctx.current_factor_exposures.get(factor, 0.0))
        direction = 1.0 if loading > 0 else -1.0
        headroom = ctx.maximum_factor_abs - direction * existing
        capacity = max(0.0, headroom * ctx.equity_usd / abs(loading))
        if capacity < factor_capacity:
            factor_capacity = capacity
            factor_binding = factor
    if factor_capacity == float("inf"):
        factor_capacity = gross_capacity

    stress_rate = max(0.0, float(ctx.proposed_stress_loss_pct_per_1x_equity))
    if stress_rate <= 1e-12:
        stress_capacity = gross_capacity
    else:
        stress_capacity = max(0.0, ctx.equity_usd * ctx.stress_loss_budget_pct / stress_rate)

    execution_capacity = max(0.0, float(ctx.execution_capacity_usd))
    base_limits = {
        "GROSS_LEVERAGE": gross_capacity,
        "FACTOR_CONCENTRATION": factor_capacity,
        "STRESS_LOSS_BUDGET": stress_capacity,
        "EXECUTION_CAPACITY": execution_capacity,
    }
    binding = min(base_limits, key=base_limits.get)
    base = base_limits[binding]

    personal_multiplier = _personal_multiplier(ctx.personal_risk_state, ctx.personal_risk_confidence)
    personal_limit = base * personal_multiplier
    limits = dict(base_limits)
    limits["PERSONAL_EDGE"] = personal_limit
    if personal_multiplier < 1.0:
        binding = "PERSONAL_EDGE"
        base = personal_limit
        reasons.append(f"Personal risk state {ctx.personal_risk_state.upper()} reduced allocation capacity.")

    if factor_binding and factor_capacity <= gross_capacity:
        reasons.append(f"Factor headroom is constrained by {factor_binding}.")
    if stress_capacity <= min(gross_capacity, factor_capacity):
        reasons.append("Stress-loss budget constrains proposed position size.")
    if execution_capacity <= min(gross_capacity, factor_capacity, stress_capacity):
        reasons.append("Execution/liquidity capacity constrains proposed position size.")

    maximum = max(0.0, min(limits.values()))
    state = "VETO" if maximum <= 0.0 else "REDUCE" if maximum < 0.05 * ctx.equity_usd else "ALLOW"
    return CapitalAllocation(
        state=state,
        maximum_notional_usd=round(maximum, 2),
        maximum_notional_pct_equity=round(100.0 * maximum / ctx.equity_usd, 3),
        binding_constraint=binding,
        constraint_limits_usd={k: round(v, 2) for k, v in limits.items()},
        reasons=tuple(reasons),
    )
