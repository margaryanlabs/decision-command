"""Bounded hypothetical replay. It never places orders or claims realized savings."""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from math import isfinite
from typing import Iterable

from .decision_object import DecisionState, Direction, TradeProposal
from .outcome_core import (
    Barrier,
    CounterfactualClass,
    HorizonOutcome,
    PricePoint,
    first_touched_barrier,
    measure_horizon,
)

SIMULATION_VERSION = "veto-counterfactual-costed-v1"


@dataclass(frozen=True, slots=True)
class SimulationCosts:
    entry_fee_bps: float
    exit_fee_bps: float
    entry_slippage_bps: float
    exit_slippage_bps: float
    funding_cost_bps: float
    source_reference: str

    def total_bps(self) -> float:
        costs = (self.entry_fee_bps, self.exit_fee_bps, self.entry_slippage_bps, self.exit_slippage_bps)
        if any(not isfinite(value) or value < 0 for value in costs) or not isfinite(self.funding_cost_bps):
            raise ValueError("Fees and slippage must be finite and nonnegative; funding must be finite")
        if not self.source_reference.strip():
            raise ValueError("Simulation costs require an assumption/source reference")
        total = sum(costs) + self.funding_cost_bps
        if not isfinite(total):
            raise ValueError("Total simulation costs must be finite")
        return total


@dataclass(frozen=True, slots=True)
class CounterfactualSimulation:
    decision_id: str
    state: str
    classification: CounterfactualClass
    measured: HorizonOutcome | None
    gross_return_bps: float | None
    net_return_bps: float | None
    hypothetical_pnl_usd: float | None
    estimated_avoided_loss_usd: float | None
    missed_opportunity_usd: float | None
    exit_reason: str | None
    observations: int
    maximum_gap_seconds: float | None
    costs_reference: str
    model_version: str = SIMULATION_VERSION


def _utc(value: datetime) -> datetime:
    if value.utcoffset() is None:
        raise ValueError("Simulation timestamps must be timezone-aware")
    return value.astimezone(timezone.utc)


def simulate_counterfactual(
    *,
    decision_id: str,
    decision: DecisionState,
    proposal: TradeProposal,
    decision_at: datetime,
    duration: timedelta,
    horizon: str,
    points: Iterable[PricePoint],
    costs: SimulationCosts,
    maximum_gap_seconds: float = 60.0,
) -> CounterfactualSimulation:
    total_cost = costs.total_bps()
    if not decision_id or not isfinite(proposal.position_size) or proposal.position_size <= 0:
        raise ValueError("Decision identity and finite positive position notional are required")
    if not isfinite(maximum_gap_seconds) or maximum_gap_seconds <= 0:
        raise ValueError("Observation gap limit must be finite and positive")
    start = _utc(decision_at)
    target = start + duration
    samples = sorted(
        (replace(point, observed_at=_utc(point.observed_at)) for point in points),
        key=lambda point: point.observed_at,
    )
    path = [point for point in samples if start <= point.observed_at <= target]
    times = [start, *[point.observed_at for point in path], target]
    gap = max((b - a).total_seconds() for a, b in zip(times, times[1:]))
    tolerance = timedelta(seconds=maximum_gap_seconds)
    measured = measure_horizon(
        proposal, samples, decision_at=start, horizon=horizon, duration=duration,
        maximum_delay=tolerance, maximum_gap=tolerance,
    )
    coverage = None if measured is None else measured.path_coverage
    observations = len(path) if coverage is None else coverage.observations
    if coverage is not None:
        gap = coverage.largest_gap_seconds

    def unavailable(state: str) -> CounterfactualSimulation:
        return CounterfactualSimulation(decision_id, state, CounterfactualClass.INDETERMINATE,
            None, None, None, None, None, None, None, observations, gap, costs.source_reference)
    if decision not in {DecisionState.ENTER, DecisionState.WAIT, DecisionState.VETO}:
        return unavailable("UNSUPPORTED_ACTION")
    if measured is None or coverage is None or not coverage.complete:
        return unavailable("INCOMPLETE_PATH")
    first_barrier = first_touched_barrier(measured)
    if first_barrier is None and (measured.stop_hit or measured.target_hit):
        return unavailable("AMBIGUOUS_BARRIER_ORDER")
    exit_reason = first_barrier.value if first_barrier is not None else "HORIZON"
    # Barrier exits use the planned barrier plus explicitly supplied slippage.
    # They are simulated fills, never observed executions.
    exit_price = {
        Barrier.STOP: proposal.stop,
        Barrier.TARGET: proposal.target,
        None: measured.future_price,
    }[first_barrier]
    direction = 1 if Direction(proposal.direction) is Direction.LONG else -1
    gross = direction * (exit_price - proposal.entry) / proposal.entry * 10_000
    net = gross - total_cost
    pnl = proposal.position_size * net / 10_000
    blocked = decision in {DecisionState.WAIT, DecisionState.VETO}
    classification = (CounterfactualClass.INDETERMINATE if abs(net) < 1e-9 else
        CounterfactualClass.FALSE_VETO if blocked and net > 0 else
        CounterfactualClass.TRUE_VETO if blocked else
        CounterfactualClass.TRUE_APPROVAL if net > 0 else CounterfactualClass.FALSE_APPROVAL)
    return CounterfactualSimulation(
        decision_id, "HYPOTHETICAL", classification, measured, round(gross, 4), round(net, 4),
        round(pnl, 2), round(max(0.0, -pnl), 2) if blocked else None,
        round(max(0.0, pnl), 2) if blocked else None, exit_reason, observations, gap, costs.source_reference,
    )
