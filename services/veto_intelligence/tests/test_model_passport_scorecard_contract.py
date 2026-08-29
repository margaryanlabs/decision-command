from __future__ import annotations

from veto_intelligence.model_passport import build_model_passport
from veto_intelligence.model_passport_runner import decision_quality_passport_evidence


def _v118_row() -> dict:
    return {
        "sample_status": "OBSERVED",
        "overall_score": 82.5,
        "n_closed_loop": 160,
        "calibration_score": 81.0,
        "coverage_score": 88.0,
        "net_edge_score": 79.0,
        "veto_quality_score": 76.0,
        "execution_score": 84.0,
        "regime_robustness_score": 83.0,
        "raw_metrics": {"regime_count": 4},
    }


def test_v118_scorecard_maps_to_model_passport_evidence() -> None:
    evidence = decision_quality_passport_evidence(_v118_row())
    assert evidence.sample_status == "OBSERVED"
    assert evidence.overall_score == 82.5
    assert evidence.n_closed_loop == 160
    assert evidence.regimes_observed == 4
    assert evidence.component_scores == {
        "calibration": 81.0,
        "coverage": 88.0,
        "net_edge": 79.0,
        "veto_quality": 76.0,
        "execution": 84.0,
        "regime_robustness": 83.0,
    }


def test_v118_json_string_raw_metrics_is_supported() -> None:
    row = _v118_row()
    row["raw_metrics"] = '{"regime_count": 3}'
    evidence = decision_quality_passport_evidence(row)
    assert evidence.regimes_observed == 3


def test_missing_scorecard_fails_closed_to_insufficient() -> None:
    evidence = decision_quality_passport_evidence(None)
    assert evidence.sample_status == "INSUFFICIENT"
    assert evidence.overall_score is None
    assert evidence.n_closed_loop == 0
    assert evidence.regimes_observed == 0
    assert evidence.component_scores == {}


def test_invalid_current_scorecard_values_fail_closed() -> None:
    row = _v118_row()
    row["sample_status"] = "MAGIC"
    row["n_closed_loop"] = -5
    row["raw_metrics"] = {"regime_count": "broken"}
    row["coverage_score"] = True
    evidence = decision_quality_passport_evidence(row)
    assert evidence.sample_status == "INSUFFICIENT"
    assert evidence.n_closed_loop == 0
    assert evidence.regimes_observed == 0
    assert evidence.component_scores["coverage"] is None


def test_mapped_v118_evidence_can_produce_verified_track_record() -> None:
    evidence = decision_quality_passport_evidence(_v118_row())
    passport = build_model_passport(
        model_version="admission-v0.2",
        quality_status=evidence.sample_status,
        quality_score=evidence.overall_score,
        verified_decisions=evidence.n_closed_loop,
        component_scores=evidence.component_scores,
        regimes_observed=evidence.regimes_observed,
        data_dependencies=("market_data",),
    )
    assert passport.proof_status == "VERIFIED_TRACK_RECORD"
    assert passport.trust_state == "INSTITUTIONAL_REVIEW_READY"
    assert passport.verified_decisions == 160
    assert passport.regimes_observed == 4
    assert passport.evidence_coverage_score == 88.0


def test_insufficient_v118_sample_cannot_become_verified() -> None:
    row = _v118_row()
    row["sample_status"] = "INSUFFICIENT"
    row["n_closed_loop"] = 20
    row["overall_score"] = None
    row["raw_metrics"] = {"regime_count": 1}
    evidence = decision_quality_passport_evidence(row)
    passport = build_model_passport(
        model_version="admission-v0.2",
        quality_status=evidence.sample_status,
        quality_score=evidence.overall_score,
        verified_decisions=evidence.n_closed_loop,
        component_scores=evidence.component_scores,
        regimes_observed=evidence.regimes_observed,
        data_dependencies=(),
    )
    assert passport.proof_status == "INSUFFICIENT_SAMPLE"
    assert passport.trust_state == "RESEARCH"
