from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

FeedbackAction = Literal["CONTINUE", "REDUCE_PARTICIPATION", "SWITCH_PASSIVE", "HOLD", "BLOCK"]


@dataclass(frozen=True)
class SliceImpactObservation:
    slice_id: str
    expected_slippage_bps: Decimal
    realized_slippage_bps: Decimal
    expected_impact_bps: Decimal
    realized_impact_bps: Decimal
    participation_rate: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class MarketImpactFeedbackDecision:
    action: FeedbackAction
    next_participation_rate: Decimal
    slippage_ratio: Decimal
    impact_ratio: Decimal
    cumulative_excess_impact_bps: Decimal
    reason: str


def assess_unwind_market_impact(
    *,
    observations: Sequence[SliceImpactObservation],
    current_participation_rate: Decimal,
    min_participation_rate: Decimal = Decimal("0.01"),
    warn_ratio: Decimal = Decimal("1.25"),
    hold_ratio: Decimal = Decimal("1.75"),
    block_ratio: Decimal = Decimal("2.50"),
    max_cumulative_excess_impact_bps: Decimal = Decimal("5.0"),
) -> MarketImpactFeedbackDecision:
    if current_participation_rate <= 0 or current_participation_rate > 1:
        raise ValueError("current_participation_rate must be within (0,1]")
    if not observations:
        return MarketImpactFeedbackDecision(
            action="HOLD", next_participation_rate=Decimal("0"),
            slippage_ratio=Decimal("0"), impact_ratio=Decimal("0"),
            cumulative_excess_impact_bps=Decimal("0"),
            reason="no realized slice feedback available",
        )

    seen_ids: set[str] = set()
    seen_provenance: set[str] = set()
    for obs in observations:
        if not obs.slice_id or obs.slice_id in seen_ids:
            return MarketImpactFeedbackDecision("BLOCK", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), "duplicate or missing slice id")
        if not obs.provenance_hash or obs.provenance_hash in seen_provenance:
            return MarketImpactFeedbackDecision("BLOCK", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), "duplicate or missing impact provenance")
        if obs.expected_slippage_bps < 0 or obs.realized_slippage_bps < 0 or obs.expected_impact_bps < 0 or obs.realized_impact_bps < 0:
            raise ValueError("impact/slippage values must be non-negative")
        seen_ids.add(obs.slice_id)
        seen_provenance.add(obs.provenance_hash)

    exp_slip = sum((o.expected_slippage_bps for o in observations), Decimal("0"))
    real_slip = sum((o.realized_slippage_bps for o in observations), Decimal("0"))
    exp_impact = sum((o.expected_impact_bps for o in observations), Decimal("0"))
    real_impact = sum((o.realized_impact_bps for o in observations), Decimal("0"))
    slippage_ratio = real_slip / max(exp_slip, Decimal("0.01"))
    impact_ratio = real_impact / max(exp_impact, Decimal("0.01"))
    cumulative_excess = max(Decimal("0"), real_impact - exp_impact)
    worst_ratio = max(slippage_ratio, impact_ratio)

    if worst_ratio >= block_ratio or cumulative_excess >= max_cumulative_excess_impact_bps:
        return MarketImpactFeedbackDecision(
            action="BLOCK", next_participation_rate=Decimal("0"),
            slippage_ratio=slippage_ratio, impact_ratio=impact_ratio,
            cumulative_excess_impact_bps=cumulative_excess,
            reason="realized market impact exceeded hard safety limit",
        )

    if worst_ratio >= hold_ratio:
        return MarketImpactFeedbackDecision(
            action="HOLD", next_participation_rate=Decimal("0"),
            slippage_ratio=slippage_ratio, impact_ratio=impact_ratio,
            cumulative_excess_impact_bps=cumulative_excess,
            reason="realized impact materially exceeds forecast; re-observe liquidity before continuing",
        )

    if worst_ratio >= warn_ratio:
        next_rate = max(min_participation_rate, current_participation_rate * Decimal("0.50"))
        if next_rate <= min_participation_rate:
            return MarketImpactFeedbackDecision(
                action="SWITCH_PASSIVE", next_participation_rate=next_rate,
                slippage_ratio=slippage_ratio, impact_ratio=impact_ratio,
                cumulative_excess_impact_bps=cumulative_excess,
                reason="impact warning at minimum participation; switch to passive execution",
            )
        return MarketImpactFeedbackDecision(
            action="REDUCE_PARTICIPATION", next_participation_rate=next_rate,
            slippage_ratio=slippage_ratio, impact_ratio=impact_ratio,
            cumulative_excess_impact_bps=cumulative_excess,
            reason="realized impact above forecast; halve participation rate",
        )

    return MarketImpactFeedbackDecision(
        action="CONTINUE", next_participation_rate=current_participation_rate,
        slippage_ratio=slippage_ratio, impact_ratio=impact_ratio,
        cumulative_excess_impact_bps=cumulative_excess,
        reason="realized impact remains within forecast tolerance",
    )
