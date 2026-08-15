from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_transmission import (
    CrossAssetTransmissionAssessment,
    CrossAssetTransmissionProfile,
    assess_transmission_window,
)

PathState = Literal["OPEN", "PARTIAL", "FULLY_PRICED", "BROKEN", "INSUFFICIENT"]


@dataclass(frozen=True)
class PropagationHopInput:
    profile: CrossAssetTransmissionProfile
    source_impulse_bps: Decimal
    realized_target_bps: Decimal
    elapsed_steps: Decimal


@dataclass(frozen=True)
class PropagationHopAssessment:
    source_asset: str
    target_asset: str
    state: str
    expected_target_bps: Decimal
    realized_target_bps: Decimal
    completion_ratio: Decimal
    size_multiplier: Decimal
    confidence: Decimal
    reason: str


@dataclass(frozen=True)
class MultiHopPropagationAssessment:
    state: PathState
    origin_asset: str
    target_asset: str
    cumulative_beta: Decimal
    cumulative_confidence: Decimal
    open_hops: tuple[tuple[str, str], ...]
    priced_hops: tuple[tuple[str, str], ...]
    blocked_hops: tuple[tuple[str, str], ...]
    residual_size_multiplier: Decimal
    hops: tuple[PropagationHopAssessment, ...]
    reason: str


def assess_multihop_path(
    path: Sequence[PropagationHopInput],
    *,
    min_cumulative_confidence: Decimal = Decimal("0.35"),
) -> MultiHopPropagationAssessment:
    """Evaluate a calibrated multi-hop macro/crypto transmission chain.

    Each hop keeps its own lag/amplitude state. A priced upstream hop does not imply the
    downstream hop is priced. A late/directionally invalid hop breaks the path, while an
    evidence-poor hop makes the path INSUFFICIENT rather than falsely diagnosing breakage.
    """
    if not path:
        return MultiHopPropagationAssessment(
            "INSUFFICIENT", "", "", Decimal("0"), Decimal("0"), (), (), (), Decimal("0"), (), "empty propagation path"
        )

    origin = path[0].profile.source_asset
    target = path[-1].profile.target_asset
    cumulative_beta = Decimal("1")
    cumulative_confidence = Decimal("1")
    hop_results: list[PropagationHopAssessment] = []
    open_hops: list[tuple[str, str]] = []
    priced_hops: list[tuple[str, str]] = []
    blocked_hops: list[tuple[str, str]] = []
    insufficient_hops: list[tuple[str, str]] = []
    residual_multiplier = Decimal("1")

    for hop in path:
        profile = hop.profile
        cumulative_beta *= profile.expected_beta
        cumulative_confidence *= max(Decimal("0"), min(Decimal("1"), profile.confidence))
        assessment: CrossAssetTransmissionAssessment = assess_transmission_window(
            profile,
            source_impulse_bps=hop.source_impulse_bps,
            realized_target_bps=hop.realized_target_bps,
            elapsed_steps=hop.elapsed_steps,
        )
        pair = (profile.source_asset, profile.target_asset)
        hop_results.append(
            PropagationHopAssessment(
                profile.source_asset,
                profile.target_asset,
                assessment.state,
                assessment.expected_target_bps,
                assessment.realized_target_bps,
                assessment.completion_ratio,
                assessment.size_multiplier,
                profile.confidence,
                assessment.reason,
            )
        )

        if assessment.state == "INSUFFICIENT":
            insufficient_hops.append(pair)
            residual_multiplier = Decimal("0")
            break
        if assessment.state == "LATE":
            blocked_hops.append(pair)
            residual_multiplier = Decimal("0")
            break
        if assessment.state == "ALREADY_PRICED":
            priced_hops.append(pair)
            continue
        open_hops.append(pair)
        residual_multiplier = min(residual_multiplier, assessment.size_multiplier)

    if insufficient_hops or cumulative_confidence < min_cumulative_confidence:
        return MultiHopPropagationAssessment(
            "INSUFFICIENT", origin, target, cumulative_beta, cumulative_confidence,
            tuple(open_hops), tuple(priced_hops), tuple(insufficient_hops), Decimal("0"), tuple(hop_results),
            "at least one hop lacks trusted evidence or cumulative path confidence is below threshold",
        )

    if blocked_hops:
        return MultiHopPropagationAssessment(
            "BROKEN", origin, target, cumulative_beta, cumulative_confidence,
            tuple(open_hops), tuple(priced_hops), tuple(blocked_hops), Decimal("0"), tuple(hop_results),
            "at least one transmission hop is late or directionally invalid; downstream path is broken",
        )

    if not open_hops and priced_hops:
        return MultiHopPropagationAssessment(
            "FULLY_PRICED", origin, target, cumulative_beta, cumulative_confidence,
            (), tuple(priced_hops), (), Decimal("0"), tuple(hop_results),
            "all calibrated hops have already transmitted most of their expected move",
        )

    if priced_hops and open_hops:
        return MultiHopPropagationAssessment(
            "PARTIAL", origin, target, cumulative_beta, cumulative_confidence,
            tuple(open_hops), tuple(priced_hops), (), residual_multiplier, tuple(hop_results),
            "upstream hops are priced while downstream propagation remains open",
        )

    return MultiHopPropagationAssessment(
        "OPEN", origin, target, cumulative_beta, cumulative_confidence,
        tuple(open_hops), (), (), residual_multiplier, tuple(hop_results),
        "multi-hop propagation remains open across the calibrated path",
    )
