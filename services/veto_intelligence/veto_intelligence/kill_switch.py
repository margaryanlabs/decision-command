from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable


@dataclass(frozen=True)
class KillSwitchState:
    active: bool
    reason: str | None
    activated_at: datetime | None


class KillSwitch:
    def __init__(self) -> None:
        self._active = False
        self._reason: str | None = None
        self._activated_at: datetime | None = None

    @property
    def state(self) -> KillSwitchState:
        return KillSwitchState(self._active, self._reason, self._activated_at)

    def activate(self, reason: str) -> KillSwitchState:
        if not reason.strip():
            raise ValueError("kill switch activation requires a reason")
        if not self._active:
            self._active = True
            self._reason = reason.strip()
            self._activated_at = datetime.now(timezone.utc)
        return self.state

    def clear(self, *, recovery_verified: bool) -> KillSwitchState:
        if not recovery_verified:
            raise PermissionError("kill switch cannot be cleared before recovery is verified")
        self._active = False
        self._reason = None
        self._activated_at = None
        return self.state

    def assert_clear(self) -> None:
        if self._active:
            raise PermissionError(f"Global execution kill switch active: {self._reason or 'unspecified'}")


def should_trip_kill_switch(
    *,
    private_stream_stale: bool,
    reconciliation_mismatch: bool,
    unprotected_position: bool,
    venue_critical: bool,
    daily_loss_breached: bool,
    proof_revoked: bool,
    unknown_order_count: int,
) -> tuple[bool, str | None]:
    checks: Iterable[tuple[bool, str]] = (
        (proof_revoked, "proof-of-edge eligibility revoked"),
        (daily_loss_breached, "daily loss circuit breaker breached"),
        (unprotected_position, "open position has no verified protective stop"),
        (reconciliation_mismatch, "exchange/local account reconciliation mismatch"),
        (private_stream_stale, "private execution stream stale"),
        (venue_critical, "execution venue critical/degraded"),
        (unknown_order_count > 0, f"{unknown_order_count} order(s) in UNKNOWN state"),
    )
    for condition, reason in checks:
        if condition:
            return True, reason
    return False, None
