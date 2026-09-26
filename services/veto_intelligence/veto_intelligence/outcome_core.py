from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from statistics import median
from math import isfinite
from typing import Iterable, Mapping

from .decision_object import DecisionState, Direction, TradeProposal


OUTCOME_CALCULATION_VERSION = "outcome-path-v2"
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


@dataclass(slots=True, frozen=True)
class HorizonOutcome:
    horizon: str
    observed_at: datetime
    future_price: float
    signed_return_bps: float
    maximum_favorable_excursion_bps: float
    maximum_adverse_excursion_bps: float
    stop_hit: bool
    target_hit: bool
    time_to_stop_seconds: float | None
    time_to_target_seconds: float | None
    realized_volatility_bps: float
    risk_adjusted_r: float | None
    calculation_version: str = OUTCOME_CALCULATION_VERSION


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
) -> datetime | None:
    level = proposal.target if target else proposal.stop
    for point in points:
        if proposal.direction == Direction.LONG:
            hit = point.price >= level if target else point.price <= level
        else:
            hit = point.price <= level if target else point.price >= level
        if hit:
            return _utc(point.observed_at)
    return None


def measure_horizon(
    proposal: TradeProposal,
    points: Iterable[PricePoint],
    *,
    decision_at: datetime,
    horizon: str,
    duration: timedelta,
    maximum_delay: timedelta = timedelta(minutes=2),
) -> HorizonOutcome | None:
    # Sampling tolerance controls the latest usable observation BEFORE the
    # horizon. Later prices can prove completeness but never leak into the path.
    if duration <= timedelta(0) or maximum_delay < timedelta(0):
        raise ValueError("Outcome duration must be positive and tolerance nonnegative")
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
        previous = unique.get(observed)
        if previous is not None and previous.price != point.price:
            # Two different prices at one instant do not establish barrier order.
            return None
        unique[observed] = PricePoint(observed, point.price)
    ordered = sorted(unique.values(), key=lambda point: point.observed_at)
    path = [point for point in ordered if point.observed_at <= target_at]
    if not path or not any(point.observed_at >= target_at for point in ordered):
        return None
    terminal = path[-1]
    if target_at - terminal.observed_at > maximum_delay:
        return None
    moves = [_signed_move(proposal.entry, point.price, proposal.direction) for point in path]
    if not moves:
        return None
    target_hit_at = _first_hit(path, proposal, target=True)
    stop_hit_at = _first_hit(path, proposal, target=False)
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
        stop_hit=stop_hit_at is not None,
        target_hit=target_hit_at is not None,
        time_to_stop_seconds=None if stop_hit_at is None else (stop_hit_at - decision_at).total_seconds(),
        time_to_target_seconds=None if target_hit_at is None else (target_hit_at - decision_at).total_seconds(),
        realized_volatility_bps=round(realized_vol, 4),
        risk_adjusted_r=None if risk_distance <= 0 else round(signed_return / risk_distance, 4),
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
    if outcome.target_hit and outcome.stop_hit:
        if (outcome.time_to_target_seconds is None or outcome.time_to_stop_seconds is None
                or not isfinite(outcome.time_to_target_seconds) or not isfinite(outcome.time_to_stop_seconds)
                or min(outcome.time_to_target_seconds, outcome.time_to_stop_seconds) < 0
                or outcome.time_to_target_seconds == outcome.time_to_stop_seconds):
            return CounterfactualClass.INDETERMINATE
        target_first = outcome.time_to_target_seconds < outcome.time_to_stop_seconds
        positive, negative = target_first, not target_first
    elif outcome.target_hit:
        positive, negative = True, False
    elif outcome.stop_hit:
        positive, negative = False, True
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
