from __future__ import annotations

from dataclasses import dataclass


EDGE_ACCOUNTING_VERSION = "edge-accounting-v1"


@dataclass(frozen=True, slots=True)
class EdgeAccountingInput:
    expected_edge_bps: float | None
    predicted_execution_cost_bps: float | None
    realized_execution_cost_bps: float | None
    forward_return_bps: float | None
    direction_sign: float


@dataclass(frozen=True, slots=True)
class EdgeAccountingResult:
    predicted_net_edge_bps: float | None
    realized_net_edge_bps: float | None
    execution_surprise_bps: float | None
    forecast_error_bps: float | None
    dominant_loss_stage: str
    state: str
    version: str = EDGE_ACCOUNTING_VERSION


def account_realized_edge(row: EdgeAccountingInput) -> EdgeAccountingResult:
    if row.direction_sign not in {-1.0, 1.0}:
        raise ValueError("direction_sign must be -1 or 1")

    predicted_net = None
    if row.expected_edge_bps is not None and row.predicted_execution_cost_bps is not None:
        predicted_net = row.expected_edge_bps - row.predicted_execution_cost_bps

    realized_directional_return = None if row.forward_return_bps is None else row.direction_sign * row.forward_return_bps
    realized_net = None
    if realized_directional_return is not None and row.realized_execution_cost_bps is not None:
        realized_net = realized_directional_return - row.realized_execution_cost_bps

    execution_surprise = None
    if row.predicted_execution_cost_bps is not None and row.realized_execution_cost_bps is not None:
        execution_surprise = row.realized_execution_cost_bps - row.predicted_execution_cost_bps

    forecast_error = None
    if row.expected_edge_bps is not None and realized_directional_return is not None:
        forecast_error = realized_directional_return - row.expected_edge_bps

    if realized_net is None:
        stage = "UNRESOLVED"
        state = "PENDING"
    elif realized_net >= 0:
        stage = "EDGE_PRESERVED"
        state = "POSITIVE"
    else:
        state = "NEGATIVE"
        execution_loss = max(0.0, execution_surprise or 0.0)
        forecast_loss = max(0.0, -(forecast_error or 0.0))
        if execution_loss > forecast_loss and execution_loss > 0:
            stage = "EXECUTION"
        elif forecast_loss > 0:
            stage = "FORECAST"
        else:
            stage = "MARKET_OUTCOME"

    return EdgeAccountingResult(
        None if predicted_net is None else round(predicted_net, 3),
        None if realized_net is None else round(realized_net, 3),
        None if execution_surprise is None else round(execution_surprise, 3),
        None if forecast_error is None else round(forecast_error, 3),
        stage,
        state,
    )
