from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

UnwindAction = Literal["HOLD", "REDUCE", "EXIT"]


@dataclass(frozen=True)
class UnwindPosition:
    exchange: str
    symbol: str
    side: str
    notional_usd: Decimal
    liquidation_distance_fraction: Decimal | None
    liquidity_score: Decimal
    marginal_risk_fraction: Decimal
    expected_exit_slippage_bps: Decimal
    unrealized_pnl_usd: Decimal = Decimal("0")


@dataclass(frozen=True)
class UnwindInstruction:
    exchange: str
    symbol: str
    action: UnwindAction
    reduce_notional_usd: Decimal
    reduce_fraction: Decimal
    priority_score: Decimal
    reason: str


@dataclass(frozen=True)
class UnwindPlan:
    target_reduction_usd: Decimal
    planned_reduction_usd: Decimal
    remaining_gross_usd: Decimal
    resulting_effective_leverage: Decimal
    complete: bool
    instructions: tuple[UnwindInstruction, ...]


def _priority(position: UnwindPosition) -> Decimal:
    liq = position.liquidation_distance_fraction
    liq_danger = Decimal("2") if liq is None else Decimal("1") / max(liq, Decimal("0.0025"))
    liquidity_penalty = Decimal("1") / max(position.liquidity_score, Decimal("0.05"))
    slippage_penalty = position.expected_exit_slippage_bps / Decimal("100")
    loss_pressure = max(Decimal("0"), -position.unrealized_pnl_usd) / max(position.notional_usd, Decimal("1"))
    return (
        liq_danger * Decimal("0.50")
        + position.marginal_risk_fraction * Decimal("100") * Decimal("0.25")
        + liquidity_penalty * Decimal("0.15")
        + slippage_penalty * Decimal("0.05")
        + loss_pressure * Decimal("100") * Decimal("0.05")
    )


def build_unwind_plan(
    *,
    equity_usd: Decimal,
    positions: Sequence[UnwindPosition],
    target_effective_leverage: Decimal = Decimal("1.20"),
    emergency: bool = False,
) -> UnwindPlan:
    """Build a deterministic minimal-deleveraging plan.

    The objective is not to maximize realized PnL. It is to remove enough gross risk
    to return the global portfolio to a safer leverage zone while prioritizing the
    positions most likely to create a liquidation cascade. Emergency mode permits full
    exits; normal mode prefers staged reductions and preserves optionality.
    """
    if equity_usd <= 0:
        raise ValueError("equity_usd must be positive")
    gross = sum((abs(p.notional_usd) for p in positions), Decimal("0"))
    target_gross = max(Decimal("0"), equity_usd * max(target_effective_leverage, Decimal("0")))
    required = max(Decimal("0"), gross - target_gross)
    if required == 0:
        return UnwindPlan(Decimal("0"), Decimal("0"), gross, gross / equity_usd, True, ())

    ranked = sorted(positions, key=_priority, reverse=True)
    remaining = required
    instructions: list[UnwindInstruction] = []
    for p in ranked:
        if remaining <= 0:
            break
        if p.notional_usd <= 0:
            continue
        max_fraction = Decimal("1") if emergency else Decimal("0.50")
        max_reduce = p.notional_usd * max_fraction
        reduce_amt = min(max_reduce, remaining)
        if reduce_amt <= 0:
            continue
        fraction = min(Decimal("1"), reduce_amt / p.notional_usd)
        action: UnwindAction = "EXIT" if fraction >= Decimal("0.999") else "REDUCE"
        liq_txt = "unknown" if p.liquidation_distance_fraction is None else f"{p.liquidation_distance_fraction:.4f}"
        instructions.append(
            UnwindInstruction(
                exchange=p.exchange,
                symbol=p.symbol,
                action=action,
                reduce_notional_usd=reduce_amt,
                reduce_fraction=fraction,
                priority_score=_priority(p),
                reason=f"Deleverage cascade risk; liquidation_distance={liq_txt}, marginal_risk={p.marginal_risk_fraction}",
            )
        )
        remaining -= reduce_amt

    planned = required - max(Decimal("0"), remaining)
    new_gross = max(Decimal("0"), gross - planned)
    return UnwindPlan(
        target_reduction_usd=required,
        planned_reduction_usd=planned,
        remaining_gross_usd=new_gross,
        resulting_effective_leverage=new_gross / equity_usd,
        complete=remaining <= 0,
        instructions=tuple(instructions),
    )
