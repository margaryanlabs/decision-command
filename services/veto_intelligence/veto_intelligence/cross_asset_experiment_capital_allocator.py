from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

AllocatorState = Literal["ALLOCATED", "PARTIAL", "ZERO", "BLOCKED"]
ResearchStatus = Literal["ACTIVE", "WATCH", "CONFIRM_ONLY", "HARM", "FUTILITY", "LOCKED", "INVALID"]


@dataclass(frozen=True)
class ResearchCapitalRequest:
    experiment_id: str
    family_id: str
    requested_multiplier: Decimal
    upstream_cap: Decimal
    posterior_superiority: Decimal
    expected_net_edge_bps: Decimal
    reliability: Decimal
    independent_periods: int
    status: ResearchStatus = "ACTIVE"
    priority_boost: Decimal = Decimal("0")


@dataclass(frozen=True)
class ResearchCapitalAllocation:
    experiment_id: str
    family_id: str
    state: AllocatorState
    requested_multiplier: Decimal
    allocated_multiplier: Decimal
    quality_score: Decimal
    reason: str


@dataclass(frozen=True)
class ResearchCapitalPlan:
    global_budget: Decimal
    used_budget: Decimal
    remaining_budget: Decimal
    allocations: tuple[ResearchCapitalAllocation, ...]
    reason: str


def _clamp01(value: Decimal) -> Decimal:
    return max(Decimal("0"), min(Decimal("1"), Decimal(value)))


def _quality_score(request: ResearchCapitalRequest) -> Decimal:
    posterior = _clamp01((Decimal(request.posterior_superiority) - Decimal("0.50")) / Decimal("0.50"))
    edge = _clamp01(Decimal(request.expected_net_edge_bps) / Decimal("5"))
    reliability = _clamp01(Decimal(request.reliability))
    periods = _clamp01(Decimal(request.independent_periods) / Decimal("5"))
    score = (
        Decimal("0.35") * posterior
        + Decimal("0.30") * edge
        + Decimal("0.25") * reliability
        + Decimal("0.10") * periods
        + Decimal(request.priority_boost)
    )
    if request.status == "WATCH":
        score *= Decimal("0.70")
    elif request.status == "CONFIRM_ONLY":
        score *= Decimal("0.55")
    return _clamp01(score)


def allocate_research_capital(
    requests: Sequence[ResearchCapitalRequest],
    *,
    global_budget: Decimal = Decimal("0.15"),
    max_per_experiment: Decimal = Decimal("0.05"),
    max_per_family: Decimal = Decimal("0.08"),
    watch_cap: Decimal = Decimal("0.025"),
    confirm_only_cap: Decimal = Decimal("0.02"),
    min_quality_score: Decimal = Decimal("0.25"),
) -> ResearchCapitalPlan:
    """Allocate a bounded global SHADOW research-risk pool across experiments.

    Local gates may request research capital, but this allocator is the final portfolio-level
    ceiling. It never increases an upstream cap, never allocates above the global/family
    budgets, and assigns zero to invalid, harmful, futile, locked, or duplicated experiments.
    """
    budget = max(Decimal("0"), Decimal(global_budget))
    per_experiment = max(Decimal("0"), Decimal(max_per_experiment))
    per_family = max(Decimal("0"), Decimal(max_per_family))
    hard_zero = {"HARM", "FUTILITY", "LOCKED", "INVALID"}
    id_counts = Counter(request.experiment_id for request in requests)

    scored: list[tuple[Decimal, ResearchCapitalRequest]] = []
    blocked: list[ResearchCapitalAllocation] = []

    for request in requests:
        if id_counts[request.experiment_id] > 1:
            blocked.append(
                ResearchCapitalAllocation(
                    request.experiment_id,
                    request.family_id,
                    "BLOCKED",
                    Decimal(request.requested_multiplier),
                    Decimal("0"),
                    Decimal("0"),
                    "duplicate experiment_id invalidates every request with that id in this allocation cycle",
                )
            )
            continue

        if request.status in hard_zero:
            blocked.append(
                ResearchCapitalAllocation(
                    request.experiment_id,
                    request.family_id,
                    "ZERO",
                    Decimal(request.requested_multiplier),
                    Decimal("0"),
                    Decimal("0"),
                    f"research status {request.status} is not eligible for capital",
                )
            )
            continue

        score = _quality_score(request)
        if score < min_quality_score:
            blocked.append(
                ResearchCapitalAllocation(
                    request.experiment_id,
                    request.family_id,
                    "ZERO",
                    Decimal(request.requested_multiplier),
                    Decimal("0"),
                    score,
                    "quality score is below the global research allocation floor",
                )
            )
            continue
        scored.append((score, request))

    scored.sort(key=lambda x: (-x[0], x[1].experiment_id))
    remaining = budget
    family_used: dict[str, Decimal] = {}
    allocations: list[ResearchCapitalAllocation] = []

    for score, request in scored:
        requested = max(Decimal("0"), Decimal(request.requested_multiplier))
        upstream = max(Decimal("0"), Decimal(request.upstream_cap))
        local_cap = min(requested, upstream, per_experiment)
        if request.status == "WATCH":
            local_cap = min(local_cap, Decimal(watch_cap))
        elif request.status == "CONFIRM_ONLY":
            local_cap = min(local_cap, Decimal(confirm_only_cap))

        family_remaining = max(Decimal("0"), per_family - family_used.get(request.family_id, Decimal("0")))
        allocated = min(local_cap, remaining, family_remaining)
        family_used[request.family_id] = family_used.get(request.family_id, Decimal("0")) + allocated
        remaining -= allocated

        if allocated <= 0:
            state: AllocatorState = "ZERO"
            reason = "global or family research-risk budget is exhausted"
        elif allocated < requested:
            state = "PARTIAL"
            reason = "allocation was reduced by upstream, experiment, family, or global research-risk caps"
        else:
            state = "ALLOCATED"
            reason = "request fits all global research-risk constraints"

        allocations.append(
            ResearchCapitalAllocation(
                request.experiment_id,
                request.family_id,
                state,
                requested,
                allocated,
                score,
                reason,
            )
        )

    all_allocations = tuple(sorted(blocked + allocations, key=lambda x: (x.experiment_id, x.family_id)))
    used = budget - remaining
    return ResearchCapitalPlan(
        budget,
        used,
        remaining,
        all_allocations,
        "global SHADOW research capital allocated by evidence quality under hard portfolio and family caps",
    )
