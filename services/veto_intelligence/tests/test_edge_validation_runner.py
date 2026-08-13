import json

from veto_intelligence.edge_validation_runner import build_edge_report, load_replay_jsonl


def test_load_replay_jsonl_and_build_report(tmp_path):
    replay = tmp_path / "replay.jsonl"
    rows = [
        {"decision": "ENTER_LONG", "forward_return_bps": 18.0, "score": 78.0, "confidence": 0.8, "estimated_cost_bps": 3.0, "regime": "TREND", "symbol": "BTCUSDT"},
        {"decision": "ENTER_SHORT", "forward_return_bps": -12.0, "score": 74.0, "confidence": 0.7, "estimated_cost_bps": 2.0, "regime": "HIGH_VOL", "symbol": "ETHUSDT"},
        {"decision": "VETO", "forward_return_bps": -25.0, "score": 31.0, "confidence": 0.6, "regime": "EVENT", "symbol": "BTCUSDT"},
        {"decision": "WAIT", "forward_return_bps": 4.0, "score": 58.0, "confidence": 0.5, "regime": "RANGE", "symbol": "SOLUSDT"},
    ]
    replay.write_text("\n".join(json.dumps(row) for row in rows), encoding="utf-8")

    observations = load_replay_jsonl(replay)
    result = build_edge_report(observations, model_version="admission-v1", horizon="5m")

    assert result["report_type"] == "proof_of_edge_v1"
    assert result["metrics"]["total_observations"] == 4
    assert result["metrics"]["enter"]["n"] == 2
    assert result["metrics"]["veto_count"] == 1
    assert result["metrics"]["max_drawdown_bps"] == 0.0


def test_invalid_jsonl_reports_line_number(tmp_path):
    replay = tmp_path / "bad.jsonl"
    replay.write_text('{"decision":"WAIT"}\nnot-json\n', encoding="utf-8")

    try:
        load_replay_jsonl(replay)
    except ValueError as exc:
        assert "line 1" in str(exc) or "line 2" in str(exc)
    else:
        raise AssertionError("expected invalid replay input to fail")
