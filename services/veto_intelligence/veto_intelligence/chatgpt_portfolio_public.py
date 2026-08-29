from __future__ import annotations

from typing import Any

from .portfolio_risk import PortfolioPosition, PortfolioState, assess_portfolio_impact


def _finite_number(value: Any, name: str) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name} must be numeric") from exc
    if result != result or result in (float("inf"), float("-inf")):
        raise ValueError(f"{name} must be finite")
    return result


def _factor_map(raw: Any, *, name: str) -> dict[str, float]:
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise ValueError(f"{name} must be an object of factor -> loading")
    result: dict[str, float] = {}
    for key, value in raw.items():
        factor = str(key).strip()
        if not factor or len(factor) > 64:
            raise ValueError(f"{name} contains an invalid factor name")
        loading = _finite_number(value, f"{name}.{factor}")
        if abs(loading) > 10:
            raise ValueError(f"{name}.{factor} loading is outside the supported range")
        result[factor] = loading
    return result


def analyze_explicit_portfolio_impact(
    *,
    account_equity_usd: float,
    positions: list[dict[str, Any]],
    proposed_asset: str,
    proposed_signed_notional_usd: float,
    proposed_factor_exposures: dict[str, Any] | None = None,
    maximum_gross_leverage: float = 1.5,
    maximum_asset_concentration: float = 0.35,
) -> dict[str, Any]:
    """Assess incremental portfolio risk using only values supplied in this request.

    This is deliberately not an authenticated private-account tool. It does not fetch,
    persist, infer, or remember balances/positions and must not be presented as connected
    portfolio state.
    """
    equity = _finite_number(account_equity_usd, "account_equity_usd")
    if equity <= 0:
        raise ValueError("account_equity_usd must be positive")
    if not isinstance(positions, list) or len(positions) > 200:
        raise ValueError("positions must be a list with at most 200 rows")

    max_gross = _finite_number(maximum_gross_leverage, "maximum_gross_leverage")
    max_concentration = _finite_number(maximum_asset_concentration, "maximum_asset_concentration")
    if not 0 < max_gross <= 20:
        raise ValueError("maximum_gross_leverage must be within (0, 20]")
    if not 0 < max_concentration <= 2:
        raise ValueError("maximum_asset_concentration must be within (0, 2]")

    parsed: list[PortfolioPosition] = []
    for index, row in enumerate(positions):
        if not isinstance(row, dict):
            raise ValueError(f"positions[{index}] must be an object")
        instrument = str(row.get("instrument_id") or "").strip().upper()
        asset = str(row.get("asset") or instrument).strip().upper()
        if not instrument or len(instrument) > 64 or not asset or len(asset) > 64:
            raise ValueError(f"positions[{index}] requires valid instrument_id and asset")
        signed_notional = _finite_number(row.get("signed_notional_usd"), f"positions[{index}].signed_notional_usd")
        if abs(signed_notional) > equity * 100:
            raise ValueError(f"positions[{index}] signed notional is outside the supported range")
        parsed.append(
            PortfolioPosition(
                instrument_id=instrument,
                asset=asset,
                signed_notional_usd=signed_notional,
                factor_exposures=_factor_map(row.get("factor_exposures"), name=f"positions[{index}].factor_exposures"),
            )
        )

    asset = str(proposed_asset or "").strip().upper()
    if not asset or len(asset) > 64:
        raise ValueError("proposed_asset is required")
    proposed_notional = _finite_number(proposed_signed_notional_usd, "proposed_signed_notional_usd")
    if proposed_notional == 0:
        raise ValueError("proposed_signed_notional_usd must be non-zero")
    if abs(proposed_notional) > equity * 100:
        raise ValueError("proposed_signed_notional_usd is outside the supported range")

    portfolio = PortfolioState(
        account_equity_usd=equity,
        positions=tuple(parsed),
        maximum_gross_leverage=max_gross,
        maximum_asset_concentration=max_concentration,
    )
    impact = assess_portfolio_impact(
        portfolio,
        asset=asset,
        signed_notional_usd=proposed_notional,
        factor_exposures=_factor_map(proposed_factor_exposures, name="proposed_factor_exposures"),
    )

    if impact.limit_breached:
        posture = "PORTFOLIO_VETO"
    elif impact.warnings:
        posture = "PORTFOLIO_CAUTION"
    else:
        posture = "PORTFOLIO_WITHIN_LIMITS"

    return {
        "status": "CALCULATED_FROM_USER_INPUT",
        "posture": posture,
        "portfolio_scope": "EXPLICIT_EPHEMERAL_INPUT_ONLY",
        "input_summary": {
            "account_equity_usd": round(equity, 2),
            "position_count": len(parsed),
            "proposed_asset": asset,
            "proposed_signed_notional_usd": round(proposed_notional, 2),
            "maximum_gross_leverage": max_gross,
            "maximum_asset_concentration": max_concentration,
        },
        "impact": {
            "gross_leverage_before": impact.gross_leverage_before,
            "gross_leverage_after": impact.gross_leverage_after,
            "asset_concentration_after": impact.asset_concentration_after,
            "incremental_factor_exposure": impact.incremental_factor_exposure,
            "limit_breached": impact.limit_breached,
            "warnings": list(impact.warnings),
            "calculation_version": impact.calculation_version,
        },
        "boundary": (
            "Uses only portfolio values explicitly supplied in this request. VETO did not connect to, "
            "fetch, persist, or infer any private account state, and no trade is executed."
        ),
    }
