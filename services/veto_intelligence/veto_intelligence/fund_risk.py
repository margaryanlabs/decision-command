from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


FUND_RISK_VERSION = "fund-hidden-concentration-v1"


@dataclass(slots=True, frozen=True)
class FundPosition:
    account_id: str
    strategy_id: str
    instrument_id: str
    signed_notional_usd: float
    factor_exposures: Mapping[str, float]


@dataclass(slots=True, frozen=True)
class FundRiskAssessment:
    state: str
    gross_leverage: float
    factor_exposures: dict[str, float]
    crowded_factors: tuple[str, ...]
    hidden_concentration: bool
    warnings: tuple[str, ...]
    version: str = FUND_RISK_VERSION


def assess_fund_risk(
    equity_usd: float,
    positions: tuple[FundPosition, ...],
    *,
    watch_factor_abs: float = 0.65,
    veto_factor_abs: float = 1.0,
    crowding_accounts: int = 2,
) -> FundRiskAssessment:
    if equity_usd <= 0:
        raise ValueError("Fund equity must be positive")

    gross = sum(abs(p.signed_notional_usd) for p in positions) / equity_usd
    factor_totals: dict[str, float] = {}
    factor_accounts: dict[str, set[str]] = {}
    factor_strategies: dict[str, set[str]] = {}
    for p in positions:
        for factor, loading in p.factor_exposures.items():
            contribution = p.signed_notional_usd * float(loading) / equity_usd
            factor_totals[factor] = factor_totals.get(factor, 0.0) + contribution
            if abs(contribution) >= 0.05:
                factor_accounts.setdefault(factor, set()).add(p.account_id)
                factor_strategies.setdefault(factor, set()).add(p.strategy_id)

    crowded = tuple(sorted(
        factor for factor in factor_totals
        if len(factor_accounts.get(factor, set())) >= crowding_accounts
        and len(factor_strategies.get(factor, set())) >= 2
    ))
    warnings: list[str] = []
    state = "CLEAR"
    for factor, exposure in sorted(factor_totals.items()):
        if abs(exposure) >= veto_factor_abs:
            state = "VETO"
            warnings.append(f"{factor} aggregate exposure {exposure:.2f}x equity exceeds veto threshold.")
        elif abs(exposure) >= watch_factor_abs and state != "VETO":
            state = "WATCH"
            warnings.append(f"{factor} aggregate exposure {exposure:.2f}x equity exceeds watch threshold.")
        if factor in crowded:
            warnings.append(
                f"{factor} is shared across {len(factor_accounts[factor])} accounts and "
                f"{len(factor_strategies[factor])} strategies; apparent diversification may be false."
            )
            if state == "CLEAR":
                state = "WATCH"

    hidden = bool(crowded) and any(abs(factor_totals[f]) >= watch_factor_abs for f in crowded)
    return FundRiskAssessment(
        state=state,
        gross_leverage=round(gross, 4),
        factor_exposures={k: round(v, 4) for k, v in factor_totals.items()},
        crowded_factors=crowded,
        hidden_concentration=hidden,
        warnings=tuple(warnings),
    )
