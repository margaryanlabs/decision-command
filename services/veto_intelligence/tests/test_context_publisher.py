from datetime import datetime, timedelta, timezone
import json

import pytest

from veto_intelligence.context_publisher import compile_context, publish_once, main

NOW = datetime(2026, 9, 2, tzinfo=timezone.utc)


def batch():
    return {"version": "context-inbox-v1", "scope": "PUBLIC_MARKET", "observed_at": NOW.isoformat(),
        "flows": [{"observation_id": "internal", "source_node": "CASH_USD", "destination_node": "GOLD",
            "normalized_impulse": .5, "observed_at": NOW.isoformat(), "source": "approved", "quality": 90,
            "evidence_reference": "private-lineage"}],
        "world": [{"event_id": "internal-event", "title": "Test fixture only", "scheduled_at": NOW.isoformat(),
            "affected_assets": ["GOLD"], "category": "MACRO", "severity": "HIGH", "source": "authority",
            "source_reference": "https://example.com/event", "confidence": .9, "verified_at": NOW.isoformat(),
            "known_at": NOW.isoformat(), "latitude": 20, "longitude": 30,
            "expires_at": (NOW + timedelta(hours=1)).isoformat(), "transmission_channels": ["Rates exposure"]}]}


def policy():
    return {"version": "context-policy-v1", "flow_sources": ["approved"], "world_sources": {"authority": ["example.com"]}}


def raw(value):
    return json.dumps(value).encode()


def compile(value=None, approval=None, now=NOW):
    return compile_context(raw(batch() if value is None else value), raw(policy() if approval is None else approval), now=now)


def test_export_privacy_and_contract():
    result = compile()
    assert len(result["capital"]) == len(result["world"]) == 1
    assert result["authority"] == "CONTEXT_ONLY"
    assert "internal" not in json.dumps(result) and "private-lineage" not in json.dumps(result)
    assert result == compile()


def test_policy_is_separate_and_denies_by_default():
    result = compile(approval={"version": "context-policy-v1", "flow_sources": [], "world_sources": {}})
    assert result["capital"] == result["world"] == []
    value = batch()
    value["world"][0]["public_distribution_allowed"] = True
    with pytest.raises(ValueError):
        compile(value)


@pytest.mark.parametrize("url", ["https://example.com.evil.test/event", "https://sub.example.com/event",
    "http://example.com/event", "https://example.com/event#secret", "https://example.com/event?key=secret",
    "https://user:secret@example.com/event", "https://example.com:8443/event"])
def test_source_origin_must_match_policy(url):
    value = batch()
    value["world"][0]["source_reference"] = url
    assert compile(value)["world"] == []


@pytest.mark.parametrize("offset", [-1, 300, 301])
def test_stale_and_future_envelopes_cannot_be_republished(offset):
    with pytest.raises(ValueError):
        compile(now=NOW + timedelta(seconds=offset))


def test_observation_age_is_not_reset():
    value = batch()
    value["flows"][0]["observed_at"] = (NOW - timedelta(seconds=300)).isoformat()
    assert compile(value)["capital"] == []
    value["world"][0]["expires_at"] = NOW.isoformat()
    assert compile(value)["world"] == []


@pytest.mark.parametrize("mutation", ["private", "nan", "bool", "naive", "duplicate", "unknown_node"])
def test_invalid_inputs_fail_closed(mutation):
    value = batch()
    if mutation == "private": value["scope"] = "PRIVATE_USER"
    if mutation == "nan": value["flows"][0]["quality"] = float("nan")
    if mutation == "bool": value["flows"][0]["quality"] = True
    if mutation == "naive": value["world"][0]["verified_at"] = "2026-09-02T00:00:00"
    if mutation == "unknown_node": value["flows"][0]["source_node"] = "PRIVATE_ACCOUNT"
    data = raw(value)
    if mutation == "duplicate": data = data.replace(b'"scope":', b'"scope":"PRIVATE_USER","scope":', 1)
    with pytest.raises(ValueError):
        compile_context(data, raw(policy()), now=NOW)


def test_duplicate_observation_ids_are_quarantined():
    value = batch()
    value["flows"] *= 2
    value["world"] *= 2
    result = compile(value)
    assert result["capital"] == result["world"] == []


def test_atomic_publication_preserves_previous_file_on_failure(tmp_path, capsys):
    inbox, approval, output = [tmp_path / name for name in ("inbox.json", "policy.json", "public.json")]
    inbox.write_bytes(raw(batch()))
    approval.write_bytes(raw(policy()))
    summary = publish_once(inbox, approval, output, now=NOW)
    assert summary["status"] == "PUBLISHED"
    before = output.read_bytes()
    inbox.write_bytes(b'{"secret":"private-lineage"}')
    with pytest.raises(ValueError):
        publish_once(inbox, approval, output, now=NOW)
    assert output.read_bytes() == before
    assert main(["--inbox", str(inbox), "--policy", str(approval), "--output", str(output)]) == 1
    assert capsys.readouterr().err == '{"status":"PUBLICATION_FAILED"}\n'
    assert not list(tmp_path.glob(".context-*"))


def test_protect_inputs_and_symlinks(tmp_path):
    inbox, approval, output = [tmp_path / name for name in ("inbox.json", "policy.json", "public.json")]
    inbox.write_bytes(raw(batch()))
    approval.write_bytes(raw(policy()))
    with pytest.raises(ValueError):
        publish_once(inbox, approval, inbox, now=NOW)
    output.symlink_to(inbox)
    with pytest.raises(ValueError):
        publish_once(inbox, approval, output, now=NOW)


def test_bounded_input():
    with pytest.raises(ValueError):
        compile_context(b" " * 2_000_001, raw(policy()), now=NOW)
