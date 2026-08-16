from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Literal

ReentryState = Literal["BLOCKED", "COOLDOWN", "SHADOW_REQUALIFY", "READY"]


@dataclass(frozen=True)
class CanaryReentryAssessment:
    change_id: str
    state: ReentryState
    max_allocation: Decimal
    reason: str


def assess_canary_reentry(
    *,
    change_id: str,
    rollback_at: datetime | None,
    now: datetime,
    fresh_shadow_episodes: int,
    independent_windows: int,
    provenance_valid: bool,
    safety_revalidated: bool,
    min_cooldown: timedelta = timedelta(hours=6),
    min_shadow_episodes: int = 50,
    min_windows: int = 4,
) -> CanaryReentryAssessment:
    if not provenance_valid or not safety_revalidated:
        return CanaryReentryAssessment(change_id, "BLOCKED", Decimal("0"), "re-entry requires valid provenance and safety revalidation")
    if rollback_at is None:
        return CanaryReentryAssessment(change_id, "READY", Decimal("0"), "no prior rollback recorded")

    now_utc = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    rb_utc = rollback_at if rollback_at.tzinfo else rollback_at.replace(tzinfo=timezone.utc)
    if now_utc - rb_utc < min_cooldown:
        return CanaryReentryAssessment(change_id, "COOLDOWN", Decimal("0"), "rollback cooldown has not elapsed")
    if fresh_shadow_episodes < min_shadow_episodes or independent_windows < min_windows:
        return CanaryReentryAssessment(change_id, "SHADOW_REQUALIFY", Decimal("0"), "fresh post-rollback SHADOW evidence is insufficient")
    return CanaryReentryAssessment(change_id, "READY", Decimal("0"), "post-rollback SHADOW requalification passed; canary may restart from SHADOW only")
