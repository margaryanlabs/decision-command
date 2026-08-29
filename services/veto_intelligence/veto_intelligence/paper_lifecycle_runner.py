from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import asyncpg


PAPER_LIFECYCLE_VERSION = "paper-lifecycle-v1"
PAPER_RECONCILIATION_VERSION = "paper-reconciliation-v1"
PAPER_EXECUTION_OUTCOME_VERSION = "paper-execution-outcome-v1"
DEFAULT_OUTCOME_HORIZON_SECONDS = 60
DEFAULT_MAX_HORIZON_WAIT_SECONDS = 300


@dataclass(frozen=True, slots=True)
class ReconciliationCheck:
    state: str
    code: str
    detail: dict[str, Any]


@dataclass(frozen=True, slots=True)
class PaperExecutionMetrics:
    realized_cost_bps: float
    fill_ratio: float
    adverse_selection_bps: float
    signed_post_fill_return_bps: float


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _json_object(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, dict) else {}
    return {}


def reconcile_modeled_fill(
    *,
    approved_notional_usd: float,
    filled_notional_usd: float,
    fill_price: float,
    filled_quantity: float,
    autonomy_cycle_id: str | None,
    allocation_id: str | None,
    execution_plan_id: str | None,
    source_admission_event_ts: datetime | None,
    lineage_consistent: bool = True,
) -> tuple[ReconciliationCheck, ...]:
    """Verify persisted PAPER state without comparing it to a fictional exchange."""
    failures: list[ReconciliationCheck] = []

    required = {
        "autonomy_cycle_id": autonomy_cycle_id,
        "allocation_id": allocation_id,
        "execution_plan_id": execution_plan_id,
        "source_admission_event_ts": source_admission_event_ts,
    }
    missing = sorted(key for key, value in required.items() if value is None)
    if missing:
        failures.append(ReconciliationCheck("HALT", "PAPER_LINEAGE_GAP", {"missing": missing}))
    if not lineage_consistent:
        failures.append(
            ReconciliationCheck(
                "HALT",
                "PAPER_LINEAGE_MISMATCH",
                {"detail": "execution plan does not match the intent allocation/admission lineage"},
            )
        )

    if approved_notional_usd <= 0 or filled_notional_usd <= 0:
        failures.append(
            ReconciliationCheck(
                "HALT",
                "NON_POSITIVE_PAPER_NOTIONAL",
                {
                    "approved_notional_usd": approved_notional_usd,
                    "filled_notional_usd": filled_notional_usd,
                },
            )
        )
    else:
        tolerance = max(0.01, approved_notional_usd * 1e-6)
        if abs(filled_notional_usd - approved_notional_usd) > tolerance:
            failures.append(
                ReconciliationCheck(
                    "HALT",
                    "PAPER_NOTIONAL_DRIFT",
                    {
                        "approved_notional_usd": approved_notional_usd,
                        "filled_notional_usd": filled_notional_usd,
                        "tolerance_usd": tolerance,
                    },
                )
            )

    if fill_price <= 0 or filled_quantity <= 0:
        failures.append(
            ReconciliationCheck(
                "HALT",
                "INVALID_MODELED_FILL",
                {"fill_price": fill_price, "filled_quantity": filled_quantity},
            )
        )
    else:
        expected_quantity = filled_notional_usd / fill_price
        tolerance = max(1e-12, abs(expected_quantity) * 1e-6)
        if abs(filled_quantity - expected_quantity) > tolerance:
            failures.append(
                ReconciliationCheck(
                    "HALT",
                    "PAPER_QUANTITY_DRIFT",
                    {
                        "filled_quantity": filled_quantity,
                        "expected_quantity": expected_quantity,
                        "tolerance": tolerance,
                    },
                )
            )

    if failures:
        return tuple(failures)
    return (
        ReconciliationCheck(
            "OK",
            "PAPER_FILL_RECONCILED",
            {
                "approved_notional_usd": approved_notional_usd,
                "filled_notional_usd": filled_notional_usd,
            },
        ),
    )


def compute_paper_execution_metrics(
    *,
    side: str,
    reference_price: float,
    fill_price: float,
    requested_notional_usd: float,
    filled_notional_usd: float,
    horizon_mid_price: float,
) -> PaperExecutionMetrics:
    normalized_side = side.strip().upper()
    if normalized_side not in {"BUY", "SELL"}:
        raise ValueError("side must be BUY or SELL")
    if min(reference_price, fill_price, horizon_mid_price) <= 0:
        raise ValueError("prices must be positive")
    if requested_notional_usd <= 0 or filled_notional_usd <= 0:
        raise ValueError("notionals must be positive")

    if normalized_side == "BUY":
        realized_cost = (fill_price / reference_price - 1.0) * 10_000.0
        signed_post_fill = (horizon_mid_price / fill_price - 1.0) * 10_000.0
    else:
        realized_cost = (reference_price - fill_price) / reference_price * 10_000.0
        signed_post_fill = (fill_price - horizon_mid_price) / fill_price * 10_000.0

    fill_ratio = max(0.0, min(1.0, filled_notional_usd / requested_notional_usd))
    adverse_selection = max(0.0, -signed_post_fill)
    return PaperExecutionMetrics(
        realized_cost_bps=round(realized_cost, 6),
        fill_ratio=round(fill_ratio, 8),
        adverse_selection_bps=round(adverse_selection, 6),
        signed_post_fill_return_bps=round(signed_post_fill, 6),
    )


def _fingerprint(intent_id: str, fill_id: str | None, check: ReconciliationCheck) -> str:
    payload = {
        "intent_id": intent_id,
        "fill_id": fill_id,
        "state": check.state,
        "code": check.code,
        "detail": check.detail,
        "version": PAPER_RECONCILIATION_VERSION,
    }
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()
    ).hexdigest()


async def reconcile_autonomy_paper_fills(pool: asyncpg.Pool, *, limit: int = 500) -> int:
    if limit <= 0:
        raise ValueError("limit must be positive")

    findings_written = 0
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select i.intent_id::text intent_id,i.autonomy_cycle_id::text autonomy_cycle_id,
                      i.allocation_id::text allocation_id,i.execution_plan_id::text execution_plan_id,
                      i.source_admission_event_ts,i.approved_notional_usd::float approved_notional_usd,
                      i.evaluated_at,
                      f.fill_id::text fill_id,f.filled_notional_usd::float filled_notional_usd,
                      f.fill_price::float fill_price,f.filled_quantity::float filled_quantity,f.filled_at,
                      p.allocation_id::text plan_allocation_id,
                      p.source_admission_event_ts plan_source_admission_event_ts
               from veto.paper_execution_intents i
               left join veto.paper_execution_fills f on f.intent_id=i.intent_id
               left join veto.execution_plans p on p.execution_plan_id=i.execution_plan_id
               where i.mode='PAPER' and i.gate_decision='ACCEPT'
                 and i.autonomy_cycle_id is not null
                 and not exists (
                   select 1 from veto.paper_execution_reconciliation_findings r
                   where r.intent_id=i.intent_id and r.methodology_version=$1
                 )
               order by i.evaluated_at asc
               limit $2""",
            PAPER_RECONCILIATION_VERSION,
            limit,
        )

        for row in rows:
            intent_id = str(row["intent_id"])
            await conn.execute(
                """insert into veto.paper_execution_lifecycle_events(
                     intent_id,fill_id,sequence,state,observed_at,detail,methodology_version)
                   values($1::uuid,null,1,'INTENT_ACCEPTED',$2,$3::jsonb,$4)
                   on conflict(intent_id,sequence,methodology_version) do nothing""",
                intent_id,
                row["evaluated_at"],
                json.dumps({"approved_notional_usd": row["approved_notional_usd"]}),
                PAPER_LIFECYCLE_VERSION,
            )

            fill_id = str(row["fill_id"]) if row["fill_id"] else None
            if fill_id is None:
                checks = (ReconciliationCheck("HALT", "MISSING_MODELED_FILL", {"intent_id": intent_id}),)
            else:
                await conn.execute(
                    """insert into veto.paper_execution_lifecycle_events(
                         intent_id,fill_id,sequence,state,observed_at,detail,methodology_version)
                       values($1::uuid,$2::uuid,2,'MODELED_FILLED',$3,$4::jsonb,$5)
                       on conflict(intent_id,sequence,methodology_version) do nothing""",
                    intent_id,
                    fill_id,
                    row["filled_at"],
                    json.dumps(
                        {
                            "filled_notional_usd": row["filled_notional_usd"],
                            "fill_price": row["fill_price"],
                            "filled_quantity": row["filled_quantity"],
                        }
                    ),
                    PAPER_LIFECYCLE_VERSION,
                )
                lineage_consistent = (
                    row["plan_allocation_id"] is not None
                    and str(row["plan_allocation_id"]) == str(row["allocation_id"])
                    and row["plan_source_admission_event_ts"] == row["source_admission_event_ts"]
                )
                checks = reconcile_modeled_fill(
                    approved_notional_usd=float(row["approved_notional_usd"] or 0.0),
                    filled_notional_usd=float(row["filled_notional_usd"] or 0.0),
                    fill_price=float(row["fill_price"] or 0.0),
                    filled_quantity=float(row["filled_quantity"] or 0.0),
                    autonomy_cycle_id=row["autonomy_cycle_id"],
                    allocation_id=row["allocation_id"],
                    execution_plan_id=row["execution_plan_id"],
                    source_admission_event_ts=row["source_admission_event_ts"],
                    lineage_consistent=lineage_consistent,
                )

            halt_codes = [check.code for check in checks if check.state == "HALT"]
            if halt_codes:
                await conn.execute(
                    """insert into veto.paper_execution_lifecycle_events(
                         intent_id,fill_id,sequence,state,observed_at,detail,methodology_version)
                       values($1::uuid,$2::uuid,90,'RECONCILIATION_FAILED',now(),$3::jsonb,$4)
                       on conflict(intent_id,sequence,methodology_version) do nothing""",
                    intent_id,
                    fill_id,
                    json.dumps({"codes": halt_codes}),
                    PAPER_LIFECYCLE_VERSION,
                )

            for check in checks:
                result = await conn.execute(
                    """insert into veto.paper_execution_reconciliation_findings(
                         intent_id,fill_id,state,code,detail,fingerprint,methodology_version)
                       values($1::uuid,$2::uuid,$3,$4,$5::jsonb,$6,$7)
                       on conflict(fingerprint) do nothing""",
                    intent_id,
                    fill_id,
                    check.state,
                    check.code,
                    json.dumps(check.detail, default=str),
                    _fingerprint(intent_id, fill_id, check),
                    PAPER_RECONCILIATION_VERSION,
                )
                findings_written += int(result.endswith("1"))

    return findings_written


async def materialize_paper_execution_outcomes(
    pool: asyncpg.Pool,
    *,
    horizon_seconds: int = DEFAULT_OUTCOME_HORIZON_SECONDS,
    maximum_wait_seconds: int = DEFAULT_MAX_HORIZON_WAIT_SECONDS,
    limit: int = 200,
) -> int:
    if horizon_seconds <= 0:
        raise ValueError("horizon_seconds must be positive")
    if maximum_wait_seconds < horizon_seconds:
        raise ValueError("maximum_wait_seconds must be >= horizon_seconds")
    if limit <= 0:
        raise ValueError("limit must be positive")

    now = datetime.now(timezone.utc)
    written = 0
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select i.intent_id::text intent_id,i.autonomy_cycle_id::text autonomy_cycle_id,
                      i.allocation_id::text allocation_id,i.execution_plan_id::text execution_plan_id,
                      i.source_admission_event_ts,i.instrument_id,i.side,
                      i.requested_notional_usd::float requested_notional_usd,
                      i.approved_notional_usd::float approved_notional_usd,
                      i.estimated_execution_cost_bps::float predicted_cost_bps,
                      f.fill_id::text fill_id,f.reference_price::float reference_price,
                      f.fill_price::float fill_price,f.filled_notional_usd::float filled_notional_usd,
                      f.filled_quantity::float filled_quantity,f.filled_at,
                      c.input_snapshot
               from veto.paper_execution_intents i
               join veto.paper_execution_fills f on f.intent_id=i.intent_id
               join veto.bot_autonomy_cycles c on c.autonomy_cycle_id=i.autonomy_cycle_id
               join veto.execution_plans p
                 on p.execution_plan_id=i.execution_plan_id
                and p.allocation_id=i.allocation_id
                and p.source_admission_event_ts=i.source_admission_event_ts
               where i.mode='PAPER' and i.gate_decision='ACCEPT'
                 and i.autonomy_cycle_id is not null
                 and exists (
                   select 1 from veto.paper_execution_reconciliation_findings r
                   where r.intent_id=i.intent_id and r.state='OK'
                     and r.code='PAPER_FILL_RECONCILED'
                     and r.methodology_version=$1
                 )
                 and not exists (
                   select 1 from veto.paper_execution_reconciliation_findings r
                   where r.intent_id=i.intent_id and r.state='HALT'
                     and r.methodology_version=$1
                 )
                 and not exists (
                   select 1 from veto.execution_outcomes o
                   where o.paper_fill_id=f.fill_id
                     and o.methodology_version=$2
                 )
               order by f.filled_at asc
               limit $3""",
            PAPER_RECONCILIATION_VERSION,
            PAPER_EXECUTION_OUTCOME_VERSION,
            limit,
        )

        for row in rows:
            filled_at = row["filled_at"]
            if filled_at is None or now < filled_at + timedelta(seconds=horizon_seconds):
                continue

            target_at = filled_at + timedelta(seconds=horizon_seconds)
            deadline = filled_at + timedelta(seconds=maximum_wait_seconds)
            market = await conn.fetchrow(
                """select event_ts,mid_price::float mid_price
                   from veto.feature_snapshots
                   where upper(symbol)=upper($1)
                     and event_ts >= $2 and event_ts <= $3
                     and mid_price is not null and mid_price > 0
                   order by event_ts asc limit 1""",
                row["instrument_id"],
                target_at,
                deadline,
            )
            if market is None:
                continue

            predicted_cost = _number(row["predicted_cost_bps"])
            if predicted_cost is None:
                continue
            metrics = compute_paper_execution_metrics(
                side=str(row["side"]),
                reference_price=float(row["reference_price"]),
                fill_price=float(row["fill_price"]),
                requested_notional_usd=float(row["requested_notional_usd"]),
                filled_notional_usd=float(row["filled_notional_usd"]),
                horizon_mid_price=float(market["mid_price"]),
            )

            snapshot = _json_object(row["input_snapshot"])
            regime = _json_object(snapshot.get("regime"))
            market_regime = str(regime.get("raw") or "UNKNOWN")
            observed_at = market["event_ts"]
            outcome_id = await conn.fetchval(
                """insert into veto.execution_outcomes(
                     execution_plan_id,decision_id,autonomy_cycle_id,paper_intent_id,paper_fill_id,
                     source_admission_event_ts,outcome_scope,observation_horizon_seconds,
                     venue,symbol,side,observed_at,market_regime,utc_hour,
                     requested_notional_usd,filled_notional_usd,predicted_cost_bps,
                     realized_cost_bps,fill_ratio,adverse_selection_bps,reference_price,
                     average_fill_price,methodology_version)
                   values($1::uuid,null,$2::uuid,$3::uuid,$4::uuid,$5,'PAPER_MODELED',$6,
                          'PAPER_COMPOSITE',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
                   on conflict(paper_fill_id,methodology_version)
                   where paper_fill_id is not null do nothing
                   returning outcome_id::text""",
                row["execution_plan_id"],
                row["autonomy_cycle_id"],
                row["intent_id"],
                row["fill_id"],
                row["source_admission_event_ts"],
                horizon_seconds,
                row["instrument_id"],
                row["side"],
                observed_at,
                market_regime,
                filled_at.astimezone(timezone.utc).hour,
                row["requested_notional_usd"],
                row["filled_notional_usd"],
                predicted_cost,
                metrics.realized_cost_bps,
                metrics.fill_ratio,
                metrics.adverse_selection_bps,
                row["reference_price"],
                row["fill_price"],
                PAPER_EXECUTION_OUTCOME_VERSION,
            )
            if outcome_id is None:
                continue

            await conn.execute(
                """insert into veto.paper_execution_lifecycle_events(
                     intent_id,fill_id,sequence,state,observed_at,detail,methodology_version)
                   values($1::uuid,$2::uuid,3,'OUTCOME_OBSERVED',$3,$4::jsonb,$5)
                   on conflict(intent_id,sequence,methodology_version) do nothing""",
                row["intent_id"],
                row["fill_id"],
                observed_at,
                json.dumps(
                    {
                        "execution_outcome_id": outcome_id,
                        "horizon_seconds": horizon_seconds,
                        "horizon_mid_price": market["mid_price"],
                        "signed_post_fill_return_bps": metrics.signed_post_fill_return_bps,
                        "outcome_scope": "PAPER_MODELED",
                    }
                ),
                PAPER_LIFECYCLE_VERSION,
            )
            written += 1

    return written


async def paper_lifecycle_loop(pool: asyncpg.Pool, *, interval_seconds: int = 5) -> None:
    while True:
        try:
            await reconcile_autonomy_paper_fills(pool)
            await materialize_paper_execution_outcomes(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"paper-lifecycle error: {exc}")
        await asyncio.sleep(interval_seconds)
