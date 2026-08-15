from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .event_regime_classifier import EventType

ExecutionAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class EventExecutionInputs:
    event_type: EventType
    expected_gross_edge_bps: Decimal
    normal_round_trip_cost_bps: Decimal
    observed_spread_bps: Decimal
    normal_spread_bps: Decimal
    observed_depth_ratio: Decimal
    expected_fill_probability: Decimal
    expected_partial_fill_fraction: Decimal
    stop_distance_bps: Decimal
    observed_gap_bps: Decimal = Decimal("0")


@dataclass(frozen=True)
class EventExecutionAssessment:
    action: ExecutionAction
    size_multiplier: Decimal
    stressed_round_trip_cost_bps: Decimal
    gap_through_stop_bps: Decimal
    effective_fill_probability: Decimal
    stressed_net_edge_bps: Decimal
    reasons: tuple[str, ...]


_EVENT_COST_MULTIPLIER: dict[str, Decimal] = {
    "NORMAL": Decimal("1.0"),
    "CPI": Decimal("2.5"),
    "FOMC": Decimal("3.0"),
    "NFP": Decimal("2.5"),
    "LIQUIDATION_CASCADE": Decimal("4.0"),
    "FUNDING_SHOCK": Decimal("2.0"),
    "OTHER_SHOCK": Decimal("3.0"),
    "VENUE_OUTAGE": Decimal("99"),
}

_EVENT_FILL_HAIRCUT: dict[str, Decimal] = {
    "NORMAL": Decimal("1.0"),
    "CPI": Decimal("0.80"),
    "FOMC": Decimal("0.75"),
    "NFP": Decimal("0.80"),
    "LIQUIDATION_CASCADE": Decimal("0.60"),
    "FUNDING_SHOCK": Decimal("0.85"),
    "OTHER_SHOCK": Decimal("0.70"),
    "VENUE_OUTAGE": Decimal("0"),
}


def assess_event_execution(
    inputs: EventExecutionInputs,
    *,
    min_net_edge_bps: Decimal = Decimal("2"),
    min_fill_probability: Decimal = Decimal("0.70"),
    hard_fill_probability: Decimal = Decimal("0.45"),
    min_partial_fill_fraction: Decimal = Decimal("0.85"),
    calibration_cost_adjustment: Decimal = Decimal("1"),
    calibration_fill_adjustment: Decimal = Decimal("1"),
    calibration_gap_buffer_bps: Decimal = Decimal("0"),
    calibration_easing_approved: bool = False,
) -> EventExecutionAssessment:
    """Stress execution assumptions for scheduled/observed shock regimes.

    This is a SHADOW/PAPER admission model. It deliberately worsens ordinary execution
    assumptions during shocks and never grants real-money authorization. Calibration
    may tighten assumptions immediately. Less-conservative adjustments are ignored
    unless an independent holdout has explicitly approved easing.
    """
    if inputs.event_type == "VENUE_OUTAGE":
        return EventExecutionAssessment("NO_TRADE", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), -abs(inputs.expected_gross_edge_bps), ("venue outage is not a tradable event regime",))
    if inputs.expected_gross_edge_bps <= 0 or inputs.normal_round_trip_cost_bps < 0:
        return EventExecutionAssessment("NO_TRADE", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), ("invalid or non-positive expected edge",))
    if inputs.normal_spread_bps <= 0 or inputs.stop_distance_bps <= 0:
        return EventExecutionAssessment("NO_TRADE", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), ("invalid execution geometry",))

    # Fail closed on malformed calibration. Tightening is always allowed; easing is
    # ignored until a separate holdout process explicitly approves it.
    cost_adj = max(Decimal("1"), calibration_cost_adjustment)
    fill_adj = min(Decimal("1"), max(Decimal("0.25"), calibration_fill_adjustment))
    gap_buffer = max(Decimal("0"), calibration_gap_buffer_bps)
    if calibration_easing_approved:
        cost_adj = max(Decimal("0.75"), calibration_cost_adjustment)
        fill_adj = min(Decimal("1.10"), max(Decimal("0.25"), calibration_fill_adjustment))

    event_key = str(inputs.event_type)
    base_multiplier = _EVENT_COST_MULTIPLIER[event_key]
    spread_ratio = max(Decimal("1"), inputs.observed_spread_bps / inputs.normal_spread_bps)
    depth_penalty = Decimal("1")
    if inputs.observed_depth_ratio < Decimal("1"):
        depth_penalty += (Decimal("1") - max(Decimal("0"), inputs.observed_depth_ratio)) * Decimal("1.5")
    stressed_cost = inputs.normal_round_trip_cost_bps * base_multiplier * cost_adj * spread_ratio * depth_penalty

    fill_prob = max(Decimal("0"), min(Decimal("1"), inputs.expected_fill_probability * _EVENT_FILL_HAIRCUT[event_key] * fill_adj))
    partial_fraction = max(Decimal("0"), min(Decimal("1"), inputs.expected_partial_fill_fraction))
    gap_through = max(Decimal("0"), inputs.observed_gap_bps + gap_buffer - inputs.stop_distance_bps)
    stressed_net = inputs.expected_gross_edge_bps - stressed_cost - gap_through

    reasons: list[str] = []
    hard = False
    reduce = False

    if fill_prob < hard_fill_probability:
        hard = True; reasons.append("shock-adjusted fill probability is below hard floor")
    elif fill_prob < min_fill_probability:
        reduce = True; reasons.append("shock-adjusted fill probability is weak")

    if partial_fraction < min_partial_fill_fraction:
        hard = True; reasons.append("expected partial-fill completion is too low")

    if gap_through > 0:
        reduce = True; reasons.append("observed or calibrated shock gap can pass through the planned stop")
        if gap_through >= inputs.stop_distance_bps:
            hard = True; reasons.append("gap-through-stop risk is comparable to or larger than stop distance")

    if stressed_net <= Decimal("0"):
        hard = True; reasons.append("event-adjusted execution costs erase expected edge")
    elif stressed_net < min_net_edge_bps:
        reduce = True; reasons.append("event-adjusted net edge is too thin")

    if inputs.observed_depth_ratio < Decimal("0.35"):
        hard = True; reasons.append("shock depth is severely depleted")
    elif inputs.observed_depth_ratio < Decimal("0.60"):
        reduce = True; reasons.append("shock depth is materially below normal")

    if hard:
        return EventExecutionAssessment("NO_TRADE", Decimal("0"), stressed_cost, gap_through, fill_prob, stressed_net, tuple(reasons))
    if reduce:
        multiplier = Decimal("0.25") if len(reasons) >= 2 else Decimal("0.50")
        return EventExecutionAssessment("REDUCE", multiplier, stressed_cost, gap_through, fill_prob, stressed_net, tuple(reasons))
    return EventExecutionAssessment("ALLOW", Decimal("1"), stressed_cost, gap_through, fill_prob, stressed_net, ())
