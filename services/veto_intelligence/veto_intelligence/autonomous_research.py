from __future__ import annotations

from dataclasses import dataclass


AUTONOMOUS_RESEARCH_VERSION = "fio-autonomous-research-v1"


@dataclass(frozen=True, slots=True)
class ResearchRequirement:
    requirement_id: str
    family: str
    state: str
    fresh_evidence_count: int
    independent_lineages: int
    desired_independent_lineages: int


@dataclass(frozen=True, slots=True)
class ResearchTask:
    task_type: str
    priority: int
    requirement_id: str | None
    objective: str
    stop_condition: str
    version: str = AUTONOMOUS_RESEARCH_VERSION


@dataclass(frozen=True, slots=True)
class ResearchState:
    fio_state: str
    dominant_hypothesis_probability: float
    second_hypothesis_probability: float
    red_team_disagreement: float
    contradiction_count: int
    unknown_unknown_count: int
    source_independence: float


def plan_research_cycle(requirements: tuple[ResearchRequirement, ...], state: ResearchState) -> tuple[ResearchTask, ...]:
    tasks: list[ResearchTask] = []

    for req in requirements:
        normalized = req.state.upper()
        if normalized == "BLOCKED":
            tasks.append(ResearchTask(
                "UNBLOCK_SOURCE",
                100,
                req.requirement_id,
                f"Activate or license a collector for {req.family}; do not infer absence from missing data.",
                "A fresh observation from the required family is persisted with provenance.",
            ))
            continue
        if normalized == "OPEN" and req.fresh_evidence_count == 0:
            tasks.append(ResearchTask(
                "FRESHEN",
                90,
                req.requirement_id,
                f"Collect fresh {req.family} evidence for the current mission horizon.",
                "At least one fresh, time-trusted observation is available.",
            ))
        if req.independent_lineages < req.desired_independent_lineages:
            tasks.append(ResearchTask(
                "CORROBORATE",
                85,
                req.requirement_id,
                f"Find an independent upstream source for {req.family}; syndicated copies do not count.",
                f"Independent lineages reach {req.desired_independent_lineages}.",
            ))

    spread = abs(state.dominant_hypothesis_probability - state.second_hypothesis_probability)
    if state.contradiction_count > 0:
        tasks.append(ResearchTask(
            "RESOLVE_CONTRADICTION",
            96,
            None,
            "Investigate the highest-materiality contradiction and identify which observation would falsify each explanation.",
            "Contradiction is resolved, downgraded, or explicitly remains unknown with bounded confidence.",
        ))
    if spread < 0.15:
        tasks.append(ResearchTask(
            "DISCRIMINATE_HYPOTHESES",
            92,
            None,
            "Collect evidence that has opposite expected signs under the two leading hypotheses.",
            "The leading hypotheses separate by at least 15 percentage points or remain explicitly unresolved.",
        ))
    if state.red_team_disagreement >= 0.55:
        tasks.append(ResearchTask(
            "RED_TEAM",
            94,
            None,
            "Attack the dominant explanation using the strongest competing interpretation and search for missing downside evidence.",
            "Red-team disagreement falls below threshold or the mission is downgraded to WAIT/VETO.",
        ))
    if state.source_independence < 0.60:
        tasks.append(ResearchTask(
            "SOURCE_DIVERSIFICATION",
            93,
            None,
            "Reduce source-lineage concentration before increasing confidence.",
            "Source independence reaches 0.60 or confidence is capped and decision remains fail-closed.",
        ))
    if state.unknown_unknown_count > 0:
        tasks.append(ResearchTask(
            "INVESTIGATE_ANOMALY",
            88,
            None,
            "Investigate the highest-novelty unknown-unknown lead without assuming causality.",
            "The lead is explained, falsified, or promoted to a named hypothesis with evidence lineage.",
        ))

    if not tasks:
        tasks.append(ResearchTask(
            "MONITOR",
            20,
            None,
            "Maintain fresh evidence and watch for regime, relationship or contradiction breaks.",
            "A material state change or mission reassessment trigger occurs.",
        ))
    return tuple(sorted(tasks, key=lambda row: (-row.priority, row.task_type, row.requirement_id or "")))
