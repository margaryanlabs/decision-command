from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from statistics import median
from math import isfinite
from typing import Iterable, Mapping

from .decision_object import DecisionState, Direction, TradeProposal


# Retained for existing job keys and descriptive replay lineage.
OUTCOME_CALCULATION_VERSION = "outcome-path-v2"
EXECUTION_PATH_CALCULATION_VERSION = "outcome-path-v3"
MARKET_DIRECTIONAL_OUTCOME_CALCULATION_VERSION = "market-directional-outcome-v1"
DEFAULT_HORIZONS: dict[str, timedelta] = {
    "5s": timedelta(seconds=5),
    "30s": timedelta(seconds=30),
    "5m": timedelta(minutes=5),
    "15m": timedelta(minutes=15),
    "30m": timedelta(minutes=30),
    "1h": timedelta(hours=1),
    "4h": timedelta(hours=4),
    "24h": timedelta(hours=24),
}


class CounterfactualClass(StrEnum):
    TRUE_VETO = "TRUE_VETO"
    FALSE_VETO = "FALSE_VETO"
    TRUE_APPROVAL = "TRUE_APPROVAL"
    FALSE_APPROVAL = "FALSE_APPROVAL"
    INDETERMINATE = "INDETERMINATE"


class FailureClass(StrEnum):
    NONE = "NONE"
    REGIME_CLASSIFICATION = "REGIME_CLASSIFICATION"
    DATA_QUALITY = "DATA_QUALITY"
    UNEXPECTED_EVENT = "UNEXPECTED_EVENT"
    LIQUIDITY_CHANGE = "LIQUIDITY_CHANGE"
    FEATURE_WEIGHTING = "FEATURE_WEIGHTING"
    EXECUTION = "EXECUTION"
    MODEL_UNCERTAINTY = "MODEL_UNCERTAINTY"
    HUMAN_OVERRIDE = "HUMAN_OVERRIDE"
    THESIS_INVALIDATION = "THESIS_INVALIDATION"


@dataclass(slots=True, frozen=True)
class PricePoint:
    observed_at: datetime
    price: float
    covered_from: datetime | None = None
    low: float | None = None
    high: float | None = None


@dataclass(slots=True, frozen=True)
class OutcomePathCoverage:
    observations: int
    largest_gap_seconds: float
    maximum_gap_seconds: float

    @property
    def complete(self) -> bool:
        return self.largest_gap_seconds <= self.maximum_gap_seconds


class Barrier(StrEnum):
    STOP = "STOP"
    TARGET = "TARGET"


@dataclass(slots=True, frozen=True)
class HorizonOutcome:
    horizon: str
    observed_at: datetime
    future_price: float
    signed_return_bps: float
    maximum_favorable_excursion_bps: float
    maximum_adverse_excursion_bps: float
    stop_hit: bool | None
    target_hit: bool | None
    time_to_stop_seconds: float | None
    time_to_target_seconds: float | None
    realized_volatility_bps: float
    risk_adjusted_r: float | None
    calculation_version: str = EXECUTION_PATH_CALCULATION_VERSION
    path_coverage: OutcomePathCoverage | None = None
    first_barrier_in_bars: Barrier | None = None


@dataclass(slots=True, frozen=True)
class HumanAction:
    action: str
    acted_at: datetime
    reason: str | None = None
    consent_scope: str = "private_user_dataset"


@dataclass(slots=True)
class DecisionOutcomeRecord:
    decision_id: str
    outcomes: dict[str, HorizonOutcome]
    counterfactual: dict[str, CounterfactualClass]
    user_action: HumanAction | None = None
    failure_classification: FailureClass = FailureClass.NONE
    correction_hypothesis: str | None = None
    correction_validation_state: str = "UNTESTED"
    resolved_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _signed_move(entry: float, price: float, direction: Direction) -> float:
    raw = (price - entry) / entry * 10_000
    return raw if direction == Direction.LONG else -raw


def _first_hit(
    points: list[PricePoint],
    proposal: TradeProposal,
    *,
    target: bool,
) -> PricePoint | None:
    level = proposal.target if target else proposal.stop
    upper = target == (proposal.direction == Direction.LONG)
    for point in points:
        price = point.high if upper else point.low
        if price is None:
            price = point.price
        if (price >= level if upper else price <= level):
            return point
    return None


def measure_horizon(
    proposal: TradeProposal,
    points: Iterable[PricePoint],
    *,
    decision_at: datetime,
    horizon: str,
    duration: timedelta,
    maximum_delay: timedelta = timedelta(minutes=2),
    maximum_gap: timedelta = timedelta(0),
) -> HorizonOutcome | None:
    """Measure the terminal return and barrier evidence under a declared gap limit.

    A point covers its timestamp. A bar covers the interval from covered_from
    to observed_at and must supply its range. Snapshot callers can provide a
    sampling tolerance specific to their source; the default requires coverage.
    """
    if duration <= timedelta(0) or min(maximum_delay, maximum_gap) < timedelta(0):
        raise ValueError("Outcome duration must be positive and tolerances nonnegative")
    if any(not isfinite(value) or value <= 0 for value in (proposal.entry, proposal.stop, proposal.target)):
        raise ValueError("Outcome proposal prices must be finite and positive")
    direction = Direction(proposal.direction)
    if not (proposal.stop < proposal.entry < proposal.target if direction is Direction.LONG
            else proposal.target < proposal.entry < proposal.stop):
        raise ValueError("Stop and target must match the proposed direction")
    decision_at = _utc(decision_at)
    target_at = decision_at + duration
    end_at = target_at + maximum_delay
    unique: dict[datetime, PricePoint] = {}
    for point in points:
        observed = _utc(point.observed_at)
        if not decision_at <= observed <= end_at:
            continue
        if not isfinite(point.price) or point.price <= 0:
            return None
        start = None if point.covered_from is None else _utc(point.covered_from)
        low, high = point.low, point.high
        if start is None:
            if low is not None or high is not None:
                return None
        else:
            if start >= observed or low is None or high is None:
                return None
            if not all(isfinite(value) for value in (low, high)):
                return None
            if not 0 < low <= point.price <= high:
                return None
            if start < decision_at:
                # Keep the in-window close; the full range includes earlier prices.
                start, low, high = None, None, None
        sample = PricePoint(observed, point.price, start, low, high)
        previous = unique.get(observed)
        if previous is not None and previous != sample:
            return None
        unique[observed] = sample
    ordered = sorted(unique.values(), key=lambda point: point.observed_at)
    path = [point for point in ordered if point.observed_at <= target_at]
    if not path or not any(point.observed_at >= target_at for point in ordered):
        return None
    terminal = path[-1]
    if target_at - terminal.observed_at > maximum_delay:
        return None
    largest_gap = target_at - terminal.observed_at
    covered_until = decision_at
    for point in path:
        start = point.covered_from or point.observed_at
        if start < covered_until:
            return None
        largest_gap = max(largest_gap, start - covered_until)
        covered_until = point.observed_at
    coverage = OutcomePathCoverage(len(path), largest_gap.total_seconds(), maximum_gap.total_seconds())
    moves = [
        _signed_move(proposal.entry, price, direction)
        for point in path
        for price in (
            (point.low, point.high) if point.low is not None and point.high is not None else (point.price,)
        )
    ]
    target_hit = _first_hit(path, proposal, target=True)
    stop_hit = _first_hit(path, proposal, target=False)
    first_in_bars = None
    if coverage.complete and target_hit is not None and stop_hit is not None and (
        target_hit.covered_from is not None or stop_hit.covered_from is not None
    ):
        if target_hit.observed_at < stop_hit.observed_at:
            first_in_bars = Barrier.TARGET
        elif stop_hit.observed_at < target_hit.observed_at:
            first_in_bars = Barrier.STOP
    changes = [
        (b.price - a.price) / a.price * 10_000
        for a, b in zip(path, path[1:])
        if a.price > 0
    ]
    realized_vol = (sum(change * change for change in changes) ** 0.5) if changes else 0.0
    risk_distance = abs(proposal.entry - proposal.stop) / proposal.entry * 10_000 if proposal.entry > 0 else 0.0
    signed_return = _signed_move(proposal.entry, terminal.price, proposal.direction)
    return HorizonOutcome(
        horizon=horizon,
        observed_at=terminal.observed_at,
        future_price=terminal.price,
        signed_return_bps=round(signed_return, 4),
        maximum_favorable_excursion_bps=round(max(0.0, max(moves)), 4),
        maximum_adverse_excursion_bps=round(max(0.0, -min(moves)), 4),
        stop_hit=True if stop_hit is not None else False if coverage.complete else None,
        target_hit=True if target_hit is not None else False if coverage.complete else None,
        time_to_stop_seconds=(
            (stop_hit.observed_at - decision_at).total_seconds()
            if coverage.complete and stop_hit is not None and stop_hit.covered_from is None else None
        ),
        time_to_target_seconds=(
            (target_hit.observed_at - decision_at).total_seconds()
            if coverage.complete and target_hit is not None and target_hit.covered_from is None else None
        ),
        realized_volatility_bps=round(realized_vol, 4),
        risk_adjusted_r=None if risk_distance <= 0 else round(signed_return / risk_distance, 4),
        path_coverage=coverage,
        first_barrier_in_bars=first_in_bars,
    )


def measure_directional_horizon(
    *,
    reference_price: float,
    direction: Direction,
    points: Iterable[PricePoint],
    decision_at: datetime,
    horizon: str,
    duration: timedelta,
    maximum_delay: timedelta = timedelta(minutes=2),
) -> HorizonOutcome | None:
    """Measure a non-executable directional assessment at a real reference price.

    Unlike an execution proposal, this contract has no assumed stop, target,
    position size or fill. It records only the observed reference-price path
    available after the decision timestamp and never substitutes a trade plan.
    """
    if not isfinite(reference_price) or reference_price <= 0:
        raise ValueError("Reference price must be finite and positive")
    if duration <= timedelta(0) or maximum_delay < timedelta(0):
        raise ValueError("Outcome duration must be positive and tolerance nonnegative")
    decision_at = _utc(decision_at)
    target_at = decision_at + duration
    end_at = target_at + maximum_delay
    unique: dict[datetime, PricePoint] = {}
    for point in points:
        observed = _utc(point.observed_at)
        if not decision_at <= observed <= end_at:
            continue
        if not isfinite(point.price) or point.price <= 0:
            return None
        prior = unique.get(observed)
        if prior is not None and prior.price != point.price:
            return None
        unique[observed] = PricePoint(observed, point.price)
    ordered = sorted(unique.values(), key=lambda point: point.observed_at)
    path = [point for point in ordered if point.observed_at <= target_at]
    if not path or not any(point.observed_at >= target_at for point in ordered):
        return None
    terminal = path[-1]
    if target_at - terminal.observed_at > maximum_delay:
        return None
    moves = [_signed_move(reference_price, point.price, direction) for point in path]
    if not moves:
        return None
    changes = [
        (b.price - a.price) / a.price * 10_000
        for a, b in zip(path, path[1:])
        if a.price > 0
    ]
    realized_vol = (sum(change * change for change in changes) ** 0.5) if changes else 0.0
    return HorizonOutcome(
        horizon=horizon,
        observed_at=terminal.observed_at,
        future_price=terminal.price,
        signed_return_bps=round(_signed_move(reference_price, terminal.price, direction), 4),
        maximum_favorable_excursion_bps=round(max(0.0, max(moves)), 4),
        maximum_adverse_excursion_bps=round(max(0.0, -min(moves)), 4),
        stop_hit=False,
        target_hit=False,
        time_to_stop_seconds=None,
        time_to_target_seconds=None,
        realized_volatility_bps=round(realized_vol, 4),
        risk_adjusted_r=None,
        calculation_version=MARKET_DIRECTIONAL_OUTCOME_CALCULATION_VERSION,
    )


def first_touched_barrier(outcome: HorizonOutcome) -> Barrier | None:
    """Return a barrier only when the observed path establishes its order."""
    if outcome.stop_hit is None or outcome.target_hit is None:
        return None
    if outcome.path_coverage is not None and not outcome.path_coverage.complete:
        return None
    if not outcome.target_hit:
        return Barrier.STOP if outcome.stop_hit else None
    if not outcome.stop_hit:
        return Barrier.TARGET
    if outcome.first_barrier_in_bars is not None:
        return outcome.first_barrier_in_bars
    target_time, stop_time = outcome.time_to_target_seconds, outcome.time_to_stop_seconds
    if (target_time is None or stop_time is None or not isfinite(target_time)
            or not isfinite(stop_time) or min(target_time, stop_time) < 0 or target_time == stop_time):
        return None
    return Barrier.TARGET if target_time < stop_time else Barrier.STOP


def classify_counterfactual(
    decision: DecisionState,
    outcome: HorizonOutcome,
    *,
    materiality_bps: float = 0.0,
) -> CounterfactualClass:
    if not isfinite(materiality_bps) or materiality_bps < 0:
        raise ValueError("Materiality must be finite and nonnegative")
    if not isfinite(outcome.signed_return_bps):
        return CounterfactualClass.INDETERMINATE
    if decision not in {DecisionState.ENTER, DecisionState.WAIT, DecisionState.VETO}:
        return CounterfactualClass.INDETERMINATE
    if outcome.stop_hit is None or outcome.target_hit is None:
        return CounterfactualClass.INDETERMINATE
    if outcome.path_coverage is not None and not outcome.path_coverage.complete:
        return CounterfactualClass.INDETERMINATE
    if outcome.target_hit or outcome.stop_hit:
        first_barrier = first_touched_barrier(outcome)
        if first_barrier is None:
            return CounterfactualClass.INDETERMINATE
        positive, negative = first_barrier is Barrier.TARGET, first_barrier is Barrier.STOP
    else:
        positive = outcome.signed_return_bps > materiality_bps
        negative = outcome.signed_return_bps < -materiality_bps
    if not positive and not negative:
        return CounterfactualClass.INDETERMINATE
    blocked = decision in {DecisionState.WAIT, DecisionState.VETO}
    if blocked:
        return CounterfactualClass.FALSE_VETO if positive else CounterfactualClass.TRUE_VETO
    return CounterfactualClass.TRUE_APPROVAL if positive else CounterfactualClass.FALSE_APPROVAL


def resolve_decision_outcomes(
    *,
    decision_id: str,
    decision: DecisionState,
    proposal: TradeProposal,
    decision_at: datetime,
    points: Iterable[PricePoint],
    horizons: Mapping[str, timedelta] = DEFAULT_HORIZONS,
    user_action: HumanAction | None = None,
    maximum_gap: timedelta = timedelta(0),
) -> DecisionOutcomeRecord:
    cached = list(points)
    outcomes: dict[str, HorizonOutcome] = {}
    counterfactual: dict[str, CounterfactualClass] = {}
    for label, duration in horizons.items():
        measured = measure_horizon(
            proposal,
            cached,
            decision_at=decision_at,
            horizon=label,
            duration=duration,
            maximum_gap=maximum_gap,
        )
        if measured is None:
            continue
        outcomes[label] = measured
        counterfactual[label] = classify_counterfactual(decision, measured)
    return DecisionOutcomeRecord(decision_id, outcomes, counterfactual, user_action=user_action)


def classify_failure(
    *,
    outcome: HorizonOutcome,
    data_quality_status: str,
    regime_changed: bool,
    unexpected_event: bool,
    liquidity_deteriorated: bool,
    execution_slippage_bps: float | None,
    expected_slippage_bps: float | None,
    human_override: bool,
    model_confidence: float,
    counterfactual: CounterfactualClass | None = None,
    feature_attribution_failure: bool = False,
) -> FailureClass:
    if outcome.path_coverage is not None and not outcome.path_coverage.complete:
        return FailureClass.NONE
    if outcome.stop_hit and outcome.target_hit and first_touched_barrier(outcome) is None:
        return FailureClass.NONE
    if counterfactual is not None and counterfactual not in {
        CounterfactualClass.FALSE_VETO,
        CounterfactualClass.FALSE_APPROVAL,
    }:
        return FailureClass.NONE
    if counterfactual is None and outcome.signed_return_bps >= 0 and not outcome.stop_hit:
        return FailureClass.NONE
    if human_override:
        return FailureClass.HUMAN_OVERRIDE
    if data_quality_status != "GOOD":
        return FailureClass.DATA_QUALITY
    if unexpected_event:
        return FailureClass.UNEXPECTED_EVENT
    if liquidity_deteriorated:
        return FailureClass.LIQUIDITY_CHANGE
    if (
        execution_slippage_bps is not None
        and expected_slippage_bps is not None
        and execution_slippage_bps > max(expected_slippage_bps * 1.5, expected_slippage_bps + 3.0)
    ):
        return FailureClass.EXECUTION
    if regime_changed:
        return FailureClass.REGIME_CLASSIFICATION
    if model_confidence < 0.55 or not feature_attribution_failure:
        return FailureClass.MODEL_UNCERTAINTY
    return FailureClass.FEATURE_WEIGHTING


def correction_hypothesis(failure: FailureClass) -> str | None:
    return {
        FailureClass.NONE: None,
        FailureClass.REGIME_CLASSIFICATION: "Test a faster regime-change detector without using post-decision observations in the original feature window.",
        FailureClass.DATA_QUALITY: "Require the affected source family to recover and add a provider-specific reliability penalty.",
        FailureClass.UNEXPECTED_EVENT: "Expand event taxonomy and measure whether a wider pre-event buffer improves post-cost outcomes.",
        FailureClass.LIQUIDITY_CHANGE: "Add liquidity-withdrawal acceleration and shorten decision validity during fragile books.",
        FailureClass.FEATURE_WEIGHTING: "Register a challenger with bounded factor-weight changes and evaluate it out of sample.",
        FailureClass.EXECUTION: "Recalibrate book-walk and market-impact estimates by venue and notional bucket.",
        FailureClass.MODEL_UNCERTAINTY: "Increase the minimum sample and keep this state in WAIT until uncertainty narrows.",
        FailureClass.HUMAN_OVERRIDE: "Compare override outcomes by trader, setup and regime under explicit private-data consent.",
        FailureClass.THESIS_INVALIDATION: "Encode the invalidation as a monitored trigger before the next comparable decision.",
    }[failure]


def summarize_outcomes(rows: Iterable[HorizonOutcome]) -> dict[str, float | int | None]:
    items = list(rows)
    if not items:
        return {"sample_size": 0, "median_return_bps": None, "median_mfe_bps": None, "median_mae_bps": None}
    return {
        "sample_size": len(items),
        "median_return_bps": median(row.signed_return_bps for row in items),
        "median_mfe_bps": median(row.maximum_favorable_excursion_bps for row in items),
        "median_mae_bps": median(row.maximum_adverse_excursion_bps for row in items),
    }
