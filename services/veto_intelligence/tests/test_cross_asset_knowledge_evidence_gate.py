from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_evidence_gate import (
    GovernedExperimentOutcome,
    outcome_to_knowledge_evidence,
)


def outcome(**overrides):
    data = dict(
        evidence_id="ev1",
        hypothesis_id="h1",
        experiment_id="exp1",
        context_key="BTC:FOMC:HIGH_VOL",
        decision="PASS",
        posterior_strength=Decimal("0.97"),
        effect_bps=Decimal("3.2"),
        independent_periods=4,
        provenance_hash="hash1",
        multiplicity_pass=True,
        sequential_valid=True,
        provenance_valid=True,
        censoring_pass=True,
        balance_pass=True,
    )
    data.update(overrides)
    return GovernedExperimentOutcome(**data)


def test_clean_pass_becomes_support_evidence():
    evidence = outcome_to_knowledge_evidence(outcome())
    assert evidence is not None
    assert evidence.direction == "SUPPORT"


def test_clean_refutation_becomes_refute_evidence():
    evidence = outcome_to_knowledge_evidence(outcome(decision="REFUTE", effect_bps=Decimal("-2.5")))
    assert evidence is not None
    assert evidence.direction == "REFUTE"


def test_inconclusive_does_not_change_knowledge():
    assert outcome_to_knowledge_evidence(outcome(decision="INCONCLUSIVE")) is None


def test_any_governance_failure_blocks_knowledge_update():
    assert outcome_to_knowledge_evidence(outcome(multiplicity_pass=False)) is None
    assert outcome_to_knowledge_evidence(outcome(sequential_valid=False)) is None
    assert outcome_to_knowledge_evidence(outcome(provenance_valid=False)) is None
    assert outcome_to_knowledge_evidence(outcome(censoring_pass=False)) is None
    assert outcome_to_knowledge_evidence(outcome(balance_pass=False)) is None


def test_thin_or_unprovenanced_outcome_is_blocked():
    assert outcome_to_knowledge_evidence(outcome(independent_periods=1)) is None
    assert outcome_to_knowledge_evidence(outcome(provenance_hash="")) is None
