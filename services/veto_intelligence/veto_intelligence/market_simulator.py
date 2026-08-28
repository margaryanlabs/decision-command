from __future__ import annotations

from dataclasses import dataclass

from .execution_router import ExecutionPlan


MARKET_SIMULATOR_VERSION = "market-simulator-v2"


@dataclass(frozen=True, slots=True)
class StressScenario:
    name: str
    spread_multiplier: float = 1.0
    liquidity_multiplier: float = 1.0
    adverse_gap_bps: float = 0.0
    latency_cost_bps: float = 0.0
    unavailable_venues: tuple[str, ...] = ()
    hard_gate: bool = True

    def __post_init__(self) -> None:
        if self.spread_multiplier < 1.0:
            raise ValueError("spread_multiplier cannot improve the market in a stress scenario")
        if not 0.0 <= self.liquidity_multiplier <= 1.0:
            raise ValueError("liquidity_multiplier must be between 0 and 1")
        if self.adverse_gap_bps < 0 or self.latency_cost_bps < 0:
            raise ValueError("stress costs cannot be negative")


@dataclass(frozen=True, slots=True)
class StressResult:
    scenario: str
    state: str
    stressed_routable_notional_usd: float
    stressed_fill_ratio: float
    stressed_cost_bps: float | None
    net_edge_after_stress_bps: float | None
    reasons: tuple[str, ...]
    hard_gate: bool
    version: str = MARKET_SIMULATOR_VERSION


DEFAULT_STRESS_BOOK: tuple[StressScenario, ...] = (
    StressScenario("SPREAD_X3", spread_multiplier=3.0),
    StressScenario("LIQUIDITY_MINUS_60", liquidity_multiplier=0.40),
    StressScenario("VENUE_OUTAGE", liquidity_multiplier=0.65),
    StressScenario("ADVERSE_GAP_100BPS", adverse_gap_bps=100.0, hard_gate=False),
    StressScenario("LATENCY_SHOCK", latency_cost_bps=12.0),
)


def evaluate_execution_stress(
    plan: ExecutionPlan,
    *,
    expected_edge_bps: float | None,
    scenario: StressScenario,
    minimum_fill_ratio: float = 0.90,
    maximum_stressed_cost_bps: float = 45.0,
) -> StressResult:
    if plan.requested_notional_usd <= 0:
        return StressResult(scenario.name, "VETO", 0.0, 0.0, None, None, ("invalid requested notional",), scenario.hard_gate)

    surviving = [row for row in plan.slices if row.venue not in set(scenario.unavailable_venues)]
    routed = sum(max(0.0, row.notional_usd) for row in surviving) * scenario.liquidity_multiplier
    routed = min(plan.requested_notional_usd, routed)
    fill_ratio = max(0.0, min(1.0, routed / plan.requested_notional_usd))

    base_cost = plan.weighted_cost_bps
    stressed_cost = None
    if base_cost is not None:
        stressed_cost = max(0.0, base_cost * scenario.spread_multiplier + scenario.latency_cost_bps + scenario.adverse_gap_bps)
    net_edge = None if expected_edge_bps is None or stressed_cost is None else expected_edge_bps - stressed_cost

    reasons: list[str] = []
    if plan.state != "ROUTE":
        reasons.append(f"base execution state is {plan.state}")
    if fill_ratio < minimum_fill_ratio:
        reasons.append("stressed fill ratio falls below policy")
    if stressed_cost is None:
        reasons.append("stressed execution cost is unavailable")
    elif stressed_cost > maximum_stressed_cost_bps:
        reasons.append("stressed execution cost exceeds policy")
    if expected_edge_bps is not None and net_edge is not None and net_edge <= 0:
        reasons.append("stress consumes the expected edge")

    severe = any("consumes" in reason or "exceeds" in reason for reason in reasons)
    if severe and scenario.hard_gate:
        state = "VETO"
    elif reasons:
        state = "WATCH"
    else:
        state = "PASS"
    return StressResult(
        scenario.name,
        state,
        round(routed, 2),
        round(fill_ratio, 4),
        None if stressed_cost is None else round(stressed_cost, 3),
        None if net_edge is None else round(net_edge, 3),
        tuple(reasons),
        scenario.hard_gate,
    )


def run_stress_book(
    plan: ExecutionPlan,
    *,
    expected_edge_bps: float | None,
    scenarios: tuple[StressScenario, ...] = DEFAULT_STRESS_BOOK,
) -> tuple[StressResult, ...]:
    return tuple(evaluate_execution_stress(plan, expected_edge_bps=expected_edge_bps, scenario=scenario) for scenario in scenarios)


def stress_authority(results: tuple[StressResult, ...]) -> str:
    if not results:
        return "WAIT"
    if any(row.state == "VETO" and row.hard_gate for row in results):
        return "VETO"
    if any(row.state in {"WATCH", "VETO"} for row in results):
        return "WATCH"
    return "PASS"
