"""Offline worker, data boundary, restart and as-of contracts for the VPS package."""

import asyncio
import json
import shutil
import subprocess
from contextlib import asynccontextmanager
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest

from veto_intelligence.hierarchical_kill_switch import KillSwitchState
from veto_intelligence.quant_v3 import vps
from veto_intelligence.quant_v3.exchange import HOUR
from veto_intelligence.quant_v3.sleeves import shadow
from veto_intelligence.quant_v3.sleeves.archive import WARMUP, native
from veto_intelligence.quant_v3.sleeves.collector import ASSETS, decode_batch, download
from veto_intelligence.quant_v3.sleeves.panel import CARRY, cadence, encode, features
from veto_intelligence.quant_v3.sleeves.shadow import DEADLINE, START, Entry, study
from veto_intelligence.quant_v3.sleeves.signals import Active
from veto_intelligence.quant_v3.sleeves.simulation import MAKER, simulate

VPS = Path(__file__).resolve().parents[1] / "vps"


@pytest.fixture(autouse=True)
def internal(monkeypatch):
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    monkeypatch.setenv("EXECUTION_AUTHORIZED", "false")


def batch(end=START, count=1):
    first = end - (count - 1) * HOUR
    data = {}
    for j, a in enumerate(ASSETS):
        bars = []
        funding = []
        for t in range(first, end + 1, HOUR):
            px = 100 + j + ((t // HOUR) * (j + 1) % 101) / 10
            bars.append([t - HOUR, px, px + 1, px - 1, px, 100000, t - 1, 10000000])
            if t // HOUR % cadence(a) == 0:
                funding.append(
                    {"symbol": native(a), "fundingTime": t + 1, "markPrice": px, "fundingRate": 0.0001}
                )
        data["perp/" + a] = (end + 200, end + 500, bars)
        data["funding/" + a] = (end + 201, end + 501, funding)
        if a in CARRY:
            data["spot/" + a] = (end + 300, end + 600, bars)
    for a in ("BTC", "ETH"):
        rows = [[t - HOUR, 54, 57, 53, 55] for t in range(first, end + 1, HOUR)]
        data["dvol/" + a] = (end + 400, end + 700, {"result": {"data": rows}})
    return data


def inputs(t, n):
    events, rows = decode_batch(batch(t, n), t, n)
    assert len(events) == len(ASSETS) * n and all(e.received_ms == t + 500 for e in events)
    kind = "SEED" if n > 1 else "HOUR"
    return {(kind, r.row.end): Entry(kind, r.row.end, r.row.available, encode(r), t + 900) for r in rows}


@pytest.fixture(scope="module")
def journal():
    return inputs(START - HOUR, WARMUP) | inputs(START, 1)


def test_receipts_not_synthetic_and_no_premature_requests():
    async def run():
        data = batch()
        urls = []

        def handle(req):
            assert req.method == "GET" and "authorization" not in req.headers
            urls.append(req.url)
            if req.url.host == "www.deribit.com":
                stream = "dvol/" + req.url.params["currency"]
                assert int(req.url.params["end_timestamp"]) == START - 1
            else:
                typ = (
                    "spot"
                    if req.url.host == "api.binance.com"
                    else "funding"
                    if req.url.path.endswith("fundingRate")
                    else "perp"
                )
                asset = next(a for a in ASSETS if native(a) == req.url.params["symbol"])
                stream = typ + "/" + asset
                if typ != "funding":
                    assert int(req.url.params["endTime"]) == START - 1
            return httpx.Response(200, json=data[stream][2])

        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            with pytest.raises(ValueError):
                await download(client, START, 1, now=lambda: START - 1)
            assert not urls
            n = iter(range(START + 1000, START + 2000))
            captured = await download(client, START, 1, now=lambda: next(n))
            assert len(urls) == 86
            _, (c,) = decode_batch(captured, START, 1)
            assert len(c.clocks) == 86
            assert c.row.available == max(x.received_ms for x in c.clocks.values())
            assert all(t.requested_ms < t.received_ms for t in c.clocks.values())

    asyncio.run(run())


@pytest.mark.parametrize(
    "case", ["funding", "wrong_symbol", "early", "future", "spot", "dvol", "duplicate", "gap"]
)
def test_no_invented_inputs(case):
    data = batch()
    if case == "funding":
        data["funding/BTC"][2].clear()
    if case == "wrong_symbol":
        data["funding/BTC"][2][0]["symbol"] = "ETHUSDT"
    if case == "early":
        data["perp/ETH"] = (START - 1, START + 10, data["perp/ETH"][2])
    if case == "future":
        data["funding/BTC"][2][0]["fundingTime"] = START + 502
    if case == "spot":
        del data["spot/BTC"]
    if case == "dvol":
        data["dvol/ETH"][2]["result"]["data"][0][0] = START
    if case == "duplicate":
        data["funding/ETH"][2].append(data["funding/ETH"][2][0])
    if case == "gap":
        data["perp/XRP"][2].clear()
    with pytest.raises((ValueError, KeyError)):
        decode_batch(data, START, 1)


def test_persist_before_fill_and_reconcile_full_prefix(journal):
    assert shadow.FINISH - START == 2016 * HOUR
    preview, nothing = study(journal, START, START, 3, preview=True)
    assert preview["scored_hours"] == 0 and nothing is None
    store = journal.copy()
    for i in range(3):
        t = START + i * HOUR
        report, payload = study(store, START, t, 3, preview=False)
        assert report["scored_hours"] == i
        if not i:
            assert not report["scenarios"]
        assert report["status"] == "SHADOW_RUNNING" and not report["execution_authorized"]
        for item in json.loads(payload)["decisions"].values():
            assert item["fill_proxy_ms"] is None and not item["execution_authorized"]
            assert item["terminal"] == (i == 2)
        store["DECISION", t] = Entry("DECISION", t, t + 1000, payload, t + 1100)
        assert study(store, START, t, 3, preview=False)[1] is None
        store.update(inputs(t + HOUR, 1))
    final, pending = study(store, START, START + 3 * HOUR, 3, preview=False)
    assert final["status"] == "COMPLETE" and final["scored_hours"] == 3 and pending is None
    assert [r["scenario"] for r in final["scenarios"]] == ["maker", "taker", "double_taker"]
    rows = [
        shadow.Capture.model_validate_json(e.payload).checked(seed=e.kind == "SEED")
        for e in store.values()
        if e.kind != "DECISION"
    ]
    reference = simulate(features(rows, WARMUP), Active(), MAKER, switches=KillSwitchState())
    assert final["scenarios"][0] == reference.summary
    assert not any(r["execution_authorized"] for r in final["scenarios"])


def test_reject_late_seed_missed_decision_and_rewrite(journal):
    for key in [("SEED", START - HOUR), ("HOUR", START)]:
        bad = journal | {key: replace(journal[key], written=START + DEADLINE + 1)}
        with pytest.raises(ValueError, match="late hour"):
            study(bad, START, START, 3, preview=False)
    future = journal | inputs(START + HOUR, 1)
    with pytest.raises(ValueError, match="missed decision"):
        study(future, START, START + HOUR, 3, preview=False)
    _, payload = study(journal, START, START, 3, preview=False)
    good = Entry("DECISION", START, START + 1000, payload, START + 1100)
    for bad in [
        replace(good, payload="{}"),
        replace(good, written=START + DEADLINE + 1),
        replace(good, received=START + 100),
    ]:
        with pytest.raises(ValueError, match="decision mismatch"):
            study(future | {("DECISION", START): bad}, START, START + HOUR, 3, preview=False)


def test_restart_and_server_commit_deadline(journal, monkeypatch):
    store = journal.copy()

    async def insert(table, rows):
        assert table == "quant_shadow" and len(rows) == 1
        row = rows[0]
        store["DECISION", START] = Entry("DECISION", START, row["received_ms"], row["payload"], START + 1200)

    h = SimpleNamespace(sink=SimpleNamespace(_insert=AsyncMock(side_effect=insert)))
    monkeypatch.setattr(shadow, "load", AsyncMock(return_value=store))
    monkeypatch.setattr(shadow, "clock", lambda: START + 1000)
    a = asyncio.run(shadow.advance(h))
    b = asyncio.run(shadow.advance(h))
    assert a == b and h.sink._insert.await_count == 1
    del store["DECISION", START]
    monkeypatch.setattr(shadow, "clock", lambda: START + DEADLINE + 1)
    with pytest.raises(ValueError, match="deadline"):
        asyncio.run(shadow.advance(h))
    assert h.sink._insert.await_count == 1


def test_ledger_digest_and_conflict():
    async def fetch(entries):
        res = httpx.Response(
            200,
            request=httpx.Request("POST", "http://db.invalid"),
            text="\n".join(json.dumps(x) for x in entries),
        )
        sink = SimpleNamespace(
            client=SimpleNamespace(post=AsyncMock(return_value=res)), endpoint="", database=""
        )
        return await shadow.load(SimpleNamespace(sink=sink), START, START, START + 100)

    entry = Entry("HOUR", START, START + 1, "x", START + 10)
    obj = entry.record() | {"persisted": entry.written}
    assert asyncio.run(fetch([obj]))["HOUR", START] == entry
    for bad in [
        [obj | {"payload": "revised"}],
        [obj | {"persisted": START + 101}],
        [obj, replace(entry, payload="y").record() | {"persisted": entry.written}],
    ]:
        with pytest.raises(ValueError):
            asyncio.run(fetch(bad))


@pytest.mark.parametrize(
    ("code", "content", "ok"),
    [(403, {}, False), (200, [], False), (200, [[START - HOUR, 1, 1, 1, 1, 1, START - 1]], True)],
)
def test_probe_needs_http_200_and_latest_closed_candle(code, content, ok):
    tr = httpx.MockTransport(lambda _: httpx.Response(code, json=content))
    res = asyncio.run(vps.probe("binance", transport=tr, now=lambda: START + 1000))
    assert res["http"] == code and res["ok"] is ok


@asynccontextmanager
async def history():
    yield object()


def test_preflight_denies_missing_venue_or_db(monkeypatch):
    monkeypatch.setattr(vps, "connect_history", history)
    monkeypatch.setattr(vps, "check_database", AsyncMock(return_value=True))
    cache = AsyncMock()
    cache.ping.return_value = True

    async def probe(v):
        return {"venue": v, "ok": v != "bybit"}

    monkeypatch.setattr(vps, "probe", AsyncMock(side_effect=probe))
    assert not asyncio.run(vps.preflight(cache))
    assert vps.probe.await_count == 5
    monkeypatch.setattr(vps, "probe", AsyncMock(return_value={"ok": True}))
    assert asyncio.run(vps.preflight(cache))
    vps.check_database.side_effect = RuntimeError()
    assert not asyncio.run(vps.preflight(cache))
    cache.get.return_value = None
    vps.check_database.side_effect = None
    assert not asyncio.run(vps.health(cache, ["shadow"]))


def test_runtime_disabled_before_any_io(monkeypatch):
    monkeypatch.setenv("EXECUTION_AUTHORIZED", "true")
    with pytest.raises(PermissionError):
        asyncio.run(vps.run("shadow", None))
    monkeypatch.setenv("DATA_LICENSE_MODE", "OFF")
    with pytest.raises(PermissionError):
        asyncio.run(vps.run("collector", None))


def test_macro_missing_keys_persisted(monkeypatch):
    for key in ("TWELVE_DATA", "FRED", "BEA", "BLS"):
        monkeypatch.delenv(key + "_API_KEY", raising=False)
    store = AsyncMock()
    result = asyncio.run(vps.macro_once(store, vps.DataProviderRegistry(), None))
    assert set(result["providers"].values()) == {"UNAVAILABLE"}
    table, rows = store.sink._insert.call_args.args
    assert table == "quant_macro" and len(rows) == 4
    assert all(r["reason"] == "MISSING_KEY" and r["value"] is None for r in rows)


@pytest.mark.skipif(not (shutil.which("bash") and shutil.which("openssl")), reason="requires VPS tools")
def test_init_never_overwrites_secrets(tmp_path):
    for name in ("vps.sh", ".env.example"):
        shutil.copy(VPS / name, tmp_path)
    cmd = ["bash", str(tmp_path / "vps.sh"), "init"]
    subprocess.run(cmd, check=True)
    env = tmp_path / ".env"
    assert env.stat().st_mode & 0o777 == 0o600
    original = env.read_bytes()
    assert b"DATA_LICENSE_MODE=OFF" in original
    assert subprocess.run(cmd, check=False).returncode != 0
    assert env.read_bytes() == original


def test_restricted_panel_stops_queued_requests():
    requests = []

    def limited(req):
        requests.append(req)
        return httpx.Response(429)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(limited)) as client:
            await download(client, START, 1, now=lambda: START + 1000)

    with pytest.raises(httpx.HTTPStatusError):
        asyncio.run(run())
    assert 1 <= len(requests) <= 6


def test_health_rejects_stale_hour_and_misconfigured_provider(monkeypatch):
    monkeypatch.setattr(vps, "connect_history", history)
    monkeypatch.setattr(vps, "check_database", AsyncMock(return_value=True))
    monkeypatch.setattr(vps, "clock", lambda: START + DEADLINE + 1)
    cache = AsyncMock()
    for role, info, healthy in [
        ("panel", {"end_ms": START - HOUR, "status": "OK"}, False),
        ("shadow", {"end_ms": START, "status": "SHADOW_RUNNING"}, True),
        ("shadow", {"end_ms": START, "status": "OK"}, False),
        ("macro", {"status": "OK", "issues": {"fred": "MISSING_KEY"}}, True),
        ("macro", {"status": "OK", "issues": {"fred": "HTTP_401"}}, False),
    ]:
        cache.get.return_value = json.dumps(info | {"execution_authorized": False})
        assert asyncio.run(vps.health(cache, [role])) is healthy
