from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Callable, Sequence

from .event_policy_specialization import EventPolicyEvidence, EventPolicySelection, EventRegime, select_event_policy


@dataclass(frozen=True)
class RuntimePolicyDecision:
    decision: str
    policy_id: str | None
    allocation_cap: Decimal
    source: str
    reason: str


def route_policy_for_event(
    event_regime: EventRegime,
    event_evidence: Sequence[EventPolicyEvidence],
    *,
    normal_selector: Callable[[], RuntimePolicyDecision],
) -> RuntimePolicyDecision:
    if event_regime == "NORMAL":
        return normal_selector()

    selected: EventPolicySelection = select_event_policy(event_regime, event_evidence)
    return RuntimePolicyDecision(
        decision=selected.decision,
        policy_id=selected.policy_id,
        allocation_cap=selected.allocation_cap,
        source="EVENT_POLICY",
        reason=selected.reason,
    )
