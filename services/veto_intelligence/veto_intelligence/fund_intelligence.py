from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


FUND_INTELLIGENCE_VERSION = "fund-intelligence-v1"


@dataclass(frozen=True, slots=True)
class FundPosition:
    account_id: str
    strategy_id: str
    trader_id: str | None
    instrument_id: str
    signed_notional_usd: float
    factor_exposures: Mapping[str, float]


@dataclass(frozen=True, slots=True)
class FundState:
    equity_usd: float
    positions: tuple[FundPosition, ...]
    maximum_gross_leverage: float = 4.0
    maximum_factor_exposure: float = 1.0
    maximum_single_strategy_share: float = 0.45


@dataclass(frozen=True, slots=True)
class FactorConcentration:
    factor: str
    net_exposure: float
    gross_exposure: float
    contributing_strategies: int
    contributing_accounts: int
    largest_strategy_share: float
    hidden_crowding: bool


@dataclass(frozen=True, slots=True)
class FundRiskAssessment:
    state: str
    gross_leverage: float
    factor_concentrations: tuple[FactorConcentration, ...]
    warnings: tuple[str, ...]
    hard_limits: tuple[str, ...]
    calculation_version: str = FUND_INTELLIGENCE_VERSION


def _factor_concentrations(state: FundState) -> tuple[FactorConcentration, ...]:
    if state.equity_usd <= 0:
        raise ValueError("Fund equity must be positive")
    factor_rows: dict[str, list[tuple[FundPosition, float]]] = {}
    for position in state.positions:
        for factor, loading in position.factor_exposures.items():
            exposure = position.signed_notional_usd * float(loading) / state.equity_usd
            factor_rows.setdefault(factor, []).append((position, exposure))

    output: list[FactorConcentration] = []
    for factor, rows in factor_rows.items():
        net = sum(exposure for _, exposure in rows)
        gross = sum(abs(exposure) for _, exposure in rows)
        strategies = {row.strategy_id for row, exposure in rows if abs(exposure) > 1e-9}
        accounts = {row.account_id for row, exposure in rows if abs(exposure) > 1e-9}
        strategy_abs: dict[str, float] = {}
        for position, exposure in rows:
            strategy_abs[position.strategy_id] = strategy_abs.get(position.strategy_id, 0.0) + abs(exposure)
        largest_share = max(strategy_abs.values(), default=0.0) / gross if gross > 0 else 0.0
        # Hidden crowding means the same factor is being accumulated by several
        # independently labelled strategies/accounts, so instrument-level views
        # can materially understate the shared bet.
        hidden = gross >= 0.50 and len(strategies) >= 2 and len(accounts) >= 2
        output.append(FactorConcentration(
            factor=factor,
            net_exposure=round(net, 4),
            gross_exposure=round(gross, 4),
            contributing_strategies=len(strategies),
            contributing_accounts=len(accounts),
            largest_strategy_share=round(largest_share, 4),
            hidden_crowding=hidden,
        ))
    return tuple(sorted(output, key=lambda row: row.gross_exposure, reverse=True))


def assess_fund_risk(state: FundState) -> FundRiskAssessment:
    if state.equity_usd <= 0:
        raise ValueError("Fund equity must be positive")
    gross_leverage = sum(abs(row.signed_notional_usd) for row in state.positions) / state.equity_usd
    concentrations = _factor_concentrations(state)
    warnings: list[str] = []
    hard: list[str] = []

    if gross_leverage > state.maximum_gross_leverage:
        hard.append("FUND_GROSS_LEVERAGE_LIMIT")
    for row in concentrations:
        if abs(row.net_exposure) > state.maximum_factor_exposure:
            hard.append(f"FACTOR_LIMIT:{row.factor}")
        if row.hidden_crowding:
            warnings.append(f"HIDDEN_FACTOR_CROWDING:{row.factor}")
        if row.largest_strategy_share > state.maximum_single_strategy_share and row.gross_exposure >= 0.35:
            warnings.append(f"STRATEGY_DOMINANCE:{row.factor}")

    state_name = "VETO" if hard else "WATCH" if warnings else "CLEAR"
    return FundRiskAssessment(
        state=state_name,
        gross_leverage=round(gross_leverage, 4),
        factor_concentrations=concentrations,
        warnings=tuple(sorted(set(warnings))),
        hard_limits=tuple(sorted(set(hard))),
    )


def assess_proposed_fund_impact(
    state: FundState,
    *,
    account_id: str,
    strategy_id: str,
    trader_id: str | None,
    instrument_id: str,
    signed_notional_usd: float,
    factor_exposures: Mapping[str, float],
) -> FundRiskAssessment:
    proposal = FundPosition(
        account_id=account_id,
        strategy_id=strategy_id,
        trader_id=trader_id,
        instrument_id=instrument_id,
        signed_notional_usd=signed_notional_usd,
        factor_exposures=factor_exposures,
    )
    return assess_fund_risk(FundState(
        equity_usd=state.equity_usd,
        positions=(*state.positions, proposal),
        maximum_gross_leverage=state.maximum_gross_leverage,
        maximum_factor_exposure=state.maximum_factor_exposure,
        maximum_single_strategy_share=state.maximum_single_strategy_share,
    ))
