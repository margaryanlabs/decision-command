from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

from .fund_intelligence import FundRiskAssessment, FundState, assess_fund_risk, assess_proposed_fund_impact


FUND_PREFLIGHT_VERSION = "fund-preflight-v1"


@dataclass(frozen=True, slots=True)
class FundPreflightDecision:
    state: str
    before_state: str
    after_state: str
    warnings: tuple[str, ...]
    hard_limits: tuple[str, ...]
    downgrade_only: bool = True
    calculation_version: str = FUND_PREFLIGHT_VERSION


def evaluate_fund_preflight(
    state: FundState,
    *,
    account_id: str,
    strategy_id: str,
    trader_id: str | None,
    instrument_id: str,
    signed_notional_usd: float,
    factor_exposures: Mapping[str,float],
) -> FundPreflightDecision:
    before=assess_fund_risk(state)
    after=assess_proposed_fund_impact(
        state,account_id=account_id,strategy_id=strategy_id,trader_id=trader_id,
        instrument_id=instrument_id,signed_notional_usd=signed_notional_usd,
        factor_exposures=factor_exposures,
    )
    if after.state == "VETO":
        state_name="VETO"
    elif after.state == "WATCH" and before.state == "CLEAR":
        state_name="WAIT"
    else:
        state_name="CLEAR"
    return FundPreflightDecision(
        state=state_name,before_state=before.state,after_state=after.state,
        warnings=after.warnings,hard_limits=after.hard_limits,
    )


def apply_fund_preflight_to_decision(base_state: str, preflight: FundPreflightDecision) -> str:
    """Downgrade-only bridge. Fund intelligence can never manufacture ENTER."""
    base=base_state.upper()
    if base != "ENTER":
        return base
    if preflight.state == "VETO":
        return "VETO"
    if preflight.state == "WAIT":
        return "WAIT"
    return base
