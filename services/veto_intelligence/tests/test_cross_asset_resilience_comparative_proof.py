from decimal import Decimal

from veto_intelligence.cross_asset_resilience_comparative_proof import (
    StressOutcomeSnapshot,
    compare_resilience,
    comparative_resilience_admission,
)


def s(sid, typ, strategy, risk, verdict="RESILIENT", set_id="stress-v1"):
    return StressOutcomeSnapshot(sid, typ, Decimal(strategy), Decimal(risk), verdict, set_id)


def test_material_paired_improvement_passes_without_capital():
    before = [s("root", "ROOT_REFUTED", "0.50", "0.60", "SYSTEMIC_FAILURE"), s("provider", "PROVIDER_LOSS", "0.30", "0.45", "FRAGILE")]
    after = [s("root", "ROOT_REFUTED", "0.20", "0.25"), s("provider", "PROVIDER_LOSS", "0.15", "0.20")]
    proof = compare_resilience(before, after)
    assert proof.state == "PASS"
    admission = comparative_resilience_admission(proof, upstream_cap=Decimal("0.20"))
    assert admission.action == "ALLOW_REVALIDATION"
    assert admission.size_multiplier == 0


def test_missing_scenario_is_insufficient():
    proof = compare_resilience([s("a", "ROOT_REFUTED", "0.5", "0.6")], [])
    assert proof.state == "INSUFFICIENT"


def test_provenance_mismatch_fails():
    before = [s("a", "ROOT_REFUTED", "0.5", "0.6", set_id="v1")]
    after = [s("a", "ROOT_REFUTED", "0.2", "0.2", set_id="v2")]
    assert compare_resilience(before, after).state == "FAIL"


def test_duplicate_scenario_fails_closed():
    before = [s("a", "ROOT_REFUTED", "0.5", "0.6"), s("a", "ROOT_REFUTED", "0.4", "0.5")]
    after = [s("a", "ROOT_REFUTED", "0.2", "0.2")]
    assert compare_resilience(before, after).state == "FAIL"


def test_systemic_after_still_fails():
    before = [s("a", "ROOT_REFUTED", "0.6", "0.7", "SYSTEMIC_FAILURE")]
    after = [s("a", "ROOT_REFUTED", "0.45", "0.55", "SYSTEMIC_FAILURE")]
    assert compare_resilience(before, after).state == "FAIL"


def test_positive_but_small_improvement_is_watch_and_tiny_research_only():
    before = [s("a", "ROOT_REFUTED", "0.30", "0.30")]
    after = [s("a", "ROOT_REFUTED", "0.25", "0.22")]
    proof = compare_resilience(before, after)
    assert proof.state == "WATCH"
    admission = comparative_resilience_admission(proof, upstream_cap=Decimal("0.5"))
    assert admission.action == "RESEARCH_ONLY"
    assert admission.size_multiplier == Decimal("0.01")


def test_no_improvement_blocks():
    before = [s("a", "ROOT_REFUTED", "0.20", "0.20")]
    after = [s("a", "ROOT_REFUTED", "0.25", "0.25")]
    assert compare_resilience(before, after).state == "FAIL"
