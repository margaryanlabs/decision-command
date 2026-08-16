from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal, Sequence

ReobserveState = Literal["FRESH", "STALE", "CONTAMINATED", "INSUFFICIENT"]


@dataclass(frozen=True)
class LiquiditySnapshot:
    snapshot_id: str
    observed_at: datetime
    visible_depth_usd: Decimal
    recent_volume_usd: Decimal
    spread_bps: Decimal
    expected_slippage_bps: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class UnwindReobservationDecision:
    state: ReobserveState
    allow_next_batch: bool
    max_age_seconds: int
    reason: str


def evaluate_unwind_reobservation(
    *,
    snapshots: Sequence[LiquiditySnapshot],
    now: datetime | None = None,
    max_age_seconds: int = 15,
) -> UnwindReobservationDecision:
    """Require a fresh unique liquidity snapshot before each unwind batch."""
    if max_age_seconds <= 0:
        raise ValueError("max_age_seconds must be positive")
    if not snapshots:
        return UnwindReobservationDecision("INSUFFICIENT", False, max_age_seconds, "no liquidity snapshot available")

    ids = [s.snapshot_id for s in snapshots]
    provenance = [s.provenance_hash for s in snapshots]
    if len(ids) != len(set(ids)) or len(provenance) != len(set(provenance)):
        return UnwindReobservationDecision(
            "CONTAMINATED", False, max_age_seconds,
            "snapshot id or provenance was reused across unwind batches",
        )
    if any(not s.provenance_hash for s in snapshots):
        return UnwindReobservationDecision("CONTAMINATED", False, max_age_seconds, "missing liquidity provenance")

    current = now or datetime.now(timezone.utc)
    latest = max(snapshots, key=lambda s: s.observed_at)
    observed_at = latest.observed_at
    if observed_at.tzinfo is None:
        observed_at = observed_at.replace(tzinfo=timezone.utc)
    age = (current - observed_at).total_seconds()
    if age < 0:
        return UnwindReobservationDecision("CONTAMINATED", False, max_age_seconds, "liquidity snapshot is from the future")
    if age > max_age_seconds:
        return UnwindReobservationDecision("STALE", False, max_age_seconds, f"latest liquidity snapshot age={age:.1f}s")

    return UnwindReobservationDecision("FRESH", True, max_age_seconds, "fresh unique liquidity snapshot permits next unwind batch")
