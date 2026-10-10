"""VETO Alpha Factory P001: reconcile truly pre-label frozen replay references.

Controlled operator invocation, private database only. This module CANNOT
place orders, change admission policy, train, or promote trading models.
The pre-outcome source lock was recorded in AF-P001-LOCK-20261010.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
import os
from typing import Any, Mapping

from .alpha_factory_memory import (
    ResearchReceipt, append_receipt, open_connection, verify_receipts,
)

STREAM = "alpha-factory.prospective-p001"
HYPOTHESIS_ID = "AF-P001-FIRST-FUTURE-LABEL"
LOCK_ID = "AF-P001-LOCK-20261010"
OUTCOME_ID = "AF-P001-FORWARD-OUTCOME-20261010"
PROTOCOL = "alpha-factory-prospective-p001-v1"
MIN_MATURITY = timedelta(seconds=300)
CANDIDATES = 8
PAIRS = 4


def as_dict(value: Any) -> dict[str, Any]:
    parsed = json.loads(value) if isinstance(value, str) else value
    if not isinstance(parsed, dict):
        raise ValueError("Expected JSON object")
    return parsed


def as_decimal(value: Any, name: str, *, optional: bool = False) -> Decimal | None:
    if value is None and optional:
        return None
    if value is None or isinstance(value, bool):
        raise ValueError("Invalid numeric source: " + name)
    result = Decimal(str(value))
    if not result.is_finite():
        raise ValueError("Non-finite numeric source: " + name)
    return result


def utc_time(value: Any) -> datetime:
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if not isinstance(value, datetime) or value.tzinfo is None:
        raise ValueError("Timestamp must have an absolute UTC offset")
    return value.astimezone(timezone.utc)


def frozen_integrity(
    snapshots: list[Mapping[str, Any]],
    latest_rows: list[Mapping[str, Any]],
    capture_time: datetime,
) -> list[tuple[dict[str, Any], Mapping[str, Any]]]:
    """Reject data drift, removed IDs, extra source rows and forged pairs."""
    if len(snapshots) != CANDIDATES or len(latest_rows) != CANDIDATES:
        raise ValueError("P001 must contain exactly eight matched source rows")
    original_ids = [x.get("replay_id") for x in snapshots]
    if any(type(i) is not int or i <= 0 for i in original_ids):
        raise ValueError("Invalid locked replay identifier")
    if len(set(original_ids)) != CANDIDATES:
        raise ValueError("Duplicate frozen replay ID")
    current = {x["id"]: x for x in latest_rows}
    if len(current) != CANDIDATES or set(current) != set(original_ids):
        raise ValueError("Source row set differs from frozen manifest")
    paired: dict[tuple[str, datetime], set[str]] = {}
    verified: list[tuple[dict[str, Any], Mapping[str, Any]]] = []
    for frozen in snapshots:
        r = current[frozen["replay_id"]]
        evidence = as_dict(r["evidence"])
        fc = as_dict(evidence.get("edge_forecast") or {})
        timestamp = utc_time(frozen["event_ts"])
        created = utc_time(frozen["created_at"])
        side = frozen.get("candidate_direction")
        if side not in ("long", "short") or not isinstance(frozen.get("symbol"), str):
            raise ValueError("Malformed frozen candidate direction or symbol")
        paired.setdefault((frozen["symbol"], timestamp), set()).add(side)
        numeric_fields = (
            ("score", r["score"], frozen.get("score")),
            ("confidence", r["confidence"], frozen.get("confidence")),
            ("estimated_cost_bps", r["estimated_cost_bps"], frozen.get("estimated_cost_bps")),
            ("forecast_directional_bps", fc.get("directional_edge_bps"), frozen.get("forecast_directional_bps")),
            ("required_edge_bps", evidence.get("required_edge_bps"), frozen.get("required_edge_bps")),
        )
        for name, live, stored in numeric_fields:
            if as_decimal(live, name, optional=True) != as_decimal(stored, name, optional=True):
                raise ValueError("Changed historical source field: " + name)
        if (
            r["symbol"] != frozen["symbol"]
            or utc_time(r["event_ts"]) != timestamp
            or utc_time(r["created_at"]) != created
            or r["decision"] != frozen["observed_decision"]
            or evidence.get("candidate_direction") != side
            or fc.get("available") != frozen.get("forecast_available")
            or fc.get("methodology_version") != frozen.get("methodology")
            or fc.get("training_model_version") != frozen.get("training_version")
            or created > capture_time
        ):
            raise ValueError("Historical replay provenance changed after source capture")
        verified.append((frozen, r))
    if len(paired) != PAIRS or any(sides != {"long", "short"} for sides in paired.values()):
        raise ValueError("Source lock did not contain four intact LONG/SHORT event pairs")
    return verified


def evaluate_locked(
    snapshots: list[Mapping[str, Any]],
    latest_rows: list[Mapping[str, Any]],
    *,
    capture_time: datetime,
    evaluation_time: datetime,
    reference_hash: str,
    manifest_hash: str,
) -> dict[str, Any]:
    captured = utc_time(capture_time)
    now = utc_time(evaluation_time)
    verified = frozen_integrity(snapshots, latest_rows, captured)
    counts = {"source_rows": CANDIDATES, "unique_event_pairs": PAIRS}
    if now < captured + MIN_MATURITY:
        return {"status": "PENDING_MATURITY", **counts, "eligible": False}
    resolved = 0
    for _frozen, row in verified:
        ts = row["resolved_at"]
        if ts is not None and row["forward_return_bps"] is not None:
            if utc_time(ts) <= captured:
                raise ValueError("Source outcome label was resolved before reference capture")
            as_decimal(row["forward_return_bps"], "forward_return_bps")
            resolved += 1
        elif ts is not None or row["forward_return_bps"] is not None:
            raise ValueError("Partially resolved source outcome")
    if resolved < CANDIDATES:
        return {"status": "PENDING_LABELS", "matured_labeled_rows": resolved, **counts, "eligible": False}
    pairs: dict[tuple[str, datetime], dict[str, tuple[dict[str, Any], Mapping[str, Any]]]] = {}
    for f, row in verified:
        pairs.setdefault((f["symbol"], utc_time(f["event_ts"])), {})[f["candidate_direction"]] = (f, row)
    long_values: list[Decimal] = []
    short_values: list[Decimal] = []
    selected_values: list[Decimal] = []
    abstain = 0
    chosen_long = 0
    chosen_short = 0
    for pair in pairs.values():
        long_f, long_r = pair["long"]
        short_f, short_r = pair["short"]
        # Same asset/time => same underlying observed market return.
        price_move_long = as_decimal(long_r["forward_return_bps"], "long_market_move")
        price_move_short = as_decimal(short_r["forward_return_bps"], "short_market_move")
        if abs(price_move_long - price_move_short) > Decimal("0.0001"):
            raise ValueError("LONG and SHORT labels disagree for identical source event")
        long_net = price_move_long - as_decimal(long_f["estimated_cost_bps"], "long_cost")
        short_net = -price_move_short - as_decimal(short_f["estimated_cost_bps"], "short_cost")
        long_values.append(long_net)
        short_values.append(short_net)
        if long_f["forecast_available"] is not True or short_f["forecast_available"] is not True:
            abstain += 1
            continue
        lp = as_decimal(long_f["forecast_directional_bps"], "pred_long")
        sp = as_decimal(short_f["forecast_directional_bps"], "pred_short")
        if lp == sp:
            abstain += 1
            continue
        if lp > sp:
            chosen_long += 1
            selected_values.append(long_net)
        else:
            chosen_short += 1
            selected_values.append(short_net)
    def avg(values: list[Decimal]) -> float | None:
        return round(float(sum(values) / len(values)), 6) if values else None

    payload: dict[str, Any] = {
        "protocol": PROTOCOL,
        "science_status": "PROSPECTIVE_TINY_SAMPLE_NOT_INDEPENDENT_NOT_VALIDATED",
        "captured_at": captured.isoformat(),
        "evaluated_at": now.isoformat(),
        "minimum_maturity_seconds": int(MIN_MATURITY.total_seconds()),
        "prelabel_frozen_source_receipt_sha256": reference_hash,
        "prelabel_manifest_sha256": manifest_hash,
        "source_unchanged": True,
        "outcomes_were_unresolved_when_frozen": True,
        "resolved_labels_after_capture": CANDIDATES,
        "unique_symbol_event_pairs": PAIRS,
        "chosen_long": chosen_long,
        "chosen_short": chosen_short,
        "abstentions": abstain,
        "selected_observed_pairs": len(selected_values),
        "hypothetical_selected_mean_after_assumed_cost_bps": avg(selected_values),
        "fixed_long_mean_after_assumed_cost_bps": avg(long_values),
        "fixed_short_mean_after_assumed_cost_bps": avg(short_values),
        "selected_positive_pairs": sum(1 for x in selected_values if x > 0),
        "actual_trading_fills": 0,
        "trading_permission": "NONE",
        "training_cache_attested_point_in_time": False,
        "alpha_validated": False,
        "statistical_power_claimed": False,
        "source_independence_claimed": False,
        "operator_comment": "Tiny point-in-time pre-label pilot; four correlated paired events and modeled costs are not a tradable backtest.",
    }
    return {"status": "READY_FOR_PRIVATE_RECEIPT", "eligible": True, "payload": payload, **counts}


async def reconcile_p001(dsn: str) -> dict[str, Any]:
    conn = await open_connection(dsn)
    try:
        # Only trusted server-side data. No user-selected SQL/table or ID.
        async with conn.transaction(isolation="repeatable_read", readonly=True):
            await verify_receipts(conn, STREAM)
            reference = await conn.fetchrow(
                """select observed_at,row_sha256,payload
                from veto.alpha_factory_research_memory
                where stream_id=$1 and idempotency_key=$2""",
                STREAM, LOCK_ID,
            )
            if reference is None:
                raise ValueError("Prospective frozen source receipt does not exist")
            data = as_dict(reference["payload"])
            snapshots = data.get("private_frozen_candidates")
            if data.get("protocol") != PROTOCOL or not isinstance(snapshots, list):
                raise ValueError("Wrong prospective reference protocol")
            if data.get("training_manifest_independently_attested") is not False:
                raise ValueError("Unexpected training-manifest attestation")
            # A human operator may have already reconciled the exact pilot
            # atomically in private Postgres. Never append a competing
            # second receipt with different timestamps/metrics.
            existing = await conn.fetchrow(
                """select event_kind,row_sha256,payload from veto.alpha_factory_research_memory
                   where stream_id=$1 and idempotency_key=$2""",
                STREAM, OUTCOME_ID,
            )
            if existing is not None:
                recorded = as_dict(existing["payload"])
                if (
                    existing["event_kind"] != "FORWARD_OUTCOME"
                    or recorded.get("protocol") != PROTOCOL
                    or recorded.get("point_in_time_locked_source_receipt_sha256")
                        != reference["row_sha256"]
                    or recorded.get("ready_for_scientific_readout") is not True
                    or recorded.get("training_manifest_independently_attested") is True
                    or recorded.get("trading_permission") != "NONE"
                    or recorded.get("modelled_metrics_if_mature") is None
                ):
                    raise ValueError("Existing forward outcome has unsupported provenance")
                return {
                    "status": "EXISTING_VERIFIED_PRIVATE_OUTCOME",
                    "event_sha256": existing["row_sha256"],
                    "research_only": True,
                    "sample_events": PAIRS,
                    "execution_allowed": False,
                    "inserted": False,
                }
            row_ids = [i["replay_id"] for i in snapshots]
            rows = await conn.fetch(
                """select id,symbol,event_ts,created_at,decision,score,confidence,
                          estimated_cost_bps,forward_return_bps,resolved_at,evidence
                     from veto.admission_replay_snapshots
                    where id = any($1::bigint[])""",
                row_ids,
            )
            now = await conn.fetchval("select now()")
            evaluated = evaluate_locked(
                snapshots, [dict(r) for r in rows],
                capture_time=reference["observed_at"], evaluation_time=now,
                reference_hash=reference["row_sha256"],
                manifest_hash=data["candidate_manifest_sha256"],
            )
        if not evaluated["eligible"]:
            return {key: val for key, val in evaluated.items() if key != "payload"}
        receipt = ResearchReceipt(
            stream_id=STREAM,
            idempotency_key=OUTCOME_ID,
            kind="FORWARD_OUTCOME",
            hypothesis_id=HYPOTHESIS_ID,
            dataset_sha256=None,
            payload=evaluated["payload"],
        )
        committed = await append_receipt(conn, receipt)
        verified_chain = await verify_receipts(conn, STREAM)
        return {
            "status": "FORWARD_OUTCOME_RECORDED",
            "inserted": committed["inserted"],
            "event_sha256": committed["row_sha256"],
            "chain": verified_chain["chain"],
            "events": verified_chain["records"],
            "sample_events": PAIRS,
            "research_only": True,
            "execution_allowed": False,
        }
    finally:
        await conn.close()


def main() -> None:
    dsn = os.environ.get("VETO_ALPHA_RESEARCH_DATABASE_URL")
    if not dsn:
        raise SystemExit("Missing dedicated VETO_ALPHA_RESEARCH_DATABASE_URL; research source unchanged.")
    result = asyncio.run(reconcile_p001(dsn))
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
