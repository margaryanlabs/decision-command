"""Read-only hourly-admission research coverage watch.

Bounded scan of existing VETO replay snapshots; detects missing ENTER coverage,
gaps and weak scores. All outputs are *research annotations*, not operational
admission incidents, capital controls, model promotions or trade triggers.

Requires the existing operator-provisioned PRIVATE database DSN to run.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from typing import Any

from .alpha_factory_memory import ResearchReceipt, append_receipt, open_connection

VERSION = "alpha-factory-admission-coverage-watch-v0.1"
STREAM = "alpha-factory.admission-coverage-watch"
HYPOTHESIS = "AF-GATE-COVERAGE-DIAGNOSTIC"
MIN_SAMPLE = 500
MAX_SAMPLE = 10000
DEFAULT_SCORE_REFERENCE = 64  # frozen from admission.py; NOT necessarily historical policy
# A capped sample is still observable but MUST NOT be generalized to all rows.
SCAN = """
with candidate as materialized (
  select id,event_ts,created_at,decision,score,evidence
    from veto.admission_replay_snapshots
   where model_version='admission-v0.3-empirical-edge'
     and event_ts >= $1::timestamptz and event_ts < $2::timestamptz
     and created_at >= $1::timestamptz and created_at < $2::timestamptz
   order by event_ts desc,id desc
   limit 10001
), sample as materialized (
 select * from candidate order by event_ts desc,id desc limit 10000
)
select
  (select count(*) > 10000 from candidate) as truncated,
  count(*)::integer as observations,
  count(*) filter(where decision in('ENTER_LONG','ENTER_SHORT'))::integer as enter_n,
  count(*) filter(where decision='WAIT')::integer as wait_n,
  count(*) filter(where decision='VETO')::integer as veto_n,
  count(*) filter(where decision not in ('WAIT','VETO','ENTER_LONG','ENTER_SHORT')
                         or decision is null)::integer as unknown_n,
  count(*) filter(where score < 64)::integer as score_below_default_64_n,
  count(*) filter(where evidence->'review_reasons' ? 'FORECAST_EDGE_UNOBSERVED')::integer
    as missing_forecast_n,
  count(*) filter(where evidence->'review_reasons' ? 'EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE')::integer
    as below_cost_hurdle_n,
  count(*) filter(where evidence->'review_reasons' ? 'INCOMPLETE_INDEPENDENT_EVIDENCE')::integer
    as incomplete_evidence_n,
  count(*) filter(where evidence->'review_reasons' ? 'DEGRADED_MARKET_DATA')::integer
    as degraded_data_n,
  min(event_ts) as earliest_event_at,
  max(event_ts) as latest_event_at,
  round(avg(score),3) as mean_score
from sample
"""


def strict_int(x: Any, name: str) -> int:
    if type(x) is not int or x < 0 or x > MAX_SAMPLE:
        raise ValueError(f"Invalid observation count: {name}")
    return x


def classify_coverage(values: dict[str, Any], begin: datetime, end: datetime) -> dict[str, Any]:
    """Refuse malformed counters; expose *no* automatic trading action."""
    if begin.tzinfo is None or end.tzinfo is None or end <= begin:
        raise ValueError("Invalid bounded, offset-aware watch window")
    if end - begin != timedelta(hours=3):
        raise ValueError("Watch window must be exactly three complete UTC hours")
    keys = [
        "observations", "enter_n", "wait_n", "veto_n", "unknown_n",
        "score_below_default_64_n", "missing_forecast_n",
        "below_cost_hurdle_n", "incomplete_evidence_n", "degraded_data_n",
    ]
    counters = {name: strict_int(values.get(name), name) for name in keys}
    total = counters["observations"]
    if sum(counters[name] for name in ("enter_n","wait_n","veto_n","unknown_n")) != total:
        raise ValueError("Decision counts do not reconcile")
    if any(counters[name] > total for name in keys if name != "observations"):
        raise ValueError("Research reason count cannot exceed sample size")
    if type(values.get("truncated")) is not bool:
        raise ValueError("Missing truncation sentinel")
    truncated = values["truncated"]
    latest = values.get("latest_event_at")
    if total and (not isinstance(latest, datetime) or latest.tzinfo is None or
                  not begin <= latest < end):
        raise ValueError("Source watermark outside window")
    if not total and latest is not None:
        raise ValueError("Empty sample with nonempty watermark")
    mean_score = values.get("mean_score")
    if total and (mean_score is None or not 0 <= float(mean_score) <= 100):
        raise ValueError("Invalid observed mean score")
    if not total and mean_score is not None:
        raise ValueError("Unexpected score for empty research sample")
    low_actionability = (
        total >= MIN_SAMPLE and counters["enter_n"] / total <= 0.01 and
        counters["score_below_default_64_n"] / total >= 0.95
    )
    status = (
        "NO_DATA_IN_WINDOW" if total == 0 else
        "INSUFFICIENT_EVIDENCE" if total < MIN_SAMPLE else
        "CAPPED_LOW_ACTIONABILITY" if truncated and low_actionability else
        "CAPPED_MIXED" if truncated else
        "LOW_ACTIONABILITY_RESEARCH_REVIEW" if low_actionability else
        "MIXED_ADMISSION_OBSERVATIONS"
    )
    return {
        "protocol": VERSION,
        "status": status,
        "source": "VETO_PRIVATE_REPLAY_AGGREGATE",
        "model": "admission-v0.3-empirical-edge",
        "window_start": begin.isoformat().replace("+00:00", "Z"),
        "window_end": end.isoformat().replace("+00:00", "Z"),
        "sample_limit": MAX_SAMPLE,
        "potentially_truncated": truncated,
        "counts": counters,
        "latest_event_at": latest.isoformat().replace("+00:00", "Z") if latest else None,
        "mean_score": float(mean_score) if total else None,
        "current_default_reference_score": DEFAULT_SCORE_REFERENCE,
        "default_may_differ_from_historical_policy": True,
        "independent_sample": False,
        "evidence_class": "DESCRIPTIVE_NON_INDEPENDENT_REPLAY_DIAGNOSTIC",
        "human_review": low_actionability or total < MIN_SAMPLE or truncated,
        "trade_permission": "NONE",
        "model_promotion": "BLOCKED",
        "changing_policy": "PROHIBITED",
    }


def watch_receipt(snapshot: dict[str, Any]) -> ResearchReceipt:
    if snapshot.get("protocol") != VERSION or snapshot.get("trade_permission") != "NONE" or \
       snapshot.get("model_promotion") != "BLOCKED" or snapshot.get("changing_policy") != "PROHIBITED":
        raise ValueError("Research monitor may not grant execution authority")
    canonical = json.dumps(snapshot, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf8")
    fingerprint = hashlib.sha256(canonical).hexdigest()
    receipt = ResearchReceipt(
        stream_id=STREAM,
        idempotency_key="AF-COVERAGE-" + fingerprint,
        kind="SOURCE_UNAVAILABLE" if snapshot["status"] == "NO_DATA_IN_WINDOW" else "ADVERSARIAL_REVIEW",
        hypothesis_id=HYPOTHESIS,
        dataset_sha256=None,  # This is an aggregate event; not a raw dataset checksum.
        payload={**snapshot, "manifest_sha256": fingerprint},
    )
    receipt.validate()
    return receipt


def last_complete_window(now: datetime) -> tuple[datetime, datetime]:
    if now.tzinfo is None:
        raise ValueError("Monitor must use aware UTC time")
    end = now.astimezone(timezone.utc).replace(minute=0,second=0,microsecond=0)
    if end > now:
        raise ValueError("Invalid observation clock")
    return end - timedelta(hours=3), end


async def run_once(dsn: str, now: datetime) -> dict[str, Any]:
    begin,end = last_complete_window(now)
    con = await open_connection(dsn)
    try:
        async with con.transaction(readonly=True,isolation="repeatable_read"):
            row = await asyncio.wait_for(con.fetchrow(SCAN,begin,end),timeout=25.0)
        if row is None:
            raise RuntimeError("No research coverage aggregate")
        result = classify_coverage(dict(row),begin,end)
        stored = await append_receipt(con,watch_receipt(result))
        return {
            "status": result["status"],
            "review": result["human_review"],
            "source_rows": result["counts"]["observations"],
            "potentially_truncated": result["potentially_truncated"],
            "event_window": [result["window_start"],result["window_end"]],
            "inserted": stored["inserted"],
            "research_only": True,
        }
    finally:
        await con.close()


def main():
    dsn = os.environ.get("VETO_ALPHA_RESEARCH_DATABASE_URL")
    if not dsn:
        raise SystemExit("VETO_ALPHA_RESEARCH_DATABASE_URL missing; no remote read or mutation attempted")
    result = asyncio.run(run_once(dsn,datetime.now(timezone.utc)))
    print(json.dumps(result,sort_keys=True))


if __name__ == "__main__":
    main()
