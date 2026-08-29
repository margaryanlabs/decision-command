from __future__ import annotations

import pytest

from veto_intelligence.factor_influence_lab import (
    DEFAULT_FACTORS,
    FactorEvidence,
    InfluenceProposalState,
    propose_factor_influence,
)


def _complete_evidence() -> dict[str, FactorEvidence]:
    return {
        factor: FactorEvidence(
            factor=factor,
            health="NEUTRAL",
            drift_state="STABLE",
            sample_n=80,
            mean_realized_net_edge_bps=0.1,
            directional_accuracy=0.52,
        )
        for factor in DEFAULT_FACTORS
    }


def test_stable_edge_creator_gets_small_shadow_increase() -> None:
    evidence = _complete_evidence()
    evidence["microstructure"] = FactorEvidence(
        factor="microstructure",
        health="EDGE_CREATING",
        drift_state="STABLE",
        sample_n=120,
    )
    proposal = propose_factor_influence(evidence=evidence)
    change = next(row for row in proposal.changes if row.factor == "microstructure")
    assert proposal.state is InfluenceProposalState.SHADOW_ELIGIBLE
    assert change.proposed_multiplier == 1.05
    assert change.delta == 0.05
    assert "STABLE_EDGE_CREATING_FACTOR" in change.reason_codes


def test_watch_reduces_shadow_influence_without_disabling_factor() -> None:
    evidence = _complete_evidence()
    evidence["macro"] = FactorEvidence(
        factor="macro",
        health="EDGE_CREATING",
        drift_state="WATCH",
        sample_n=100,
    )
    proposal = propose_factor_influence(evidence=evidence)
    change = next(row for row in proposal.changes if row.factor == "macro")
    assert change.proposed_multiplier == 0.95
    assert "DRIFT_WATCH_REDUCE_FOR_SHADOW" in change.reason_codes


@pytest.mark.parametrize(
    ("health", "drift"),
    [
        ("EDGE_DESTROYING", "STABLE"),
        ("NEUTRAL", "QUARANTINE_CANDIDATE"),
    ],
)
def test_destructive_or_quarantine_candidate_gets_capped_reduction(health: str, drift: str) -> None:
    evidence = _complete_evidence()
    evidence["crowding"] = FactorEvidence(
        factor="crowding",
        health=health,
        drift_state=drift,
        sample_n=100,
    )
    proposal = propose_factor_influence(evidence=evidence)
    change = next(row for row in proposal.changes if row.factor == "crowding")
    assert change.proposed_multiplier == 0.90
    assert change.delta == -0.10


def test_missing_factor_holds_entire_proposal() -> None:
    evidence = _complete_evidence()
    evidence.pop("event_penalty")
    proposal = propose_factor_influence(evidence=evidence)
    assert proposal.state is InfluenceProposalState.HOLD
    assert "event_penalty:MISSING_FACTOR_EVIDENCE" in proposal.reason_codes


def test_insufficient_factor_holds_entire_proposal() -> None:
    evidence = _complete_evidence()
    evidence["positioning"] = FactorEvidence(
        factor="positioning",
        health="INSUFFICIENT",
        drift_state="INSUFFICIENT",
        sample_n=10,
    )
    proposal = propose_factor_influence(evidence=evidence)
    assert proposal.state is InfluenceProposalState.HOLD
    assert "positioning:INSUFFICIENT_FACTOR_EVIDENCE" in proposal.reason_codes


def test_unknown_factor_state_rejects_proposal() -> None:
    evidence = _complete_evidence()
    evidence["portfolio_penalty"] = FactorEvidence(
        factor="portfolio_penalty",
        health="MAGIC",
        drift_state="STABLE",
        sample_n=80,
    )
    proposal = propose_factor_influence(evidence=evidence)
    assert proposal.state is InfluenceProposalState.REJECT
    assert "INVALID_FACTOR_STATE" in proposal.reason_codes


def test_proposal_never_grants_mutation_or_execution_authority() -> None:
    proposal = propose_factor_influence(evidence=_complete_evidence())
    assert proposal.requires_shadow_validation is True
    assert proposal.requires_operator_approval is True
    assert proposal.grants_weight_mutation_authority is False
    assert proposal.grants_execution_authority is False


def test_current_multiplier_bounds_are_enforced() -> None:
    with pytest.raises(ValueError, match="outside bounds"):
        propose_factor_influence(
            evidence=_complete_evidence(),
            current_multipliers={"macro": 1.50},
        )


def test_step_policy_cannot_exceed_max_step() -> None:
    with pytest.raises(ValueError, match="exceeds max_step"):
        propose_factor_influence(
            evidence=_complete_evidence(),
            stable_edge_step=0.20,
            max_step=0.10,
        )
