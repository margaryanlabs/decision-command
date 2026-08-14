from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .paper_runner import PaperSignal, admit_paper_signal

Mode = Literal["SCALP", "INTRADAY"]


@dataclass(frozen=True)
class ShadowSignal:
    symbol: str
    side: Literal["BUY", "SELL"]
    mode: Mode
    entry: Decimal
    stop: Decimal
    target: Decimal
    confidence: Decimal
    expected_move_bps: Decimal
    notional_usd: Decimal
    leverage: int
    spread_bps: Decimal
    slippage_bps: Decimal
    maker_fee_bps: Decimal
    taker_fee_bps: Decimal
    funding_bps: Decimal = Decimal("0")


@dataclass(frozen=True)
class ShadowDecision:
    admitted: bool
    reason: str
    net_expected_bps: Decimal
    risk_reward: Decimal


def evaluate_shadow_signal(
    signal: ShadowSignal,
    *,
    min_net_edge_bps: Decimal = Decimal("4"),
    min_rr: Decimal = Decimal("1.5"),
) -> ShadowDecision:
    """Evaluate shadow trades through the exact same cost/geometry gate as paper.

    Confidence, notional and leverage are retained on ShadowSignal for downstream
    sizing/promotion analytics; admission itself remains deterministic and based on
    trade geometry plus expected net edge after execution costs.
    """

    quantity = Decimal("0")
    if signal.entry > 0 and signal.notional_usd > 0:
        quantity = signal.notional_usd / signal.entry
    if quantity <= 0:
        return ShadowDecision(False, "invalid shadow notional or entry", Decimal("0"), Decimal("0"))

    verdict = admit_paper_signal(
        PaperSignal(
            symbol=signal.symbol,
            side=signal.side,
            entry_price=signal.entry,
            stop_price=signal.stop,
            take_profit_price=signal.target,
            quantity=quantity,
            expected_move_bps=signal.expected_move_bps,
            spread_bps=signal.spread_bps,
            slippage_bps=signal.slippage_bps,
            funding_bps=signal.funding_bps,
            maker_fee_bps=signal.maker_fee_bps,
            taker_fee_bps=signal.taker_fee_bps,
        ),
        min_net_edge_bps=min_net_edge_bps,
        min_rr=min_rr,
    )
    return ShadowDecision(
        admitted=verdict.allowed,
        reason=verdict.reason,
        net_expected_bps=verdict.net_edge_bps,
        risk_reward=verdict.risk_reward,
    )
