"""VETO Alpha Factory P002: bounded six-hour pre-label research episodes.

Research-only. Deterministic BTC/ETH/... rotation, ONE asset/time pair at most
per UTC six-hour slot. Atomic Postgres selection+append only while both forward
labels are absent; no source rows, trading orders, capital, forecasts or risk
policy are ever mutated. Running the scheduler remains optional and dormant
until the reviewed workflow is on main and its private DB secret is wired.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
import os
from pathlib import Path
from typing import Any, Mapping

from .alpha_factory_memory import (
    ResearchReceipt, append_receipt, open_connection, verify_receipts,
)

STREAM = "alpha-factory.prospective-p002"
HYPOTHESIS = "AF-P002-SIX-HOUR-DISTINCT-EPISODES"
PROTOCOL = "alpha-factory-prospective-p002-v1"
ANCHOR = datetime(2026, 10, 10, 18, tzinfo=timezone.utc)
ASSETS = ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK", "AAVE", "SUI")
MIN_MATURITY = timedelta(seconds=600)
CAPTURE_WINDOW = timedelta(hours=1)
SLOT_WIDTH = timedelta(hours=6)
REPO_ROOT = Path(__file__).resolve().parents[3]
FIXED_CAPTURE_QUERY = REPO_ROOT / "research/alpha-factory/AF-P002-lock-six-hour-slot.sql"
_SOURCE_SQL = """
select id,symbol,event_ts,created_at,decision,score,confidence,
       estimated_cost_bps,forward_return_bps,resolved_at,evidence
from veto.admission_replay_snapshots
where id = any($1::bigint[]) and model_version='admission-v0.3-empirical-edge'
"""


def timestamp(value: Any) -> datetime:
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if not isinstance(value, datetime) or value.tzinfo is None:
        raise ValueError("Timestamp must have an offset")
    return value.astimezone(timezone.utc)


def decimal(value: Any, name: str, *, optional: bool = False) -> Decimal | None:
    if value is None and optional:
        return None
    if isinstance(value, bool) or value is None:
        raise ValueError("Missing numeric value: " + name)
    n = Decimal(str(value))
    if not n.is_finite():
        raise ValueError("Non-finite numeric value: " + name)
    return n


def json_object(x: Any) -> dict[str, Any]:
    v = json.loads(x) if isinstance(x, str) else x
    if not isinstance(v, dict):
        raise ValueError("Research payload must be JSON object")
    return v


def expected_slot(instant: datetime) -> tuple[datetime, int, str]:
    t = timestamp(instant)
    if t < ANCHOR:
        raise ValueError("P002 has not started")
    index = int((t - ANCHOR).total_seconds() // SLOT_WIDTH.total_seconds())
    start = ANCHOR + SLOT_WIDTH * index
    return start, index, ASSETS[index % len(ASSETS)]


def assess_reference(
    payload: Mapping[str, Any],
    receipt_at: datetime,
    current: list[Mapping[str, Any]],
    now: datetime,
    ref_hash: str,
) -> dict[str, Any]:
    """Pure, fail-closed P002 exact-source verification and outcome assessment."""
    observed = timestamp(receipt_at)
    present = timestamp(now)
    if payload.get("protocol") != PROTOCOL or payload.get("research_only") is not True:
        raise ValueError("Unexpected research reference format")
    if payload.get("training_attested") is not False or payload.get("execution_authority") != "NONE":
        raise ValueError("Unexpected model-training or execution authority")
    slot = timestamp(payload.get("slot_start_utc"))
    start, slot_idx, asset = expected_slot(slot)
    if start != slot or payload.get("slot_index") != slot_idx or payload.get("deterministic_symbol") != asset:
        raise ValueError("Observed asset is not from the registered slot rotation")
    claimed_capture = timestamp(payload.get("captured_at"))
    if claimed_capture < start or claimed_capture >= start + CAPTURE_WINDOW:
        raise ValueError("Source was selected outside the predeclared one-hour slot")
    if abs((observed - claimed_capture).total_seconds()) > 10:
        raise ValueError("Observed ledger time must track atomic source capture")
    manifest = payload.get("frozen")
    if not isinstance(manifest, list) or len(manifest) != 2:
        raise ValueError("A slot requires exactly one LONG and SHORT reference pair")
    if payload.get("sample_rows") != 2 or payload.get("unique_symbol_times") != 1:
        raise ValueError("Corrupt source reference counts")
    if len(current) != 2:
        raise ValueError("Missing an original replay row")
    idx: dict[int, Mapping[str, Any]] = {}
    for row in current:
        if type(row["id"]) is not int or row["id"] in idx:
            raise ValueError("Duplicate or invalid source replay IDs")
        idx[row["id"]] = row
    frozen_by_side: dict[str, Mapping[str, Any]] = {}
    resolved_rows = 0
    for ref in manifest:
        if not isinstance(ref, dict) or type(ref.get("replay_id")) is not int:
            raise ValueError("Invalid frozen replay source")
        row = idx.get(ref["replay_id"])
        if row is None:
            raise ValueError("Replay source differs from frozen reference")
        side = ref.get("candidate_direction")
        if side not in ("long", "short") or side in frozen_by_side:
            raise ValueError("Invalid or duplicate frozen candidate direction")
        frozen_by_side[side] = (ref, row)
        evidence = json_object(row["evidence"])
        forecast = json_object(evidence.get("edge_forecast") or {})
        source_time = timestamp(ref["event_ts"])
        source_created = timestamp(ref["created_at"])
        if (
            ref["symbol"] != asset or row["symbol"] != asset or
            row["decision"] != ref["observed_decision"] or
            evidence.get("candidate_direction") != side or
            timestamp(row["event_ts"]) != source_time or
            timestamp(row["created_at"]) != source_created or
            source_time >= claimed_capture or source_created > claimed_capture or
            source_time < claimed_capture - timedelta(seconds=90) or
            source_created < claimed_capture - timedelta(seconds=90) or
            ref.get("forward_label_at_capture") != "UNRESOLVED" or
            forecast.get("available") != ref.get("forecast_available") or
            forecast.get("methodology_version") != ref.get("methodology") or
            forecast.get("training_model_version") != ref.get("training_version")
        ):
            raise ValueError("Replay source/metadata differs from pre-label capture")
        for label, a, b in (
            ("score",row["score"],ref.get("score")),
            ("confidence",row["confidence"],ref.get("confidence")),
            ("estimated_cost_bps",row["estimated_cost_bps"],ref.get("estimated_cost_bps")),
            ("forecast_directional_bps",forecast.get("directional_edge_bps"),ref.get("forecast_directional_bps")),
            ("required_edge_bps",evidence.get("required_edge_bps"),ref.get("required_edge_bps")),
        ):
            if decimal(a,label,optional=True) != decimal(b,label,optional=True):
                raise ValueError("Drifted historical replay " + label)
        if (row["resolved_at"] is None) != (row["forward_return_bps"] is None):
            raise ValueError("Partially resolved forward label")
        if row["resolved_at"] is not None:
            if timestamp(row["resolved_at"]) > present:
                raise ValueError("Future label cannot be visible at research evaluation time")
            if timestamp(row["resolved_at"]) <= claimed_capture or timestamp(row["resolved_at"]) <= source_time:
                raise ValueError("Lookahead or contradictory label timestamp")
            decimal(row["forward_return_bps"],"resolved return")
            resolved_rows += 1
    if set(frozen_by_side) != {"long", "short"}:
        raise ValueError("Both directional candidates are required")
    long_ref,long_current = frozen_by_side["long"]
    short_ref,short_current = frozen_by_side["short"]
    if timestamp(long_ref["event_ts"]) != timestamp(short_ref["event_ts"]):
        raise ValueError("Paired directions are not same market event")
    status_base = {
        "slot_start_utc": slot.isoformat(),
        "slot_index":slot_idx,
        "symbol":asset,
        "source_receipt_sha256":ref_hash,
        "source_rows":2,
        "resolved_source_rows":resolved_rows,
        "research_only":True,
        "execution_authority":"NONE",
    }
    if present < claimed_capture + MIN_MATURITY:
        return {"status":"PENDING_MATURITY",**status_base}
    if resolved_rows != 2:
        return {"status":"PENDING_LABELS",**status_base}
    market_long = decimal(long_current["forward_return_bps"],"long future outcome")
    market_short = decimal(short_current["forward_return_bps"],"short future outcome")
    if abs(market_long-market_short) > Decimal("0.0001"):
        raise ValueError("Paired future labels disagree on same market event")
    lc = decimal(long_ref["estimated_cost_bps"],"frozen long cost")
    sc = decimal(short_ref["estimated_cost_bps"],"frozen short cost")
    long_net,short_net = market_long-lc,-market_short-sc
    if long_ref["forecast_available"] is True and short_ref["forecast_available"] is True:
        long_fc = decimal(long_ref["forecast_directional_bps"],"frozen long forecast")
        short_fc = decimal(short_ref["forecast_directional_bps"],"frozen short forecast")
        selection = "LONG" if long_fc>short_fc else "SHORT" if short_fc>long_fc else "ABSTAIN"
    else:
        selection = "ABSTAIN"
    selected = long_net if selection=="LONG" else short_net if selection=="SHORT" else None
    return {
        "status":"READY_FOR_IMMUTABLE_OUTCOME",
        **status_base,
        "protocol":PROTOCOL,
        "resolved_after_capture":True,
        "selected_direction":selection,
        "selected_modelled_after_assumed_cost_bps":round(float(selected),6) if selected is not None else None,
        "fixed_long_modelled_after_assumed_cost_bps":round(float(long_net),6),
        "fixed_short_modelled_after_assumed_cost_bps":round(float(short_net),6),
        "positive_selected_event":bool(selected>0) if selected is not None else None,
        "point_in_time_training_attested":False,
        "actual_trading_fills":0,
        "no_statistical_alpha_claim":True,
        "science_state":"SINGLE_SLOT_RESEARCH_NOT_INDEPENDENT_VALIDATION",
    }


async def process(dsn: str) -> dict[str, Any]:
    conn = await open_connection(dsn)
    try:
        verified = await verify_receipts(conn,STREAM)
        if verified["records"] < 1:
            raise ValueError("P002 protocol precommit missing; cannot capture blindly")
        proto = await conn.fetchrow(
            """select row_sha256 from veto.alpha_factory_research_memory
               where stream_id=$1 and idempotency_key='AF-P002-PROTOCOL-20261010'""",STREAM)
        if proto is None or proto["row_sha256"] != "469cb32c31737aee7de2cb639e781ad646c8dd29239af3c0c12aeab09415bc6d":
            raise ValueError("Unexpected frozen P002 protocol fingerprint")

        # One SQL statement atomically selects currently unresolved future labels
        # and appends the frozen source. No separate read/commit race.
        captured = await conn.fetch(FIXED_CAPTURE_QUERY.read_text(encoding="utf8"))
        observations = await conn.fetch(
            """select idempotency_key,row_sha256,observed_at,payload
               from veto.alpha_factory_research_memory
               where stream_id=$1 and event_kind='FORWARD_REFERENCE'
               order by sequence_number asc limit 150""",STREAM)
        outcomes = []
        for obs in observations:
            data = json_object(obs["payload"])
            manifest = data.get("frozen")
            if not isinstance(manifest,list) or len(manifest)!=2:
                raise ValueError("Malformed historical slot reference")
            ids = [int(x["replay_id"]) for x in manifest]
            async with conn.transaction(readonly=True,isolation="repeatable_read"):
                source = await conn.fetch(_SOURCE_SQL,ids)
                server_now = await conn.fetchval("select now()")
            outcome = assess_reference(
                data,obs["observed_at"],[dict(s) for s in source],server_now,obs["row_sha256"])
            if outcome["status"] == "READY_FOR_IMMUTABLE_OUTCOME":
                receipt = ResearchReceipt(
                    stream_id=STREAM,
                    idempotency_key="AF-P002-OUTCOME-"+str(data["slot_index"]).zfill(6),
                    kind="FORWARD_OUTCOME",
                    hypothesis_id=HYPOTHESIS,
                    dataset_sha256=None,
                    payload=outcome,
                )
                # The fixed slot result has one idempotency key; repeat runs
                # must preserve the original timestamp-independent payload.
                prior = await conn.fetchrow(
                    """select event_kind,row_sha256,payload from veto.alpha_factory_research_memory
                       where stream_id=$1 and idempotency_key=$2""",
                    STREAM,receipt.idempotency_key)
                if prior:
                    # A trusted operator might already have recorded the same
                    # exact frozen slot using the gated read-only SQL auditor.
                    # Never write a second competing result for that source.
                    previous = json_object(prior["payload"])
                    if (
                        prior["event_kind"] != "FORWARD_OUTCOME"
                        or previous.get("protocol") != PROTOCOL
                        or previous.get("source_receipt_sha256") != obs["row_sha256"]
                        or previous.get("source_rows") != 2
                        or previous.get("slot_index") != data["slot_index"]
                        or previous.get("execution_authority") != "NONE"
                        or previous.get("point_in_time_training_attested") is not False
                        or previous.get("actual_trading_fills") != 0
                    ):
                        raise ValueError("Stored prospective slot result has incompatible provenance")
                    outcomes.append({"status":"ALREADY_RECORDED","slot":data["slot_index"]})
                else:
                    stored = await append_receipt(conn,receipt)
                    outcomes.append({"status":"NEW_OUTCOME_RECORDED" if stored["inserted"] else "ALREADY_RECORDED",
                                     "slot":data["slot_index"]})
            else:
                outcomes.append({"status":outcome["status"],"slot":data["slot_index"]})
        checked = await verify_receipts(conn,STREAM)
        return {
            "protocol":PROTOCOL,
            "status":"CAPTURED" if captured else "NO_NEW_SLOT_CAPTURE",
            "new_slot_reference_count":len(captured),
            "frozen_episode_count":len(observations),
            "reconciliation_statuses":outcomes,
            "ledger_integrity":checked["chain"],
            "research_only":True,
            "trading_permission":"NONE",
        }
    finally:
        await conn.close()


def main() -> None:
    dsn=os.environ.get("VETO_ALPHA_RESEARCH_DATABASE_URL")
    if not dsn:
        raise SystemExit("No dedicated PRIVATE research DB secret; no source access or writes.")
    print(json.dumps(asyncio.run(process(dsn)),sort_keys=True))


if __name__=="__main__":
    main()
