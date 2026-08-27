from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True, frozen=True)
class EdgeAttribution:
    expected_edge_bps: float | None
    predicted_cost_bps: float | None
    realized_cost_bps: float | None
    forward_return_bps: float | None
    execution_surprise_bps: float | None
    forecast_error_bps: float | None
    realized_net_edge_bps: float | None
    dominant_loss_stage: str


def attribute_edge(
    *,
    expected_edge_bps: float | None,
    predicted_cost_bps: float | None,
    realized_cost_bps: float | None,
    forward_return_bps: float | None,
) -> EdgeAttribution:
    execution_surprise = None
    if realized_cost_bps is not None and predicted_cost_bps is not None:
        execution_surprise = realized_cost_bps - predicted_cost_bps

    forecast_error = None
    if forward_return_bps is not None and expected_edge_bps is not None:
        forecast_error = forward_return_bps - expected_edge_bps

    realized_net = None
    if forward_return_bps is not None:
        realized_net = forward_return_bps - (realized_cost_bps if realized_cost_bps is not None else (predicted_cost_bps or 0.0))

    stage = "UNRESOLVED"
    if expected_edge_bps is not None and expected_edge_bps <= 0:
        stage = "THESIS"
    if execution_surprise is not None and execution_surprise > 0 and (forecast_error is None or execution_surprise > abs(forecast_error)):
        stage = "EXECUTION"
    elif forecast_error is not None and forecast_error < 0:
        stage = "MARKET_OUTCOME"
    elif realized_net is not None and realized_net > 0:
        stage = "EDGE_PRESERVED"

    return EdgeAttribution(
        expected_edge_bps,
        predicted_cost_bps,
        realized_cost_bps,
        forward_return_bps,
        None if execution_surprise is None else round(execution_surprise,3),
        None if forecast_error is None else round(forecast_error,3),
        None if realized_net is None else round(realized_net,3),
        stage,
    )
