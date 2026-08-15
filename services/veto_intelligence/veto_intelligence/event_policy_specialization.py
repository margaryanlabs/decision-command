from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

EventRegime = Literal[
    "NORMAL",
    "CPI",
    "FOMC",
    "NFP",
    "LIQUIDATION_CASCADE",
    "VENUE_OUTAGE",
    "FUNDING_SHOCK",
    "OTHER_SHOCK",
]
PolicyRole = Literal["CHAMPION", "CHALLENGER"]
Decision = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class EventPolicyEvidence:
    policy_id: str
    event_regime: EventRegime
    role: PolicyRole
    eval_n: int
    holdout_windows: int
    mean_edge_bps: Decimal
    win_rate: Decimal
    max_drawdown_bps: Decimal
    recent_edge_bps: Decimal
    liquidity_pass_rate: Decimal


@dataclass(frozen=True)
class EventPolicySelection:
    decision: Decision
    policy_id: str | None
    allocation_cap: Decimal
    reason: str


def select_event_policy(
    event_regime: EventRegime,
    evidence: Sequence[EventPolicyEvidence],
    *,
    min_eval_n: int = 80,
    min_holdout_windows: int = 3,
) -> EventPolicySelection:
    # Normal market policy selection is handled by the regular context-policy stack.
    if event_regime == "NORMAL":
        return EventPolicySelection("NO_TRADE", None, Decimal("0"), "normal regime must use general context-policy selector")

    # Venue outage is not a tradable specialization: execution quality itself is impaired.
    if event_regime == "VENUE_OUTAGE":
        return EventPolicySelection("NO_TRADE", None, Decimal("0"), "venue outage forbids event-policy activation")

    candidates = [
        e for e in evidence
        if e.event_regime == event_regime
        and e.eval_n >= min_eval_n
        and e.holdout_windows >= min_holdout_windows
        and e.mean_edge_bps > 0
        and e.recent_edge_bps > 0
        and e.win_rate >= Decimal("0.52")
        and e.liquidity_pass_rate >= Decimal("0.95")
    ]
    if not candidates:
        return EventPolicySelection("NO_TRADE", None, Decimal("0"), "no event-specialized policy has sufficient independent evidence")

    candidates.sort(key=lambda e: (e.role == "CHAMPION", e.mean_edge_bps, e.eval_n), reverse=True)
    best = candidates[0]

    # Event policies are intentionally more constrained than normal policies.
    if best.role == "CHALLENGER":
        return EventPolicySelection("REDUCE", best.policy_id, Decimal("0.05"), "event challenger receives bounded SHADOW allocation only")

    # Even a champion is capped because event distributions are sparse and tail-heavy.
    cap = Decimal("0.25")
    if abs(best.max_drawdown_bps) >= Decimal("300"):
        cap = Decimal("0.10")
    return EventPolicySelection("ALLOW", best.policy_id, cap, "event-specialized SHADOW champion selected with shock risk cap")
