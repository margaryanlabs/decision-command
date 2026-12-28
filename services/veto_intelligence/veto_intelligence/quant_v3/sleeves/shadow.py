"""Receipt-only forward study. The sole writer commits each decision before its fill proxy."""

import json
from dataclasses import dataclass

from ...hierarchical_kill_switch import KillSwitchState
from ..exchange import HOUR
from ..feeds import clock
from ..history import require_internal
from .archive import WARMUP, month
from .collector import Capture, decode_batch, download
from .panel import digest, encode, features, verify_closes
from .signals import Active
from .simulation import simulate
from .stability import SCENARIOS

START = month(2027, 1)
INTERVALS = 84 * 24
FINISH = START + INTERVALS * HOUR
DEADLINE = 300_000
SQL = """
SELECT kind,end_ms,received_ms,payload,row_digest,min(written_ms) AS persisted
FROM quant_shadow
WHERE end_ms BETWEEN {first:Int64} AND {last:Int64}
  AND received_ms <= {cutoff:Int64} AND written_ms <= {cutoff:Int64}
GROUP BY kind,end_ms,received_ms,payload,row_digest
ORDER BY end_ms,received_ms
FORMAT JSONEachRow
"""


class StudyUnavailable(ValueError):
    """Safe operational reason, without transport payloads."""


@dataclass(frozen=True)
class Entry:
    kind: str
    end: int
    received: int
    payload: str
    written: int = 0

    @property
    def fingerprint(self):
        return digest(f"{self.kind}/{self.end}/{self.received}/{self.payload}")

    def record(self):
        return {
            "kind": self.kind,
            "end_ms": self.end,
            "received_ms": self.received,
            "payload": self.payload,
            "row_digest": self.fingerprint,
        }


async def load(history, first, last, cutoff):
    require_internal()
    sink = history.sink
    res = await sink.client.post(
        sink.endpoint,
        params={
            "database": sink.database,
            "query": SQL,
            "param_first": first,
            "param_last": last,
            "param_cutoff": cutoff,
        },
    )
    res.raise_for_status()
    journal = {}
    for line in res.text.splitlines():
        d = json.loads(line)
        e = Entry(d["kind"], int(d["end_ms"]), int(d["received_ms"]), d["payload"], int(d["persisted"]))
        if (
            e.fingerprint != d["row_digest"]
            or not first <= e.end <= last
            or not e.end <= e.received <= e.written <= cutoff
        ):
            raise StudyUnavailable("invalid journal record")
        key = (e.kind, e.end)
        if key in journal:
            if e.kind == "SEED" and e.received > journal[key].received:
                continue
            raise StudyUnavailable("conflicting records")
        journal[key] = e
    return journal


async def save_batch(history, data, end, count):
    require_internal()
    events, captures = decode_batch(data, end, count)
    if captures[-1].row.available > clock():
        raise StudyUnavailable("future capture")
    kind = "SEED" if count == WARMUP else "HOUR"
    await history.append(events)
    await verify_closes(history, [c.row for c in captures])
    await history.sink._insert(
        "quant_shadow", [Entry(kind, c.row.end, c.row.available, encode(c)).record() for c in captures]
    )


async def collect(history, client, end):
    """On restart keep the first usable receipt. Only bootstrap before the study opens."""
    if end != clock() // HOUR * HOUR:
        raise StudyUnavailable("only current hour can be observed")
    first = end - WARMUP * HOUR
    journal = await load(history, first, end, clock())
    if end < START and any(
        ("HOUR", t) not in journal and ("SEED", t) not in journal for t in range(first, end, HOUR)
    ):
        await save_batch(history, await download(client, end - HOUR, WARMUP), end - HOUR, WARMUP)
    if ("HOUR", end) not in journal:
        await save_batch(history, await download(client, end, 1), end, 1)
    head = (await load(history, end, end, clock()))["HOUR", end]
    return {"end_ms": end, "received_ms": head.received, "execution_authorized": False}


def canonical(obj):
    return json.dumps(obj, allow_nan=False, sort_keys=True, separators=(",", ":"))


def study(journal, start, end, intervals, *, preview):
    """Recompute all prior decisions against their committed input and predecessor digests."""
    if end < start or end > start + intervals * HOUR or (end - start) % HOUR or (preview and end != start):
        raise StudyUnavailable("invalid study boundaries")
    rows, ids = [], []
    for t in range(start - WARMUP * HOUR, end + 1, HOUR):
        e = journal.get(("HOUR", t))
        if t < start and e is None:
            e = journal.get(("SEED", t))
        if e is None or (not preview and (e.written >= start if t < start else e.written > t + DEADLINE)):
            raise StudyUnavailable("missing or late hour")
        c = Capture.model_validate_json(e.payload)
        row = c.checked(seed=e.kind == "SEED")
        if (row.end, row.available) != (t, e.received):
            raise StudyUnavailable("hour identity mismatch")
        rows.append(row)
        ids.append(e.fingerprint)
    frames = features(rows, WARMUP, pending=True)
    runs = [
        simulate(
            frames,
            Active(rebal_deadband=0.030, enable_rv_q75_gate=False, dvol_target=55.0),
            cost,
            switches=KillSwitchState(),
            trace=True,
            forward_intervals=intervals,
        )
        for cost in SCENARIOS
    ]
    prior = digest("D02B.v2.2.shadow.v1/" + "".join(ids[:WARMUP]))
    pending = None
    for i in range(len(runs[0].audit)):
        t = start + i * HOUR
        decisions = {r.summary["scenario"]: r.audit[i] | {"fill_proxy_ms": None} for r in runs}
        payload = canonical(
            {
                "previous": prior,
                "input_digest": ids[WARMUP + i],
                "decisions": decisions,
                "risk_state": "RESEARCH_NO_EXTERNAL_INCIDENTS",
                "execution_authorized": False,
            }
        )
        if preview:
            return {
                "status": "PREVIEW",
                "end_ms": end,
                "scored_hours": 0,
                "execution_authorized": False,
                "sentinel": {k: v["verdict"] for k, v in decisions.items()},
            }, None
        stored = journal.get(("DECISION", t))
        if stored is None:
            if t != end:
                raise StudyUnavailable("missed decision")
            pending = payload
        else:
            if (
                stored.payload != payload
                or stored.received < journal["HOUR", t].written
                or stored.written > t + DEADLINE
            ):
                raise StudyUnavailable("decision mismatch or missed deadline")
            prior = stored.fingerprint
    done = end == start + intervals * HOUR
    report = {
        "status": "COMPLETE" if done else "SHADOW_RUNNING",
        "end_ms": end,
        "scored_hours": len(frames) - 1,
        "execution_authorized": False,
        "scenarios": [r.summary for r in runs] if len(frames) > 1 else [],
        "input_digest": ids[-1],
        "previous_decision": prior,
    }
    return report, pending


async def advance(history):
    require_internal()
    now = clock()
    end = min(now // HOUR * HOUR, FINISH)
    start = min(end, START)
    journal = await load(history, start - WARMUP * HOUR, end, now)
    report, payload = study(journal, start, end, INTERVALS, preview=end < START)
    if end == FINISH:
        payload = canonical(report)
    if payload is not None:
        kind = "REPORT" if end == FINISH else "DECISION"
        stored = journal.get((kind, end))
        if not stored:
            stamp = clock()
            if kind == "DECISION" and not journal["HOUR", end].written <= stamp <= end + DEADLINE:
                raise StudyUnavailable("decision deadline missed")
            await history.sink._insert("quant_shadow", [Entry(kind, end, stamp, payload).record()])
            stored = (await load(history, end, end, clock()))[kind, end]
        if stored.payload != payload or (kind == "DECISION" and stored.written > end + DEADLINE):
            raise StudyUnavailable("unconfirmed commitment")
        if kind == "DECISION":
            report["previous_decision"] = stored.fingerprint
    return report
