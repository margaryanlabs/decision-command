from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

PortabilityState = Literal["LOCAL_ONLY", "PARTIAL_TRANSFER", "LOCAL_PROBATION", "BLOCKED"]

@dataclass(frozen=True)
class VenueMicrostructure:
    venue: str
    spread_bps: Decimal
    depth_score: Decimal
    fee_bps: Decimal
    latency_ms: Decimal
    fill_quality: Decimal
    provenance_hash: str

@dataclass(frozen=True)
class VenueCalibrationTransfer:
    state: PortabilityState
    similarity_score: Decimal
    knowledge_weight: Decimal
    participation_cap: Decimal
    slippage_multiplier: Decimal
    impact_multiplier: Decimal
    reason: str


def assess_venue_calibration_portability(
    *,
    source: VenueMicrostructure,
    target: VenueMicrostructure,
    source_slippage_multiplier: Decimal,
    source_impact_multiplier: Decimal,
    upstream_participation_cap: Decimal,
    target_local_observations: int,
    target_independent_windows: int,
    provenance_valid: bool = True,
    min_similarity: Decimal = Decimal("0.70"),
    probation_similarity: Decimal = Decimal("0.85"),
) -> VenueCalibrationTransfer:
    if source.venue == target.venue:
        return _blocked("cross-venue transfer requires different source and target venues")
    if not provenance_valid or not source.provenance_hash or not target.provenance_hash or source.provenance_hash == target.provenance_hash:
        return _blocked("venue microstructure provenance is invalid or non-independent")
    if upstream_participation_cap < 0:
        raise ValueError("upstream_participation_cap must be non-negative")

    similarity = _similarity(source, target)
    conservative_slip = max(Decimal("1"), source_slippage_multiplier)
    conservative_impact = max(Decimal("1"), source_impact_multiplier)

    if similarity < min_similarity:
        return VenueCalibrationTransfer("LOCAL_ONLY", similarity, Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), "target venue microstructure is too different; rebuild calibration locally")

    # Transfer is deliberately haircutted. Similarity can bootstrap priors, never full trust.
    weight = min(Decimal("0.50"), max(Decimal("0.10"), (similarity - min_similarity) / Decimal("0.30") * Decimal("0.50")))
    transferred_slip = Decimal("1") + (conservative_slip - Decimal("1")) * weight
    transferred_impact = Decimal("1") + (conservative_impact - Decimal("1")) * weight

    if target_local_observations < 20 or target_independent_windows < 3:
        return VenueCalibrationTransfer("PARTIAL_TRANSFER", similarity, weight, min(upstream_participation_cap, Decimal("0.01")), transferred_slip, transferred_impact, "similar venue knowledge may seed a prior, but target venue still requires local shadow evidence")

    if similarity < probation_similarity or target_local_observations < 50 or target_independent_windows < 5:
        return VenueCalibrationTransfer("LOCAL_PROBATION", similarity, weight, min(upstream_participation_cap, Decimal("0.025")), transferred_slip, transferred_impact, "target venue has local evidence but remains in venue-specific probation")

    # Even high similarity never restores the source cap directly; normal local promotion governs further scale.
    return VenueCalibrationTransfer("LOCAL_PROBATION", similarity, weight, min(upstream_participation_cap, Decimal("0.05")), transferred_slip, transferred_impact, "high microstructure similarity plus local evidence permits bounded local probation only")


def _similarity(a: VenueMicrostructure, b: VenueMicrostructure) -> Decimal:
    components = [
        _ratio_similarity(a.spread_bps, b.spread_bps),
        _ratio_similarity(a.depth_score, b.depth_score),
        _ratio_similarity(a.fee_bps, b.fee_bps),
        _ratio_similarity(a.latency_ms, b.latency_ms),
        _ratio_similarity(a.fill_quality, b.fill_quality),
    ]
    return sum(components, Decimal("0")) / Decimal(len(components))


def _ratio_similarity(x: Decimal, y: Decimal) -> Decimal:
    if x < 0 or y < 0:
        return Decimal("0")
    if x == 0 and y == 0:
        return Decimal("1")
    high = max(x, y)
    if high == 0:
        return Decimal("1")
    return min(x, y) / high


def _blocked(reason: str) -> VenueCalibrationTransfer:
    return VenueCalibrationTransfer("BLOCKED", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("1"), Decimal("1"), reason)
