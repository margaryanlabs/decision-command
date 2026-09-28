from __future__ import annotations

import asyncio
import inspect

from veto_intelligence.admission_edge_forecast import ADMISSION_MODEL_VERSION
from veto_intelligence.decision_quality import DECISION_QUALITY_VERSION
from veto_intelligence.decision_quality_runner import (
    _canonical_baseline_metrics,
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


class _BaselineConnection:
    def __init__(self):
        self.query = ""
        self.args = ()

    async def fetchval(self, query, *args):
        assert "to_regclass('veto.decision_outcomes')" in query
        return "veto.decision_outcomes"

    async def fetch(self, query, *args):
        self.query = query
        self.args = args
        return [
            {
                "horizon": "ALL",
                "n": 120,
                "selected_n": 120,
                "selected_net_bps": 1.25,
                "always_long_net_bps": 0.4,
                "always_short_net_bps": -1.1,
                "always_wait_net_bps": 0.0,
            },
            {
                "horizon": "5m",
                "n": 80,
                "selected_n": 80,
                "selected_net_bps": 1.6,
                "always_long_net_bps": 0.7,
                "always_short_net_bps": -1.4,
                "always_wait_net_bps": 0.0,
            },
        ]


def test_canonical_baseline_metrics_are_bounded_and_descriptive():
    conn = _BaselineConnection()
    payload = asyncio.run(
        _canonical_baseline_metrics(
            conn,
            model_version="admission-v0.3-empirical-edge",
            limit=4321,
        )
    )

    assert conn.args == ("admission-v0.3-empirical-edge", 4321)
    assert "limit $2" in conn.query.lower()
    assert payload["baselines"] == ("ALWAYS_LONG", "ALWAYS_SHORT", "ALWAYS_WAIT")
    overall = payload["by_horizon"]["ALL"]
    assert overall["best_simple_baseline"] == "ALWAYS_LONG"
    assert overall["veto_minus_best_simple_bps"] == 0.85
    assert "not executable portfolio PnL" in payload["semantics"]


def test_scorecard_persists_simple_baseline_evidence_without_promoting_it_to_score():
    source = inspect.getsource(recompute_decision_quality)
    assert "baseline_comparison" in source
    assert "score_decision_quality(inputs)" in source
