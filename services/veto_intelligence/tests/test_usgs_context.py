import asyncio
from datetime import datetime, timedelta, timezone
import json

import httpx
import pytest

from veto_intelligence.context_publisher import compile_context, encode
from veto_intelligence.usgs_context import SOURCE, FEED_URL, normalize_usgs, fetch_usgs, collect_once

NOW = datetime(2026, 9, 2, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)


def feed():
    return {"type": "FeatureCollection", "metadata": {"generated": MS, "count": 1, "status": 200},
        "features": [{"type": "Feature", "id": "test-fixture-only", "properties": {
            "time": MS - 120000, "updated": MS - 60000, "status": "reviewed", "type": "earthquake", "mag": 5.0,
            "url": "https://untrusted.invalid/?secret=test", "place": "UNTRUSTED_TEXT"},
            "geometry": {"type": "Point", "coordinates": [44.0, 40.0, 10.0]}}]}


def reviews():
    return {"version": "usgs-exposure-review-v1", "reviews": [{
        "event_id": "test-fixture-only", "source_updated_ms": MS - 60000,
        "review_id": "private-review", "evidence_reference": "private-evidence", "reviewed_at": NOW.isoformat(),
        "expires_at": (NOW + timedelta(hours=1)).isoformat(), "affected_assets": ["TEST_ASSET"],
        "severity": "MEDIUM", "evidence_confidence": .6, "transmission_channels": ["Synthetic test exposure"]}]}


def policy():
    return {"version": "context-policy-v1", "flow_sources": [], "world_sources": {SOURCE: ["earthquake.usgs.gov"]}}


def normalize(data=None, book=None, now=NOW):
    return normalize_usgs(encode(feed() if data is None else data), encode(reviews() if book is None else book), now=now)


def test_source_coordinates_and_review_are_not_market_inference():
    row, = normalize()
    assert row["latitude"] == 40 and row["longitude"] == 44
    assert row["severity"] == "MEDIUM" and row["confidence"] == .6
    assert row["affected_assets"] == ["TEST_ASSET"]
    assert row["source"] == SOURCE
    assert row["known_at"] == NOW.isoformat()  # impact mapping was not known at earthquake time
    assert row["source_reference"] == "https://earthquake.usgs.gov/earthquakes/eventpage/test-fixture-only"
    assert "UNTRUSTED_TEXT" not in json.dumps(row)
    assert "private-" not in json.dumps(row)


def test_empty_review_never_guesses_assets_or_confidence():
    assert normalize(book={"version": "usgs-exposure-review-v1", "reviews": []}) == []


@pytest.mark.parametrize("change", [
    {"status": "automatic"}, {"status": "deleted"}, {"type": "quarry"}, {"mag": None},
    {"updated": MS - 59000}, {"time": MS - 86400000}, {"time": MS + 1000},
])
def test_unreviewed_revised_old_or_invalid_events_do_not_publish(change):
    value = feed()
    value["features"][0]["properties"].update(change)
    assert normalize(value) == []


@pytest.mark.parametrize("change", [
    {"reviewed_at": (NOW + timedelta(seconds=1)).isoformat()},
    {"reviewed_at": (NOW - timedelta(minutes=2)).isoformat()},
    {"expires_at": NOW.isoformat()},
    {"expires_at": (NOW + timedelta(hours=25)).isoformat()},
])
def test_review_time_boundary(change):
    value = reviews()
    value["reviews"][0].update(change)
    assert normalize(book=value) == []


@pytest.mark.parametrize("change", [
    {"reviewed_at": "2026-09-02T00:00:00"}, {"evidence_confidence": True}, {"affected_assets": []},
    {"evidence_reference": ""}, {"source_updated_ms": True}, {"public_distribution_allowed": True},
])
def test_bad_review_fails_closed(change):
    value = reviews()
    value["reviews"][0].update(change)
    with pytest.raises(ValueError): normalize(book=value)


def test_duplicates_and_count_mismatch():
    value = feed()
    value["features"] *= 2
    with pytest.raises(ValueError): normalize(value)
    value["metadata"]["count"] = 2
    assert normalize(value) == []
    book = reviews()
    book["reviews"] *= 2
    with pytest.raises(ValueError): normalize(book=book)


@pytest.mark.parametrize("offset", [-1, 300000, 300001])
def test_generated_timestamp_cannot_refresh_stale_feed(offset):
    with pytest.raises(ValueError): normalize(now=NOW + timedelta(milliseconds=offset))


def test_expiry_does_not_extend_on_fetch_or_republication():
    row = normalize()[0]
    later = NOW + timedelta(seconds=30)
    value = feed()
    value["metadata"]["generated"] += 30000
    assert normalize(value, now=later)[0]["expires_at"] == row["expires_at"]


@pytest.mark.parametrize("coordinates", [[181., 20., 1.], [1., 91., 1.], [True, 40., 1.]])
def test_bad_geometry(coordinates):
    value = feed()
    value["features"][0]["geometry"]["coordinates"] = coordinates
    with pytest.raises(ValueError): normalize(value)


def test_normalized_output_roundtrips_through_publisher():
    context = compile_context(encode({"version": "context-inbox-v1", "scope": "PUBLIC_MARKET",
        "observed_at": NOW.isoformat(), "flows": [], "world": normalize()}), encode(policy()), now=NOW)
    assert len(context["world"]) == 1 and context["capital"] == []
    assert context["authority"] == "CONTEXT_ONLY"


def fetch_mock(handler):
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await fetch_usgs(client)
    return asyncio.run(run())


def test_transport_only_requests_fixed_feed_no_credentials():
    def handle(request):
        assert str(request.url) == FEED_URL and request.method == "GET"
        assert "authorization" not in request.headers and "cookie" not in request.headers
        return httpx.Response(200, json=feed())
    assert json.loads(fetch_mock(handle)) == feed()


@pytest.mark.parametrize("status", [301, 302, 304, 403, 429, 500])
def test_http_errors_and_redirects_are_not_followed(status):
    requests = []
    def handle(request):
        requests.append(request)
        return httpx.Response(status, headers={"location": "https://untrusted.invalid"})
    with pytest.raises(ValueError): fetch_mock(handle)
    assert len(requests) == 1


def test_transport_rejects_wrong_type_size_and_timeout():
    with pytest.raises(ValueError): fetch_mock(lambda r: httpx.Response(200, text="<html>error</html>"))
    with pytest.raises(ValueError): fetch_mock(lambda r: httpx.Response(200, content=b"x" * 2000001, headers={"content-type": "application/json"}))
    def timeout(request): raise httpx.ReadTimeout("sensitive upstream message")
    with pytest.raises(httpx.ReadTimeout): fetch_mock(timeout)


def setup_files(tmp_path):
    approval, book, output = [tmp_path / p for p in ("policy.json", "reviews.json", "context.json")]
    approval.write_bytes(encode(policy()))
    book.write_bytes(encode(reviews()))
    return dict(policy_path=approval, reviews_path=book, output=output, clock=lambda: NOW)


def collect(args, data=None, handler=None):
    return asyncio.run(collect_once(**args, transport=httpx.MockTransport(handler or (lambda r: httpx.Response(200, json=feed() if data is None else data)))))


def test_single_cycle_then_retraction_and_failure(tmp_path):
    args = setup_files(tmp_path)
    assert collect(args)["world_events"] == 1
    old = args["output"].read_bytes()
    with pytest.raises(ValueError): collect(args, handler=lambda r: httpx.Response(503))
    assert args["output"].read_bytes() == old  # no TTL refresh on failure
    empty = feed()
    empty["features"] = []
    empty["metadata"]["count"] = 0
    assert collect(args, empty)["world_events"] == 0
    assert json.loads(args["output"].read_bytes())["world"] == []


def test_no_authorization_no_request(tmp_path):
    args = setup_files(tmp_path)
    args["policy_path"].write_bytes(encode({**policy(), "world_sources": {}}))
    def forbidden(request): pytest.fail("Must check policy before requesting data")
    with pytest.raises(ValueError): collect(args, handler=forbidden)
    assert not args["output"].exists()


def test_capital_inbox_preserves_original_time_and_cannot_hide_world(tmp_path):
    args = setup_files(tmp_path)
    flows = tmp_path / "flows.json"
    args["flows_path"] = flows
    args["policy_path"].write_bytes(encode({**policy(), "flow_sources": ["fixture-provider"]}))
    inbox = {"version": "context-inbox-v1", "scope": "PUBLIC_MARKET", "observed_at": NOW.isoformat(), "world": [],
        "flows": [{"observation_id": "fixture", "source_node": "CASH_USD", "destination_node": "GOLD",
            "normalized_impulse": .5, "quality": 80., "source": "fixture-provider", "evidence_reference": "private-lineage",
            "observed_at": (NOW - timedelta(seconds=200)).isoformat()}]}
    flows.write_bytes(encode(inbox))
    assert collect(args)["capital_edges"] == 1
    exported = json.loads(args["output"].read_bytes())
    assert exported["capital"][0]["expires_at"] == (NOW + timedelta(seconds=100)).isoformat()
    inbox["observed_at"] = (NOW - timedelta(seconds=300)).isoformat()
    flows.write_bytes(encode(inbox))
    with pytest.raises(ValueError): collect(args)
    inbox["observed_at"] = NOW.isoformat()
    inbox["world"] = normalize()
    flows.write_bytes(encode(inbox))
    with pytest.raises(ValueError): collect(args)


def test_output_cannot_overwrite_operator_inputs(tmp_path):
    args = setup_files(tmp_path)
    args["output"] = args["reviews_path"]
    with pytest.raises(ValueError): collect(args)


def test_slow_stream_obeys_overall_deadline(monkeypatch):
    from veto_intelligence import usgs_context
    original_timeout = asyncio.timeout
    deadlines = []
    def shortened_timeout(seconds):
        deadlines.append(seconds)
        return original_timeout(.01)
    monkeypatch.setattr(usgs_context.asyncio, "timeout", shortened_timeout)
    class SlowBody(httpx.AsyncByteStream):
        async def __aiter__(self):
            yield b"{"
            await asyncio.sleep(.1)
            yield b"}"
    with pytest.raises(TimeoutError):
        fetch_mock(lambda r: httpx.Response(200, stream=SlowBody(), headers={"content-type": "application/json"}))
    assert deadlines == [10]


def test_cli_diagnostics_never_print_provider_values(monkeypatch, capsys):
    from veto_intelligence import usgs_context
    async def failed(**kwargs):
        raise httpx.ReadTimeout("private-provider-error")
    monkeypatch.setattr(usgs_context, "collect_once", failed)
    assert usgs_context.main(["--policy", "p", "--reviews", "r", "--output", "o"]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err == '{"status":"CONTEXT_COLLECTION_FAILED"}\n'


def test_atomic_write_failure_preserves_previous_snapshot(tmp_path, monkeypatch):
    from veto_intelligence import context_publisher
    args = setup_files(tmp_path)
    collect(args)
    before = args["output"].read_bytes()
    def failed_replace(source, destination):
        raise OSError("disk failure")
    monkeypatch.setattr(context_publisher.os, "replace", failed_replace)
    with pytest.raises(OSError): collect(args)
    assert args["output"].read_bytes() == before
    assert not list(tmp_path.glob(".context-*"))
