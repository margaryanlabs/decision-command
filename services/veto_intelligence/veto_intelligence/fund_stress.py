from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


FUND_STRESS_VERSION = "fund-stress-contagion-v1"


@dataclass(slots=True, frozen=True)
class StressPosition:
    account_id: str
    strategy_id: str
    instrument_id: str
    signed_notional_usd: float
    factor_exposures: Mapping[str, float]
    liquidity_haircut: float = 0.0
    margin_multiplier: float = 1.0


@dataclass(slots=True, frozen=True)
class StressScenario:
    scenario_id: str
    factor_shocks: Mapping[str, float]
    liquidity_shock: float = 0.0
    margin_shock: float = 0.0


@dataclass(slots=True, frozen=True)
class PositionStress:
    instrument_id: str
    pnl_usd: float
    pnl_pct_equity: float
    dominant_factor: str | None
    liquidity_loss_usd: float
    margin_pressure_usd: float


@dataclass(slots=True, frozen=True)
class FundStressResult:
    scenario_id: str
    total_pnl_usd: float
    loss_pct_equity: float
    liquidity_loss_usd: float
    margin_pressure_usd: float
    stressed_gross_leverage: float
    state: str
    top_loss_positions: tuple[PositionStress, ...]
    contagion_paths: tuple[str, ...]
    version: str = FUND_STRESS_VERSION


def run_fund_stress(
    equity_usd: float,
    positions: tuple[StressPosition, ...],
    scenario: StressScenario,
    *,
    watch_loss_pct: float = 5.0,
    veto_loss_pct: float = 10.0,
) -> FundStressResult:
    if equity_usd <= 0:
        raise ValueError("Fund equity must be positive")

    stressed: list[PositionStress] = []
    total_pnl = 0.0
    total_liquidity = 0.0
    total_margin = 0.0
    gross = sum(abs(p.signed_notional_usd) for p in positions)

    for p in positions:
        factor_impacts = {
            factor: p.signed_notional_usd * float(loading) * float(scenario.factor_shocks.get(factor, 0.0))
            for factor, loading in p.factor_exposures.items()
        }
        pnl = sum(factor_impacts.values())
        dominant = None
        if factor_impacts:
            dominant = max(factor_impacts, key=lambda k: abs(factor_impacts[k]))
        liquidity_loss = abs(p.signed_notional_usd) * max(0.0, p.liquidity_haircut + scenario.liquidity_shock)
        margin_pressure = abs(p.signed_notional_usd) * max(0.0, scenario.margin_shock) * max(1.0, p.margin_multiplier)
        pnl -= liquidity_loss
        total_pnl += pnl
        total_liquidity += liquidity_loss
        total_margin += margin_pressure
        stressed.append(PositionStress(
            instrument_id=p.instrument_id,
            pnl_usd=round(pnl, 2),
            pnl_pct_equity=round(100.0 * pnl / equity_usd, 3),
            dominant_factor=dominant,
            liquidity_loss_usd=round(liquidity_loss, 2),
            margin_pressure_usd=round(margin_pressure, 2),
        ))

    loss_pct = max(0.0, -100.0 * total_pnl / equity_usd)
    stressed_equity = max(1.0, equity_usd + total_pnl)
    stressed_gross = gross / stressed_equity
    state = "CLEAR"
    if loss_pct >= veto_loss_pct or total_margin / equity_usd >= 0.20:
        state = "VETO"
    elif loss_pct >= watch_loss_pct or total_margin / equity_usd >= 0.10:
        state = "WATCH"

    losers = tuple(sorted(stressed, key=lambda x: x.pnl_usd)[:5])
    paths: list[str] = []
    factors_to_positions: dict[str, list[str]] = {}
    for row in stressed:
        if row.dominant_factor:
            factors_to_positions.setdefault(row.dominant_factor, []).append(row.instrument_id)
    for factor, instruments in factors_to_positions.items():
        if len(instruments) >= 2 and scenario.factor_shocks.get(factor, 0.0) != 0:
            paths.append(f"{factor} shock propagates across {', '.join(sorted(set(instruments)))}")
    if total_liquidity > 0:
        paths.append("Liquidity shock amplifies losses through execution haircuts.")
    if total_margin > 0:
        paths.append("Margin shock increases forced-deleveraging pressure.")

    return FundStressResult(
        scenario_id=scenario.scenario_id,
        total_pnl_usd=round(total_pnl, 2),
        loss_pct_equity=round(loss_pct, 3),
        liquidity_loss_usd=round(total_liquidity, 2),
        margin_pressure_usd=round(total_margin, 2),
        stressed_gross_leverage=round(stressed_gross, 4),
        state=state,
        top_loss_positions=losers,
        contagion_paths=tuple(paths),
    )
