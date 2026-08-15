from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from statistics import median
from typing import Literal, Sequence

FragmentationState = Literal["CLEAR", "WATCH", "FRAGMENTED"]
VenueState = Literal["ELIGIBLE", "WATCH", "EXCLUDE"]


@dataclass(frozen=True)
class VenueShockSnapshot:
    exchange: str
    mid_price: Decimal
    index_price: Decimal | None
    book_age_ms: int
    spread_bps: Decimal
    depth_ratio: Decimal


@dataclass(frozen=True)
class VenueFragmentationAssessment:
    exchange: str
    state: VenueState
    price_divergence_bps: Decimal
    basis_dislocation_bps: Decimal | None
    book_age_ms: int
    reason: str


@dataclass(frozen=True)
class ShockFragmentationAssessment:
    state: FragmentationState
    consensus_price: Decimal | None
    max_pairwise_divergence_bps: Decimal
    venues: tuple[VenueFragmentationAssessment, ...]
    reason: str


def _bps(a: Decimal, b: Decimal) -> Decimal:
    if b <= 0:
        return Decimal("99999")
    return abs(a - b) / b * Decimal("10000")


def assess_shock_fragmentation(
    snapshots: Sequence[VenueShockSnapshot],
    *,
    max_book_age_ms: int = 1500,
    hard_book_age_ms: int = 4000,
    watch_divergence_bps: Decimal = Decimal("12"),
    hard_divergence_bps: Decimal = Decimal("30"),
    hard_basis_bps: Decimal = Decimal("40"),
) -> ShockFragmentationAssessment:
    valid = [s for s in snapshots if s.mid_price > 0]
    if len(valid) < 2:
        venues = tuple(
            VenueFragmentationAssessment(s.exchange, "EXCLUDE", Decimal("0"), None, s.book_age_ms, "insufficient cross-venue consensus evidence")
            for s in snapshots
        )
        return ShockFragmentationAssessment("FRAGMENTED", None, Decimal("0"), venues, "fewer than two valid venues; fail closed")

    consensus = Decimal(str(median([s.mid_price for s in valid])))
    mids = [s.mid_price for s in valid]
    max_pairwise = max((_bps(a, b) for i, a in enumerate(mids) for b in mids[i + 1 :]), default=Decimal("0"))

    assessed: list[VenueFragmentationAssessment] = []
    any_excluded = False
    any_watch = False
    for s in snapshots:
        if s.mid_price <= 0:
            assessed.append(VenueFragmentationAssessment(s.exchange, "EXCLUDE", Decimal("99999"), None, s.book_age_ms, "invalid venue mid price"))
            any_excluded = True
            continue
        divergence = _bps(s.mid_price, consensus)
        basis = _bps(s.mid_price, s.index_price) if s.index_price is not None and s.index_price > 0 else None
        reasons: list[str] = []
        state: VenueState = "ELIGIBLE"
        if s.book_age_ms >= hard_book_age_ms:
            state = "EXCLUDE"; reasons.append("book is stale beyond hard limit")
        elif s.book_age_ms > max_book_age_ms:
            state = "WATCH"; reasons.append("book age is elevated")
        if divergence >= hard_divergence_bps:
            state = "EXCLUDE"; reasons.append("venue price is detached from cross-venue consensus")
        elif divergence >= watch_divergence_bps and state != "EXCLUDE":
            state = "WATCH"; reasons.append("venue price divergence is elevated")
        if basis is not None and basis >= hard_basis_bps:
            state = "EXCLUDE"; reasons.append("venue basis is severely dislocated")
        if s.depth_ratio < Decimal("0.25"):
            state = "EXCLUDE"; reasons.append("venue depth is severely depleted")
        elif s.depth_ratio < Decimal("0.50") and state == "ELIGIBLE":
            state = "WATCH"; reasons.append("venue depth is thin")
        if state == "EXCLUDE":
            any_excluded = True
        elif state == "WATCH":
            any_watch = True
        assessed.append(VenueFragmentationAssessment(s.exchange, state, divergence, basis, s.book_age_ms, "; ".join(reasons) or "venue aligned with shock consensus"))

    eligible_count = sum(1 for v in assessed if v.state != "EXCLUDE")
    if eligible_count < 2 or max_pairwise >= hard_divergence_bps * Decimal("2"):
        state: FragmentationState = "FRAGMENTED"
        reason = "cross-venue market is too fragmented for reliable event routing"
    elif any_excluded or any_watch or max_pairwise >= watch_divergence_bps:
        state = "WATCH"
        reason = "cross-venue divergence exists; route only through surviving aligned venues"
    else:
        state = "CLEAR"
        reason = "venues are sufficiently aligned for event routing"
    return ShockFragmentationAssessment(state, consensus, max_pairwise, tuple(assessed), reason)
