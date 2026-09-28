from __future__ import annotations

import asyncio
import inspect

from veto_intelligence.admission_edge_forecast import ADMISSION_MODEL_VERSION
from veto_intelligence.decision_quality import DECISION_QUALITY_VERSION
from veto_intelligence.decision_quality_runner import (
    _canonical_baseline_metrics,
    _canonical_decision_metrics,
    _execution_quality_metrics,
    _json_object,
    recompute_decision_quality,
)


def test_decision_quality_tracks_current_public_admission_model():
    assert recompute_decision_quality.__kwdefaults__["model_version"] == ADMISSION_MODEL_VERSION
    assert ADMISSION_MODEL_VERSION == "admission-v0.3-empirical-edge"


def test_decision_quality_v3_is_a_distinct_methodology():
    assert DECISION_QUALITY_VERSION == "decision-quality-v3"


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



class _CanonicalEvidenceConnection:
    def __init__(self):
        self.fetchrow_queries = []
        self.fetchrow_args = []

    async def fetchval(self, query, *args):
        assert "to_regclass('veto.decision_outcomes')" in query
        return "veto.decision_outcomes"

    async def fetchrow(self, query, *args):
        self.fetchrow_queries.append(query)
        self.fetchrow_args.append(args)
        return {
            "n": 693,
            "mean_net": 0.0,
            "positive_rate": 0.0,
            "regime_count": 10,
            "regime_positive_rate": 0.0,
        }


def test_canonical_decision_metrics_are_strictly_model_scoped():
    conn = _CanonicalEvidenceConnection()
    payload = asyncio.run(
        _canonical_decision_metrics(
            conn,
            model_version="admission-v0.3-empirical-edge",
        )
    )

    assert conn.fetchrow_args == [("admission-v0.3-empirical-edge",)]
    query = conn.fetchrow_queries[0].lower()
    assert "d.model_version=$1" in query
    assert "decision_outcomes" in query
    assert payload["n"] == 693
    assert payload["regime_count"] == 10
    assert payload["regime_positive_rate"] == 0.0


class _ExecutionEvidenceConnection:
    def __init__(self):
        self.query = ""
        self.args = ()

    async def fetchval(self, query, *args):
        assert "to_regclass('veto.decision_execution_traces')" in query
        return "veto.decision_execution_traces"

    async def fetchrow(self, query, *args):
        self.query = query
        self.args = args
        return {
            "n_execution_closed_loop": 0,
            "execution_error": None,
        }


def test_missing_execution_is_unknown_not_perfect_zero_error():
    conn = _ExecutionEvidenceConnection()
    payload = asyncio.run(
        _execution_quality_metrics(
            conn,
            model_version="admission-v0.3-empirical-edge",
        )
    )

    assert conn.args == ("admission-v0.3-empirical-edge",)
    query = conn.query.lower()
    assert "d.model_version=$1" in query
    assert "execution_outcome_id is not null" in query
    assert "realized_execution_cost_bps is not null" in query
    assert "predicted_execution_cost_bps is not null" in query
    assert "coalesce" not in query
    assert payload == {
        "n_execution_closed_loop": 0,
        "execution_error": None,
    }


def test_v3_uses_canonical_outcomes_for_closed_loop_and_actual_execution_only():
    source = inspect.getsource(recompute_decision_quality)
    assert "_canonical_decision_metrics" in source
    assert "_execution_quality_metrics" in source
    assert 'canonical_outcome_source' in source
    assert 'actual-executions-only' in source
