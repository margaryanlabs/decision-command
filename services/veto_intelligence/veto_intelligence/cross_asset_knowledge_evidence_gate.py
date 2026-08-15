from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_research_knowledge_graph import KnowledgeEvidence

OutcomeDecision = Literal["PASS", "REFUTE", "INCONCLUSIVE", "INVALID"]


@dataclass(frozen=True)
class GovernedExperimentOutcome:
    evidence_id: str
    hypothesis_id: str
    experiment_id: str
    context_key: str
    decision: OutcomeDecision
    posterior_strength: Decimal
    effect_bps: Decimal
    independent_periods: int
    provenance_hash: str
    multiplicity_pass: bool
    sequential_valid: bool
    provenance_valid: bool
    censoring_pass: bool
    balance_pass: bool


def outcome_to_knowledge_evidence(outcome: GovernedExperimentOutcome) -> KnowledgeEvidence | None:
    """Admit only governance-clean experiment outcomes into the knowledge graph."""
    if outcome.decision in {"INCONCLUSIVE", "INVALID"}:
        return None
    if not (
        outcome.multiplicity_pass
        and outcome.sequential_valid
        and outcome.provenance_valid
        and outcome.censoring_pass
        and outcome.balance_pass
    ):
        return None
    if not outcome.provenance_hash or outcome.independent_periods < 2:
        return None
    direction = "SUPPORT" if outcome.decision == "PASS" else "REFUTE"
    return KnowledgeEvidence(
        evidence_id=outcome.evidence_id,
        hypothesis_id=outcome.hypothesis_id,
        experiment_id=outcome.experiment_id,
        context_key=outcome.context_key,
        direction=direction,
        posterior_strength=max(Decimal("0"), min(Decimal("1"), Decimal(outcome.posterior_strength))),
        effect_bps=Decimal(outcome.effect_bps),
        independent_periods=int(outcome.independent_periods),
        provenance_hash=outcome.provenance_hash,
    )
