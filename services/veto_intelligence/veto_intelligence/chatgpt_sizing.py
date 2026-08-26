from __future__ import annotations

from typing import Any


def calculate_public_position_size(
    *,
    capital_usd: float,
    max_loss_usd: float | None = None,
    max_loss_pct: float | None = None,
    entry: float,
    stop: float,
    max_notional_pct: float = 25.0,
    max_leverage: float = 1.0,
    confidence: float | None = None,
    confidence_scaling: bool = False,
) -> dict[str, Any]:
    """Deterministic risk-budget sizing from explicit user inputs only.

    This public calculator intentionally does not claim portfolio-aware sizing.
    It sizes from capital, loss budget, stop distance and explicit notional/leverage caps.
    """
    if capital_usd <= 0:
        raise ValueError("capital_usd must be positive")
    if entry <= 0 or stop <= 0 or entry == stop:
        raise ValueError("entry and stop must be positive and different")
    if not (0 < max_notional_pct <= 100):
        raise ValueError("max_notional_pct must be in (0, 100]")
    if not (0 < max_leverage <= 20):
        raise ValueError("max_leverage must be in (0, 20]")
    if (max_loss_usd is None) == (max_loss_pct is None):
        raise ValueError("provide exactly one of max_loss_usd or max_loss_pct")

    if max_loss_pct is not None:
        if not (0 < max_loss_pct <= 20):
            raise ValueError("max_loss_pct must be in (0, 20]")
        risk_budget = capital_usd * max_loss_pct / 100.0
    else:
        assert max_loss_usd is not None
        if max_loss_usd <= 0:
            raise ValueError("max_loss_usd must be positive")
        risk_budget = min(max_loss_usd, capital_usd)

    stop_distance = abs(entry - stop)
    stop_distance_pct = 100.0 * stop_distance / entry
    units_by_risk = risk_budget / stop_distance
    notional_by_risk = units_by_risk * entry

    notional_cap = capital_usd * max_notional_pct / 100.0 * max_leverage
    raw_notional = min(notional_by_risk, notional_cap)

    applied_confidence_scale = 1.0
    if confidence_scaling:
        if confidence is None:
            raise ValueError("confidence is required when confidence_scaling=true")
        if not (0 <= confidence <= 1):
            raise ValueError("confidence must be between 0 and 1")
        # Conservative monotonic scale; never increases beyond the hard risk-budget size.
        applied_confidence_scale = max(0.25, min(1.0, confidence))
        raw_notional *= applied_confidence_scale

    units = raw_notional / entry
    loss_at_stop = units * stop_distance
    capital_pct = 100.0 * raw_notional / capital_usd

    binding_constraints: list[str] = []
    if abs(raw_notional - notional_by_risk) < 1e-6:
        binding_constraints.append("STOP_RISK_BUDGET")
    if abs(raw_notional - notional_cap) < 1e-6 or notional_cap < notional_by_risk:
        binding_constraints.append("NOTIONAL_CAP")
    if confidence_scaling and applied_confidence_scale < 1.0:
        binding_constraints.append("CONFIDENCE_SCALE")

    return {
        "status": "CALCULATED_FROM_USER_INPUT",
        "capital_usd": round(capital_usd, 2),
        "risk_budget_usd": round(risk_budget, 2),
        "entry": entry,
        "stop": stop,
        "stop_distance": round(stop_distance, 8),
        "stop_distance_pct": round(stop_distance_pct, 4),
        "recommended_notional_usd": round(raw_notional, 2),
        "recommended_units": round(units, 8),
        "notional_pct_of_capital": round(capital_pct, 4),
        "loss_if_stop_hit_usd": round(loss_at_stop, 2),
        "max_notional_cap_usd": round(notional_cap, 2),
        "applied_confidence_scale": round(applied_confidence_scale, 4),
        "binding_constraints": binding_constraints,
        "portfolio_scope": "UNOBSERVED_PRIVATE_STATE",
        "boundary": (
            "Public risk-budget calculator only. It does not observe current holdings, correlation, drawdown, "
            "margin, liquidation thresholds, taxes, fees, or venue-specific liquidity. It does not execute a trade."
        ),
    }
