"""Offline contract, causality, parity guardrails and post-filter risk checks."""

import asyncio
from dataclasses import replace
from pathlib import Path
from unittest.mock import AsyncMock

import numpy as np
import pytest

from veto_intelligence.hierarchical_kill_switch import KillSwitchState
from veto_intelligence.quant_v3.exchange import HOUR, ExchangeAdapter
from veto_intelligence.quant_v3.feeds import clock
from veto_intelligence.quant_v3.helix import Experiment, Sample
from veto_intelligence.quant_v3.history import History
from veto_intelligence.quant_v3.replay import replay_sleeves
from veto_intelligence.quant_v3.sleeves.archive import WARMUP, native
from veto_intelligence.quant_v3.sleeves.panel import (
    CARRY,
    LAG,
    TON_SETTLING,
    UNIVERSE,
    Features,
    Frame,
    Funding,
    Hour,
    Quote,
    append_panel,
    features,
    read_panel,
)
from veto_intelligence.quant_v3.sleeves.reference import Reference
from veto_intelligence.quant_v3.sleeves.sentinel import reduce_only, review
from veto_intelligence.quant_v3.sleeves.signals import PM, S1, S2, Active, Carry, Proposal, rank_book
from veto_intelligence.quant_v3.sleeves.simulation import INITIAL, MAKER, TAKER, Ledger, simulate
from veto_intelligence.quant_v3.sleeves.validation import challenger, sparse_report

BASE = 480000 * HOUR
SWITCHES = KillSwitchState()


def hour(i, t0=BASE):
    end = t0 + i * HOUR
    quotes = {}
    for j, sym in enumerate(UNIVERSE):
        if sym == "TON" and end >= TON_SETTLING:
            continue
        px = 100 + j + i * 0.01
        cadence = 4 if sym in ("ENA", "ONDO", "TIA", "WIF", "TON") else 8
        payment = Funding(ts=end + 1, rate=0.0002, mark=px) if end // HOUR % cadence == 0 else None
        quotes[sym] = Quote(
            close=px, volume=10_000_000.0, spot=px if sym in CARRY else None, settlement=payment
        )
    return Hour(end=end, available=end + LAG, quotes=quotes, btc_dvol=55.0, eth_dvol=55.0)


def frame(i=0, rate=2.0, rv=50.0):
    h = hour(i)
    return Frame(h, {s: Features(j / 1000, j / 1000, rv, 0.0, rate, 1e7) for j, s in enumerate(h.quotes)})


def test_clock_universe_and_contract_units():
    h = hour(0)
    assert len(h.quotes) == 40 and len(hour(0, TON_SETTLING).quotes) == 39
    assert native("PEPE") == "1000PEPEUSDT" and native("SHIB") == "1000SHIBUSDT"
    for change in (
        {"available": h.end - 1},
        {"available": h.end + HOUR},
        {"quotes": {}},
        {"btc_dvol": float("nan")},
    ):
        with pytest.raises(ValueError):
            Hour(**(h.model_dump() | change))
    for field in ("spot", "settlement"):
        d = h.model_dump()
        if field == "spot":
            d["quotes"]["BTC"][field] = None
        else:
            d["quotes"]["BTC"][field]["ts"] = h.available + 1
        with pytest.raises(ValueError):
            Hour(**d)


def test_trailing_features_prefix_invariance_and_endpoint_convention():
    rows = [hour(i) for i in range(195)]
    a = features(rows, WARMUP)
    b = features(rows[:182], WARMUP)
    assert a[: len(b)] == b
    x = a[0].inputs["BTC"]
    c = [q.quotes["BTC"].close for q in rows[: WARMUP + 1]]
    assert x.r48 == pytest.approx(np.log(c[-1] / c[-49]))
    assert x.r168 == pytest.approx(np.log(c[-1] / c[-169]))
    assert x.rv == pytest.approx(np.sqrt(np.mean(np.diff(np.log(c[-169:])) ** 2) * 8760) * 100)
    assert x.fund72 == pytest.approx(0.0002 * 10)
    assert x.carry_bps == pytest.approx(2.0)
    assert a[0].inputs["ENA"].carry_bps == pytest.approx(4.0)
    for bad in [rows[1:3] + rows[4:], rows[:12] + rows[11:]]:
        with pytest.raises(ValueError, match="hour"):
            features(bad, WARMUP)
    rows[176].quotes["BTC"] = rows[176].quotes["BTC"].model_copy(update={"settlement": None})
    with pytest.raises(ValueError, match="funding"):
        features(rows, WARMUP)


def test_pm_hedged_allocation_min_hold_and_emergency_cooldown():
    m = Carry()
    first = m.propose(frame(), None, INITIAL, {}, False)
    assert set(first.weights) == set(CARRY)
    assert sum(first.weights.values()) * PM == pytest.approx(1)
    assert all(0 < w * PM <= 0.35 for w in first.weights.values())
    w = first.weights
    assert m.propose(frame(1), frame(), INITIAL, w, False).weights == w
    assert m.propose(frame(240, -0.2), frame(239), INITIAL, w, False).weights == w
    assert m.propose(frame(241, -0.2), frame(240), INITIAL, w, False).weights == {}
    m = Carry()
    assert not m.propose(frame(4, -2.0), frame(3), INITIAL, w, False).weights
    assert not m.propose(frame(27), frame(26), INITIAL, {}, False).weights
    assert m.propose(frame(28), frame(27), INITIAL, {}, False).weights == w


def test_carry_basis_exit_blocks_same_hour_reentry():
    m = Carry()
    m.propose(frame(), None, INITIAL, {"BTC": 0.1}, False)
    changed = frame(1)
    changed.hour.quotes["BTC"] = Quote(spot=100.0, close=110.0, volume=1e7)
    assert "BTC" not in m.propose(changed, frame(), INITIAL, {"BTC": 0.1}, False).weights
    assert "BTC" in m.cooldown


def test_hysteresis_6_12_and_sub_book_cadences():
    scores = {str(i): float(i) for i in range(40)}
    b = rank_book(scores, {"28": 0.1, "27": 0.1, "11": -0.1, "12": -0.1}, 1.0)
    assert len(b) == 12 and "28" in b and "27" not in b and "11" in b and "12" not in b
    m = Active()
    assert m.rebal_deadband == 0.03 and not m.enable_rv_q75_gate
    old = m.propose(frame(), 0, INITIAL, {}, False).weights
    assert len(old) == 12 and sum(abs(w) for w in old.values()) == pytest.approx(1)
    book = m.books[96]
    high = frame(48)
    high = replace(high, hour=high.hour.model_copy(update={"btc_dvol": 110.0, "eth_dvol": 110.0}))
    m.propose(high, 48, INITIAL, old, False)
    assert m.books[96] is book
    m.propose(high, 96, INITIAL, old, False)
    assert sum(abs(v) for v in m.books[96].values()) == pytest.approx(0.5)
    assert sum(abs(v) for v in m.books[48].values()) == pytest.approx(1.0)


def test_rv_gate_uses_only_previous_48h_observations():
    m = Active(enable_rv_q75_gate=True)
    for i in range(30):
        m.propose(frame(48 * i, rv=30.0), 48 * i, INITIAL, {}, False)
        assert m.gate == 1.0
    m.propose(frame(1440, rv=31.0), 1440, INITIAL, {}, False)
    assert m.gate == 0.5 and len(m.history) == 31
    m.propose(frame(1441, rv=5.0), 1441, INITIAL, {}, False)
    assert m.gate == 0.5 and len(m.history) == 31
    m.propose(frame(1488, rv=30.0), 1488, INITIAL, {}, False)
    assert m.gate == 1.0


def test_missing_dvol_and_missing_risk_evidence_cannot_enter():
    f = frame()
    bad = replace(f, hour=f.hour.model_copy(update={"btc_dvol": None}))
    a = Active().propose(bad, 0, INITIAL, {}, False)
    assert a.unavailable == "MISSING_DVOL"
    assert review(a, bad, INITIAL, INITIAL, {}, SWITCHES, False).verdict == "UNAVAILABLE"
    for model in [Active(), Carry()]:
        r = simulate([frame(i) for i in range(6)], model, MAKER, switches=None, trace=True)
        assert r.summary["sentinel"] == {"UNAVAILABLE": 5}
        assert r.summary["orders_simulated"] == 0
        assert not any(t["execution_authorized"] for t in r.audit)


@pytest.mark.parametrize(
    "state",
    [
        KillSwitchState(global_switch=True),
        KillSwitchState(data_quality_switch=True),
        KillSwitchState(account_switches=frozenset({"REPLAY"})),
        KillSwitchState(asset_switches=frozenset({"BTC"})),
        KillSwitchState(asset_switches=frozenset({"BTC-USDT:perpetual"})),
        KillSwitchState(venue_switches=frozenset({"binance"})),
        KillSwitchState(strategy_switches=frozenset({S1})),
    ],
)
def test_hierarchy_cannot_be_overridden(state):
    s = Carry().propose(frame(), None, INITIAL, {}, False)
    check = review(s, frame(), INITIAL, INITIAL, {}, state, False)
    assert check.verdict == "VETO" and not check.execution_authorized and not s.execution_authorized


def test_sentinel_post_deadband_and_reduction():
    f = frame()
    unsafe = Proposal(S2, {"BTC": 0.11, "ETH": -0.03}, 1.0)
    assert review(unsafe, f, INITIAL, INITIAL, {}, SWITCHES, False).reasons == ("NET",)
    assert review(unsafe, f, 85000.0, INITIAL, {}, SWITCHES, False).verdict == "VETO"
    book = {"BTC": 0.08, "ETH": -0.08}
    cut = reduce_only(unsafe, f, INITIAL, book)
    assert cut.weights == pytest.approx({"BTC": 0.03, "ETH": -0.03})
    assert review(cut, f, INITIAL, INITIAL, book, SWITCHES, False).verdict == "PASS"
    assert reduce_only(unsafe, f, INITIAL, {"BTC": -0.06, "ETH": 0.06}).weights == {}
    f.hour.quotes["BTC"] = Quote(close=100.0, spot=100.0, volume=1.0)
    assert "LIQUIDITY" in review(cut, f, INITIAL, INITIAL, book, SWITCHES, False).reasons
    assert (
        review(Proposal(S1, {"BTC": 0.33}, 1.0), f, INITIAL, INITIAL, {}, SWITCHES, False).verdict == "VETO"
    )


def test_next_fill_no_same_bar_funding_and_terminal_costs():
    # Enter at hour 8, after its settlement. No payment is owed or earned there.
    entry = simulate([frame(i) for i in range(7, 10)], Carry(), MAKER, switches=SWITCHES)
    assert entry.summary["funding"] == 0 and entry.summary["orders_simulated"] == 24
    # Enter at hour 15, own the hedge across hour 16, then settle and flatten.
    frames = [frame(i) for i in range(14, 17)]
    a = simulate(frames, Carry(), MAKER, switches=SWITCHES, trace=True)
    b = simulate(frames, Carry(), TAKER, switches=SWITCHES)
    assert a.audit[0]["fill_proxy_ms"] == frames[1].hour.available > a.audit[0]["decision_ms"]
    assert a.audit[-1]["accepted"] == {} and a.audit[-1]["terminal"]
    assert a.returns[0] < 0
    assert a.summary["funding"] == pytest.approx(
        sum(
            INITIAL
            / (6 * PM)
            / frames[1].hour.quotes[s].spot
            * frames[2].hour.quotes[s].settlement.mark
            * 0.0002
            for s in CARRY
        )
    )
    assert 0 < a.summary["fees"] < b.summary["fees"]
    assert 0 < a.summary["slippage"] < b.summary["slippage"]
    assert not a.summary["execution_authorized"]
    assert len(a.audit) == sum(a.summary["sentinel"].values())
    assert a.summary["ending_equity"] == pytest.approx(INITIAL * np.prod(1 + np.array(a.returns)))


def test_held_units_no_implicit_fills_or_future_drift_repair():
    book = Ledger(legs={"BTC": (-1.0, 1.0)}, targets={"BTC": 0.01})
    f, n = frame(), frame(1)
    n.hour.quotes["BTC"] = Quote(close=90.0, spot=100.0, volume=1e7)
    assert not book.requires_resize(book.targets, f, True, 1.0)
    book.fill(book.targets, True, f, n, MAKER, budget=INITIAL, resize=False)
    assert book.fees == 0 and book.requires_resize(book.targets, n, True, 1.0)
    book = Ledger(legs={"BTC": (1.0, 0.0)}, targets={"BTC": 0.01})
    book.fill({"BTC": 0.005}, False, f, n, MAKER, budget=INITIAL, resize=True, reducing=True)
    assert book.legs["BTC"] == (1.0, 0.0)


def test_purge_and_sparse_surface_preserve_undefined_metrics():
    e = Experiment(
        dataset_id="test",
        as_of_ms=100,
        axes={"a": [1.0, 2.0], "b": [1.0, 2.0]},
        train=8,
        test=4,
        blocks=4,
        embargo_ms=1,
        independent_trials=4,
        samples=[
            Sample(
                decision_ms=i,
                features_available_ms=i,
                label_available_ms=i + 1,
                net_returns=[0.0, 0.0001 * i, -0.0001 * i, 0.0002 * i],
            )
            for i in range(1, 17)
        ],
    )
    r = sparse_report(e, "incomplete")
    assert all(f["purged"] == 2 for f in r["folds"])
    assert r["surface"]["cells"][0]["score"] is None and r["pbo"] is None
    assert r["status"] == "UNAVAILABLE" and not r["execution_authorized"]
    assert challenger("x", [frame()], S1, MAKER, SWITCHES)["status"] == "UNAVAILABLE"


def test_reference_rejects_unpinned_code(tmp_path):
    (tmp_path / "veto_sleeve1_pm_carry_engine.py").write_text("raise AssertionError")
    with pytest.raises(ValueError, match="digest"):
        Reference(tmp_path)


def test_archive_and_receipt_history_contract(monkeypatch):
    pytest.importorskip("chdb")
    from verify_sleeves import embedded

    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    initial = (clock() // HOUR // 8 * 8 - 224) * HOUR
    rows = [hour(i, initial) for i in range(181)]

    async def go():
        async with embedded() as store:
            key = await append_panel(store, rows, mode="ARCHIVE_MODEL")
            assert await append_panel(store, rows, mode="ARCHIVE_MODEL") == key
            cutoff = rows[-1].available
            with pytest.raises(ValueError):
                await read_panel(store, key, cutoff - 1, mode="ARCHIVE_MODEL")
            with pytest.raises(ValueError):
                await read_panel(store, key, cutoff)
            r = await replay_sleeves(store, key, cutoff, switches=SWITCHES, mode="ARCHIVE_MODEL")
            assert len(r["runs"]) == 6 and not r["execution_authorized"]
            assert all(not run["execution_authorized"] for run in r["runs"])
            # Exercise actual journal SQL through the same temporary ClickHouse.
            schema = Path(__file__).resolve().parents[1].joinpath("clickhouse/schema.sql").read_text()
            for table in ("raw_observations", "normalized_observations"):
                prefix = "create table if not exists " + table
                await store.sink.client.post(
                    store.sink.endpoint,
                    params={"query": prefix + schema.split(prefix, 1)[1].split(";", 1)[0]},
                )
            key = await append_panel(store, rows, mode="RECEIPT")
            with pytest.raises(ValueError, match="recorded closes"):
                await read_panel(store, key, cutoff)
            events = []
            for row in rows:
                for s, q in row.quotes.items():
                    a = ExchangeAdapter("binance", native(s)[:-4])
                    events.append(
                        a.event(
                            "candle",
                            row.end,
                            row.available,
                            {
                                "open": q.close,
                                "high": q.close,
                                "low": q.close,
                                "close": q.close,
                                "volume_base": 1,
                            },
                        )
                    )
            await store.append(events)
            first = events[0]
            later = first.model_copy(
                update={
                    "received_ms": first.received_ms + 1,
                    "values": dict(first.values, high=500.0, close=500.0),
                }
            )
            await store.append([later])
            assert await read_panel(store, key, cutoff) == rows
            await store.append([later.model_copy(update={"received_ms": first.received_ms})])
            with pytest.raises(ValueError):
                await read_panel(store, key, cutoff)

    asyncio.run(go())


def test_history_disabled_by_default(monkeypatch):
    monkeypatch.delenv("DATA_LICENSE_MODE", raising=False)
    store = History(AsyncMock())
    with pytest.raises(PermissionError):
        asyncio.run(read_panel(store, "0" * 64, 1))
    with pytest.raises(PermissionError):
        asyncio.run(append_panel(store, [], mode="RECEIPT"))


def test_api_scope_no_trusted_switch_inputs(monkeypatch):
    from contextlib import asynccontextmanager

    from fastapi.testclient import TestClient

    from veto_intelligence.quant_v3 import api

    @asynccontextmanager
    async def session():
        yield None

    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "x" * 32)
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    monkeypatch.setattr(api, "connect_history", session)
    job = AsyncMock(return_value={"execution_authorized": False})
    monkeypatch.setattr(api, "replay_sleeves", job)
    client = TestClient(api.app)
    url = "/v3/replay/sleeves/" + "0" * 64 + "?as_of_ms=100&mode=ARCHIVE_MODEL"
    assert client.get(url).status_code == 403
    client.headers.update({"Authorization": "Bearer " + "x" * 32})
    denied = client.get(url + "&execution_authorized=true&switches=false")
    assert denied.status_code == 503 and not denied.json()["execution_authorized"]
    job.assert_not_awaited()
    state = KillSwitchState(global_switch=True)
    monkeypatch.setattr(api.app.state, "sleeve_replay_switches", state, raising=False)
    body = client.get(url + "&execution_authorized=true").json()
    assert body["environment"] == "REPLAY" and not body["execution_authorized"]
    job.assert_awaited_once_with(None, "0" * 64, 100, switches=state, mode="ARCHIVE_MODEL")
    job.side_effect = ValueError("do not leak storage details")
    assert client.get(url).json()["reason"] == "INCOMPLETE_HISTORY"
    monkeypatch.setenv("DATA_LICENSE_MODE", "OFF")
    assert client.get(url).status_code == 403


def test_immutable_decision_prefix_when_future_prices_change():
    frames = [frame(i) for i in range(10)]
    alternate = list(frames)
    alternate[-1] = frame(9)
    alternate[-1].hour.quotes["BTC"] = Quote(close=500.0, spot=100.0, volume=1e6)
    for strategy in [Active, Carry]:
        left = simulate(frames, strategy(), MAKER, switches=SWITCHES, trace=True)
        right = simulate(alternate, strategy(), MAKER, switches=SWITCHES, trace=True)
        assert left.audit == right.audit
        assert left.returns[:-1] == right.returns[:-1]


@pytest.mark.parametrize(("period", "assets", "missing"), [("2026-01", 40, 0), ("2026-07", 39, 1)])
def test_published_parity_evidence_reconciles(period, assets, missing):
    import json

    record = Path(__file__).resolve().parents[1] / "reports" / "sleeve_parity" / (period + ".json")
    report = json.loads(record.read_text())
    assert report["clock_mode"] == "ARCHIVE_MODEL" and report["archive_delay_ms"] == LAG
    assert report["assets"] == assets and len(report["missing_dvol_end_ms"]) == missing
    assert not report["execution_authorized"] and len(report["runs"]) == 6
    for run in report["runs"]:
        n = report["hours"] - 1
        assert sum(run["sentinel"].values()) == n
        assert run["rechecked_reductions"] <= run["sentinel"].get("VETO", 0)
        assert not run["execution_authorized"]
        assert run["ending_equity"] == pytest.approx(
            INITIAL + run["price_pnl"] + run["funding"] - run["fees"] - run["slippage"]
        )
        ref = run["parity"]
        assert ref["comparable"] + ref["unavailable"] == n
        assert ref["unavailable"] == (missing if run["strategy"] == S2 else 0)
        assert ref["net_delta_pp"] == pytest.approx(run["return_pct"] - ref["reference"]["return_pct"])
        assert ref["proposal_mismatches"] == 0 and ref["max_abs_weight_delta"] < 1e-9
        h = run["helix"]
        assert len(h["surface"]["cells"]) == 9
        assert not h["execution_authorized"] and h["oos_count"] == 2016
        assert len(h["folds"]) == 3
        for fold in h["folds"]:
            first_test = report["start_ms"] + HOUR * fold["test_start"] + LAG
            assert fold["purged"] == 2 and fold["last_label_ms"] < first_test - HOUR
        if h["status"] == "EVALUATED":
            assert all(0 <= h[k] <= 1 for k in ("psr", "dsr", "pbo"))
        else:
            assert all(h[k] is None for k in ("psr", "dsr", "pbo"))


class VetoSequence(Active):
    """Force one independent NET veto and a later attempted reversal."""

    def propose(self, f, i, equity, old, halted):
        if i == 1:
            return Proposal(S2, {"BTC": 0.11, "ETH": -0.03}, 1.0)
        if i == 3:
            return Proposal(S2, {"BTC": -0.08, "ETH": 0.08}, 1.0)
        return Proposal(S2, {"BTC": 0.08, "ETH": -0.08}, 1.0)


def sizing_run(frames, *, model=None, lock=True, switches=SWITCHES):
    return simulate(
        frames,
        model or VetoSequence(),
        MAKER,
        switches=switches,
        trace=True,
        record_units=True,
        lock_after_veto=lock,
    )


def test_sizing_lock_uses_filled_units_until_review_and_preserves_default():
    from veto_intelligence.quant_v3.sleeves.stability import count_events

    frames = [frame(i) for i in range(51)]
    baseline = sizing_run(frames, lock=False)
    locked = sizing_run(frames)
    assert baseline.returns == simulate(frames, VetoSequence(), MAKER, switches=SWITCHES).returns
    assert count_events(baseline, False)["addition_hours_immediately_after_veto"] == 1
    assert count_events(locked, True) == {
        "sizing_vetoes": 1,
        "restricted_hours": 47,
        "addition_hours_in_interval": 0,
        "addition_hours_immediately_after_veto": 0,
    }
    assert locked.audit[1]["verdict"] == "VETO" and locked.audit[1]["reduce_only"]
    assert locked.audit[2]["verdict"] == "PASS" and locked.audit[2]["reduce_only"]
    assert all(
        abs(locked.units_after_fill[2][s]) <= abs(locked.units_after_fill[1][s]) + 1e-12
        for s in ("BTC", "ETH")
    )
    assert not any(locked.units_after_fill[3:48])
    assert locked.units_after_fill[48] and not locked.units_after_fill[49]
    assert not locked.summary["execution_authorized"] and all(
        not d["execution_authorized"] for d in locked.audit
    )
    with pytest.raises(ValueError, match="sizing lock"):
        sizing_run(frames, model=Carry())


def test_lock_does_not_override_missing_dvol_or_kill_switch():
    frames = [frame(i) for i in range(8)]
    frames[2] = replace(frames[2], hour=frames[2].hour.model_copy(update={"eth_dvol": None}))
    run = sizing_run(frames)
    assert run.audit[2]["verdict"] == "UNAVAILABLE" and run.audit[2]["locked"]
    assert not any(run.units_after_fill[2:])
    for switches in (
        KillSwitchState(global_switch=True),
        KillSwitchState(asset_switches=frozenset({"BTC"})),
        None,
    ):
        stopped = sizing_run(frames, switches=switches)
        assert not any(stopped.units_after_fill)
        assert not any(d["reduce_only"] for d in stopped.audit)


def test_sizing_veto_at_scheduled_review_relocks_even_when_flat():
    class VetoAtReview(VetoSequence):
        def propose(self, f, i, equity, old, halted):
            return super().propose(f, 1 if i in (0, 48) else 2, equity, old, halted)

    run = sizing_run([frame(i) for i in range(52)], model=VetoAtReview())
    assert run.audit[48]["sizing_veto"]
    assert all(d["locked"] for d in run.audit)
    assert not any(run.units_after_fill)


def test_locked_decision_cannot_observe_fill_price():
    frames = [frame(i) for i in range(8)]
    before = sizing_run(frames)
    frames[2].hour.quotes["BTC"] = Quote(close=18.0, spot=18.0, volume=1e7)
    after = sizing_run(frames)
    assert before.audit[:2] == after.audit[:2]
    assert after.returns[1] != before.returns[1]
    assert abs(after.units_after_fill[1]["BTC"]) <= abs(after.units_after_fill[0]["BTC"])
    from veto_intelligence.quant_v3.sleeves.stability import increased

    assert increased({"BTC": 1.0}, {"BTC": -0.5})
    assert increased({}, {"BTC": 0.0001})
    assert not increased({"BTC": -0.1}, {"BTC": -0.09})


def test_archive_uses_exact_source_clocks_and_rejects_partial_hours():
    from veto_intelligence.quant_v3.sleeves.archive import SMOKE, STRESS, candle_end, dates

    for period, scale in ((SMOKE, 1), (STRESS, 1), ("2026-01", 1000), ("2026-07", 1000)):
        start = dates(period)[0]
        row = [start * scale, 0, 0, 0, 0, 0, (start + HOUR) * scale - 1]
        assert candle_end(row, "spot", period) == start + HOUR
        row[0] += 1
        with pytest.raises(ValueError, match="unaligned"):
            candle_end(row, "spot", period)
        row[0] -= 1
        row[6] -= 1
        with pytest.raises(ValueError, match="unclosed"):
            candle_end(row, "spot", period)


def test_crosscheck_funding_requires_agreement_and_no_gaps(tmp_path):
    from veto_intelligence.quant_v3.sleeves.archive import crosscheck_funding, label

    t = BASE
    header = "calc_time,funding_interval_hours,last_funding_rate\n"
    path = tmp_path / f"BTC-fr-{label(t)}.csv"
    times = [t, t + 24 * HOUR]
    records = {k: Funding(ts=k + 1, rate=0.0002, mark=100.0) for k in range(t, times[1], 8 * HOUR)}
    lines = [f"{f.ts},8,{f.rate}\n" for f in records.values()]
    path.write_text(header + "".join(lines))
    crosscheck_funding(tmp_path, "BTC", times, t, records)
    for invalid in (lines[1:], lines + lines[:1], [lines[0].replace("0.0002", "0.0003"), *lines[1:]]):
        path.write_text(header + "".join(invalid))
        with pytest.raises(ValueError, match="funding|duplicate"):
            crosscheck_funding(tmp_path, "BTC", times, t, records)
    path.write_text(header + lines[0] + lines[2])
    del records[t + 8 * HOUR]
    with pytest.raises(ValueError, match="cadence"):
        crosscheck_funding(tmp_path, "BTC", times, t, records)


def test_trade_clock_boundary_and_corrupted_groups():
    from veto_intelligence.quant_v3.sleeves.trade_evidence import END, START, rebuild

    trades, groups = [], []
    for i in range(120):
        ts = START + i * 60_000
        key = str(i).encode()
        trades.append((ts, [key, b"3", b"2", b"6"]))
        groups.append((ts, [key, b"3", b"2", key, key]))
    # One aggregate spans the hour boundary. Only trade 60 belongs to hour two.
    trades[59] = (START + HOUR - 2, trades[59][1])
    groups[59] = (START + HOUR - 2, [b"59", b"3", b"4", b"59", b"60"])
    del groups[60]
    for j, (_, row) in enumerate(groups):
        row[0] = str(j).encode()
    assert rebuild(trades, groups) == {START + HOUR: (3.0, 360.0), END: (3.0, 360.0)}
    with pytest.raises(ValueError, match="gap"):
        rebuild(trades, groups[:15] + groups[16:])
    with pytest.raises(ValueError, match="incomplete"):
        rebuild(trades[:-1], groups[:-1])
    with pytest.raises(ValueError, match="incomplete"):
        rebuild(trades, groups[1:])
    with pytest.raises(ValueError, match="quantity"):
        rebuild(trades, [(groups[0][0], [b"0", b"3", b"1", b"0", b"0"]), *groups[1:]])


def test_bad_trade_identity_or_checksum_fails_before_parsing(tmp_path):
    import hashlib

    from veto_intelligence.quant_v3.sleeves.trade_evidence import trade_rows

    (tmp_path / "BTC-trades.zip").write_bytes(b"abc")
    for checksum, asset in (("0" * 64, "BTC"), (hashlib.sha256(b"abc").hexdigest(), "ETH")):
        (tmp_path / "BTC-trades.sha256").write_text(f"{checksum} {asset}USDT-trades-2024-10-28.zip")
        with pytest.raises(ValueError, match="checksum"):
            list(trade_rows(tmp_path, "BTC", "BTCUSDT", "trades"))


def test_futures_proof_rejects_missing_or_unexpected_divergent_bars(tmp_path):
    from veto_intelligence.quant_v3.sleeves.trade_evidence import START, verified_futures

    hours = range(START, START + 3 * HOUR, HOUR)
    out = tmp_path / f"BTC-rest-{START - HOUR}.csv"
    monthly = {t: (500.0, 200.0) for t in hours}
    out.write_text("".join(f"{t - HOUR},0,0,0,500,0,{t - 1},200\n" for t in hours))
    with pytest.raises(ValueError, match="unexpected archive"):
        verified_futures(tmp_path, "BTC", "BTCUSDT", hours, monthly | {START: (300.0, 200.0)})
    with pytest.raises(ValueError, match="incomplete"):
        verified_futures(tmp_path, "BTC", "BTCUSDT", hours, {})


def test_preregistered_decision_never_authorizes_execution():
    from veto_intelligence.quant_v3.sleeves.archive import SMOKE, STRESS
    from veto_intelligence.quant_v3.sleeves.stability import SCENARIOS, decide

    def pair():
        return {
            "baseline": {"return_pct": 0.5, "max_dd_pct": 2.0, "turnover": 8.0},
            "candidate": {
                "return_pct": 1.0,
                "max_dd_pct": 1.9,
                "turnover": 7.0,
                "addition_hours_in_interval": 0,
            },
        }

    windows = {
        p: {"period": p, "hours": n, "scenarios": {cost.name: pair() for cost in SCENARIOS}}
        for p, n in ((STRESS, 2184), (SMOKE, 65))
    }
    assert decide(windows)["decision"] == "FURTHER_RESEARCH_ONLY"
    assert not decide(windows)["execution_authorized"]
    for cost, key, value in [
        ("maker", "return_pct", 0.4),
        ("taker", "max_dd_pct", 2.1),
        ("double_taker", "return_pct", 0.0),
        ("maker", "turnover", 8.0),
    ]:
        w = windows[STRESS]["scenarios"]
        w[cost]["candidate"][key] = value
        assert decide(windows)["decision"] == "REJECT"
        w[cost] = pair()
    windows[SMOKE]["scenarios"]["maker"]["candidate"]["addition_hours_in_interval"] = 1
    assert decide(windows)["decision"] == "REJECT"
    windows[SMOKE]["hours"] -= 1
    with pytest.raises(ValueError, match="incomplete"):
        decide(windows)


def test_frozen_replay_report_matches_published_folds_and_conserves_equity():
    import json

    from veto_intelligence.quant_v3.sleeves.stability import DISCOVERY, SCENARIOS, decide

    root = Path(__file__).resolve().parents[1] / "reports"
    result = json.loads((root / "sleeve2_stability/results.json").read_text())
    assert decide(result["windows"]) == result
    assert result["decision"] == "REJECT"
    assert result["execution_authorized"] is False
    for period, window in result["windows"].items():
        assert window["hours"] == (window["last_close_ms"] - window["first_close_ms"]) // HOUR + 1
        assert not window["execution_authorized"]
        for scenario in SCENARIOS:
            pair = window["scenarios"][scenario.name]
            for side in ("baseline", "candidate"):
                r = pair[side]
                assert sum(r["sentinel"].values()) == window["hours"] - 1
                assert r["ending_equity"] == pytest.approx(
                    INITIAL + r["price_pnl"] + r["funding"] - r["fees"] - r["slippage"], abs=1e-5
                )
                assert not r["execution_authorized"]
            assert pair["candidate"]["addition_hours_in_interval"] == 0
            if period not in DISCOVERY or scenario not in (MAKER, TAKER):
                assert "attribution" not in pair
                continue
            published = json.loads((root / "sleeve_parity" / f"{period}.json").read_text())
            assert published["dataset_id"] == window["dataset_id"]
            ref = next(
                x
                for x in published["runs"]
                if x["strategy"] == S2 and x["scenario"] == scenario.name and not x["enable_rv_q75_gate"]
            )
            a = pair["attribution"]
            assert a["full_fixed_pct"] == ref["return_pct"] == pair["baseline"]["return_pct"]
            assert a["oos_hours"] == 2016
            assert a["aligned_selected_pct"] == ref["helix"]["diagnostic_oos_pct"]
            net = ref["helix"]["flat_start_oos"]["return_pct"]
            assert a["full_fixed_pct"] + sum(a["bridge_pp"].values()) == pytest.approx(net, abs=1e-10)
            for book in ("fixed_from_cash", "selected_from_cash"):
                breakdown = a[book]
                c = breakdown["components_pp"]
                assert breakdown["net_pct"] == pytest.approx(
                    c["price_pnl"] + c["funding"] - c["fees"] - c["slippage"], abs=1e-9
                )
                assert breakdown["net_pct"] == pytest.approx(
                    100 * (np.prod(1 + np.array(breakdown["fold_net_pct"]) / 100) - 1)
                )
