from __future__ import annotations

from dataclasses import dataclass

from .admission import AdmissionResult
from .bot_control import BotMode
from .capital_allocation import CapitalAllocation
from .derivatives_policy import load_derivatives_policy, validate_requested_leverage
from .execution_router import ExecutionPlan, ExecutionSlice


ALGORITHMIC_BOT_VERSION = "algorithmic-bot-v2-derivatives"


@dataclass(frozen=True, slots=True)
class StrategyContract:
    stop_distance_bps: float
    target_r_multiple: float
    leverage: float = 1.0
    maximum_notional_usd: float = 1_000.0
    minimum_admission_score: float = 64.0
    minimum_confidence: float = 0.55

    def __post_init__(self) -> None:
        if self.stop_distance_bps <= 0:
            raise ValueError("stop_distance_bps must be positive")
        if self.target_r_multiple <= 0:
            raise ValueError("target_r_multiple must be positive")
        if self.leverage < 1:
            raise ValueError("leverage must be at least 1x")
        if self.maximum_notional_usd <= 0:
            raise ValueError("maximum_notional_usd must be positive")
        if not 0 <= self.minimum_admission_score <= 100:
            raise ValueError("minimum_admission_score must be between 0 and 100")
        if not 0 <= self.minimum_confidence <= 1:
            raise ValueError("minimum_confidence must be between 0 and 1")


@dataclass(frozen=True, slots=True)
class AlgorithmicOrderPlan:
    state: str
    mode: BotMode
    side: str | None
    entry: float | None
    stop: float | None
    target: float | None
    notional_usd: float
    leverage: float
    route_slices: tuple[ExecutionSlice, ...]
    reasons: tuple[str, ...]
    version: str = ALGORITHMIC_BOT_VERSION

    @property
    def paper_executable(self) -> bool:
        return self.state == "READY" and self.mode in {
            BotMode.ALGORITHMIC_PAPER,
            BotMode.EXECUTION_AGENT,
        }


def _direction(admission: AdmissionResult) -> tuple[str | None, float]:
    if admission.decision == "ENTER_LONG":
        return "BUY", 1.0
    if admission.decision == "ENTER_SHORT":
        return "SELL", -1.0
    return None, 0.0


def _effective_leverage(strategy: StrategyContract) -> tuple[float, tuple[str, ...]]:
    """Resolve legacy 1x contracts through the server derivatives policy.

    Before V169 the autonomy runner always constructed StrategyContract(leverage=1).
    Treat that legacy 1x value as "server managed" so deployment policy can select
    3x/5x defaults. Any explicit non-1x strategy request remains explicit, but is
    still subject to the server maximum and liquidation-buffer floor.
    """
    policy = load_derivatives_policy()
    requested = policy.target_leverage if strategy.leverage == 1.0 else strategy.leverage
    valid, reasons, _ = validate_requested_leverage(leverage=requested, policy=policy)
    return requested, () if valid else reasons


def plan_algorithmic_order(
    *,
    mode: BotMode,
    admission: AdmissionResult,
    allocation: CapitalAllocation,
    execution: ExecutionPlan,
    reference_price: float,
    strategy: StrategyContract,
) -> AlgorithmicOrderPlan:
    """Compose existing VETO engines into a deterministic derivatives-aware paper plan."""
    effective_leverage, leverage_reasons = _effective_leverage(strategy)

    if mode not in {BotMode.ALGORITHMIC_PAPER, BotMode.EXECUTION_AGENT}:
        return AlgorithmicOrderPlan(
            "BLOCKED", mode, None, None, None, None, 0.0, effective_leverage, (),
            ("selected bot mode has no paper order authority",),
        )

    reasons: list[str] = list(leverage_reasons)
    side, direction = _direction(admission)
    if side is None:
        reasons.append(f"trade admission state is {admission.decision}")
    if admission.hard_vetoes:
        reasons.extend(f"admission veto: {reason}" for reason in admission.hard_vetoes)
    if admission.score < strategy.minimum_admission_score:
        reasons.append("admission score is below strategy contract")
    if admission.confidence < strategy.minimum_confidence:
        reasons.append("admission confidence is below strategy contract")
    if allocation.state == "VETO" or allocation.maximum_notional_usd <= 0:
        reasons.append("capital allocation vetoed the trade")
    if execution.state != "ROUTE":
        reasons.extend(execution.reasons or (f"execution route state is {execution.state}",))
    if reference_price <= 0:
        reasons.append("reference price is unavailable")

    maximum_notional = max(
        0.0,
        min(
            strategy.maximum_notional_usd,
            allocation.maximum_notional_usd,
            execution.routable_notional_usd,
        ),
    )
    if maximum_notional <= 0:
        reasons.append("no positive notional survives allocation and routing limits")

    if reasons or side is None:
        return AlgorithmicOrderPlan(
            "WAIT", mode, side, reference_price if reference_price > 0 else None,
            None, None, 0.0, effective_leverage, (), tuple(dict.fromkeys(reasons)),
        )

    stop_fraction = strategy.stop_distance_bps / 10_000
    stop = reference_price * (1 - direction * stop_fraction)
    target = reference_price * (1 + direction * stop_fraction * strategy.target_r_multiple)

    remaining = maximum_notional
    slices: list[ExecutionSlice] = []
    for item in execution.slices:
        if remaining <= 0:
            break
        take = min(remaining, item.notional_usd)
        if take <= 0:
            continue
        slices.append(ExecutionSlice(item.venue, round(take, 2), item.estimated_cost_bps, item.confidence))
        remaining -= take
    routed = maximum_notional - max(0.0, remaining)
    if routed < maximum_notional * 0.99:
        return AlgorithmicOrderPlan(
            "WAIT", mode, side, reference_price, None, None, 0.0, effective_leverage, tuple(slices),
            ("execution slices no longer cover the approved bot notional",),
        )

    return AlgorithmicOrderPlan(
        "READY",
        mode,
        side,
        round(reference_price, 8),
        round(stop, 8),
        round(target, 8),
        round(maximum_notional, 2),
        effective_leverage,
        tuple(slices),
        (),
    )
