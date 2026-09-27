from __future__ import annotations

import inspect

from veto_intelligence.admission_edge_forecast import ADMISSION_MODEL_VERSION
from veto_intelligence.decision_quality import DECISION_QUALITY_VERSION
from veto_intelligence.decision_quality_runner import (
    _json_object,
    recompute_decision_quality,
)


def test_decision_quality_tracks_current_public_admission_model():
    assert recompute_decision_quality.__kwdefaults__["model_version"] == ADMISSION_MODEL_VERSION
    assert ADMISSION_MODEL_VERSION == "admission-v0.3-empirical-edge"


def test_decision_quality_v2_is_a_distinct_methodology():
    assert DECISION_QUALITY_VERSION == "decision-quality-v2"


def test_proof_jsonb_decoder_accepts_asyncpg_string_or_mapping():
    assert _json_object('{"edge":{"false_veto_rate":0.2}}') == {
        "edge": {"false_veto_rate": 0.2}
    }
    assert _json_object({"edge": {"false_veto_rate": 0.2}}) == {
        "edge": {"false_veto_rate": 0.2}
    }
    assert _json_object(None) == {}


def test_scorecard_no_longer_exports_full_admission_replay_history():
    source = inspect.getsource(recompute_decision_quality)
    assert "admission_replay_snapshots" not in source
    assert "proof_of_edge_v2" in source
    assert "limit 5000" in source.lower()
    assert "/100.0" in source
