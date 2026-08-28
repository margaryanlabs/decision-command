from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable
from uuid import UUID, uuid5

from .intelligence_corroboration import effective_weight, source_independence_report
from .intelligence_officer import Evidence, IntelligenceRequirement


COLLECTION_TASK_NAMESPACE = UUID("9e58c72f-3c8f-49fc-8a3f-07d214fc1567")
HIGH_CORROBORATION_FAMILIES = {
    "macro",
    "events",
    "flows",
    "positioning",
    "filings",
    "credit",
    "insiders",
    "capital_markets",
    "regulatory",
    "onchain",
}


@dataclass(frozen=True, slots=True)
class CollectionTaskPlan:
    task_key: str
    requirement_id: str
    family: str
    task_kind: str
    state: str
    objective: str
    reason: str
    priority: float
    desired_independent_lineages: int
    current_independent_lineages: int
    fresh_evidence_count: int


def _task_key(mission_id: str, requirement_id: str, family: str) -> str:
    return str(uuid5(COLLECTION_TASK_NAMESPACE, f"{mission_id}:{requirement_id}:{family}"))


def _desired_lineages(family: str, materiality: float) -> int:
    if family in HIGH_CORROBORATION_FAMILIES and materiality >= 0.80:
        return 2
    return 1


def build_collection_tasks(
    mission_id: str,
    requirements: Iterable[IntelligenceRequirement],
    evidence: Iterable[Evidence],
    *,
    supported_families: Iterable[str],
    now: datetime | None = None,
) -> tuple[CollectionTaskPlan, ...]:
    """Generate deterministic collection tasking from mission gaps.

    SATISFIED here means collection objective, not hypothesis truth. High-risk
    narrative/context families ask for a second upstream lineage when possible;
    low-latency market sensor families can be satisfied by one authoritative
    collector. BLOCKED explicitly means no configured collector exists.
    """
    now = now or datetime.now(timezone.utc)
    evidence_rows = tuple(evidence)
    capabilities = {family for family in supported_families if family}
    tasks: list[CollectionTaskPlan] = []

    for requirement in requirements:
        for family in requirement.evidence_families:
            desired = _desired_lineages(family, requirement.materiality)
            fresh = tuple(
                row for row in evidence_rows
                if row.family == family and effective_weight(row, now) >= 0.04
            )
            report = source_independence_report(fresh, now=now)
            current = report.independent_lineages
            supported = family in capabilities

            if not supported:
                kind = "UNBLOCK_SOURCE"
                state = "BLOCKED"
                reason = f"No configured collector can currently provide {family} evidence."
            elif not fresh:
                kind = "FRESHEN"
                state = "OPEN"
                reason = f"Collector exists for {family}, but no sufficiently fresh evidence is available."
            elif current < desired:
                kind = "CORROBORATE"
                state = "OPEN"
                reason = (
                    f"{len(fresh)} fresh record(s) collapse to {current} independent upstream lineage(s); "
                    f"target is {desired} for this material {family} requirement."
                )
            else:
                kind = "MONITOR"
                state = "SATISFIED"
                reason = (
                    f"Fresh {family} evidence has {current} independent upstream lineage(s), "
                    f"meeting the collection target of {desired}."
                )

            gap = max(0, desired - current)
            freshness_gap = 1.0 if not fresh else 0.0
            blocked_gap = 1.0 if not supported else 0.0
            priority = min(
                1.0,
                requirement.materiality
                * (0.45 + 0.25 * gap + 0.18 * freshness_gap + 0.20 * blocked_gap),
            )
            if state == "SATISFIED":
                priority = max(0.10, requirement.materiality * 0.22)

            tasks.append(CollectionTaskPlan(
                task_key=_task_key(mission_id, requirement.requirement_id, family),
                requirement_id=requirement.requirement_id,
                family=family,
                task_kind=kind,
                state=state,
                objective=requirement.question,
                reason=reason,
                priority=round(priority, 4),
                desired_independent_lineages=desired,
                current_independent_lineages=current,
                fresh_evidence_count=len(fresh),
            ))

    return tuple(sorted(
        tasks,
        key=lambda task: (
            0 if task.state == "BLOCKED" else 1 if task.state == "OPEN" else 2,
            -task.priority,
            task.family,
            task.task_key,
        ),
    ))
