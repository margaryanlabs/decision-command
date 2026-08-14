from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .execution_costs import CostAssumptions, expected_trade_economics
from .paper_runner import PaperCandidate, evaluate_paper_candidate

Mode = Literal["SCALP","INTRADAY"]

@dataclass(frozen=True)
class ShadowSignal:
    symbol: str
    side: Literal["BUY","SELL"]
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


def evaluate_shadow_signal(signal: ShadowSignal, *, min_net_edge_bps: Decimal = Decimal("4"), min_rr: Decimal = Decimal("1.5")) -> ShadowDecision:
    candidate=PaperCandidate(
        symbol=signal.symbol,
        side=signal.side,
        entry=signal.entry,
        stop=signal.stop,
        target=signal.target,
        confidence=signal.confidence,
        expected_move_bps=signal.expected_move_bps,
        notional_usd=signal.notional_usd,
        leverage=signal.leverage,
    )
    assumptions=CostAssumptions(
        spread_bps=signal.spread_bps,
        slippage_bps=signal.slippage_bps,
        maker_fee_bps=signal.maker_fee_bps,
        taker_fee_bps=signal.taker_fee_bps,
        funding_bps=signal.funding_bps,
    )
    verdict=evaluate_paper_candidate(candidate, assumptions=assumptions, min_net_edge_bps=min_net_edge_bps, min_rr=min_rr)
    economics=expected_trade_economics(expected_move_bps=signal.expected_move_bps, assumptions=assumptions)
    return ShadowDecision(verdict.admitted, verdict.reason, economics.net_expected_bps, verdict.risk_reward)
