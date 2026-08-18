from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256

from .exchange_adapter import ExecutionMode, ExecutionPermission


ASSISTED_EXECUTION_VERSION = "assisted-execution-v1"


@dataclass(slots=True, frozen=True)
class ExecutionApproval:
    approval_id: str
    decision_id: str
    user_id: str
    approved_notional_usd: float
    approved_at: datetime
    expires_at: datetime
    revoked: bool = False

    def active(self, now: datetime | None = None) -> bool:
        now = now or datetime.now(timezone.utc)
        return not self.revoked and self.approved_at <= now < self.expires_at


def deterministic_approval_id(
    *, decision_id: str, user_id: str, approved_at: datetime
) -> str:
    raw = f"{decision_id}|{user_id}|{approved_at.isoformat()}"
    return "appr_" + sha256(raw.encode("utf-8")).hexdigest()[:20]


def permission_from_approval(
    approval: ExecutionApproval,
    *,
    now: datetime | None = None,
) -> ExecutionPermission:
    if not approval.active(now):
        return ExecutionPermission(ExecutionMode.ASSISTED, False)
    return ExecutionPermission(
        ExecutionMode.ASSISTED,
        True,
        approval_id=approval.approval_id,
        maximum_notional_usd=approval.approved_notional_usd,
    )
