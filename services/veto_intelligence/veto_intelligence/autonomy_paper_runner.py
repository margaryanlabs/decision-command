from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .bot_control import sync_bot_risk_profile
from .execution_control import (
    EXECUTION_CONTROL_VERSION,
    ExecutionDecision,
    ExecutionIntent,
    ExecutionMode,
    ExecutionPolicy,
    evaluate_execution_intent,
    load_execution_policy,
    paper_fill_price,
)
from .protective_orders import PROTECTIVE_ORDERS_VERSION, build_protective_bundle


AUTONOMY_PAPER_RUNTIME_VERSION = "autonomy-paper-runtime-v4-portfolio-lineage"
PAPER_FILL_MODEL_VERSION = "autonomy-paper-fill-v4-portfolio-lineage"


@dataclass(frozen=True, slots=True)
class PaperMaterializationStats:
    intents: int = 0
    fills: int = 0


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


def _json_array(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return []
        return decoded if isinstance(decoded, list) else []
    return []


def _confidence_percent(value: Any) -> float:
    number = _number(value)
    if number is None:
        return 0.0
    if 0.0 <= number <= 1.0:
        return number * 100.0
    return max(0.0, min(100.0, number))


def _maximum_abs_funding_bps(value: Any) -> float | None:
    values: list[float] = []
    for row in _json_array(value):
        if not isinstance(row, dict):
            continue
        funding = _number(row.get("funding_rate"))
        if funding is not None:
            values.append(abs(funding * 10_000.0))
    return max(values) if values else None


def _control_identity(
    *,
    execution_policy: ExecutionPolicy,
    bot_control_version: str,
    bot_control_updated_at: datetime,
    bot_mode: str,
) -> str:
    ts = bot_control_updated_at.astimezone(timezone.utc).isoformat()
    return (
        f"{EXECUTION_CONTROL_VERSION}:{AUTONOMY_PAPER_RUNTIME_VERSION}:"
        f"{execution_policy.mode.value}:{execution_policy.risk_profile.value}:"
        f"{execution_policy.instrument_mode.value}:{execution_policy.margin_mode.value}:"
        f"maxlev={execution_policy.maximum_leverage:g}:"
        f"liq={execution_policy.minimum_liquidation_buffer_pct:g}:"
        f"funding={execution_policy.maximum_abs_funding_rate_bps:g}:"
        f"{bot_mode}:{bot_control_version}:{ts}"
    )


def effective_execution_policy(
    environment_policy: ExecutionPolicy,
    *,
    cycle_mode: str,
    current_bot_mode: str,
    bot_kill_switch: bool,
) -> ExecutionPolicy:
    """Combine independent environment and DB authority without ever upgrading it."""
    authority_blocked = (
        bot_kill_switch
        or cycle_mode not in {"ALGORITHMIC_PAPER", "EXECUTION_AGENT"}
        or current_bot_mode != cycle_mode
    )
    return replace(environment_policy, kill_switch=environment_policy.kill_switch or authority_blocked)


def build_persisted_cycle_intent(
    *,
    autonomy_cycle_id: str,
    symbol: str,
    final_state: str,
    cycle_mode: str,
    algorithmic_order: dict[str, Any] | str | None,
    execution_agent: dict[str, Any] | str | None,
    admission_confidence: Any,
    admission_event_ts: datetime,
    admission_expires_at: datetime,
    execution_state: str,
    routable_notional_usd: float,
    execution_cost_bps: float | None,
    planned_leverage: float | None = None,
    funding_rate_bps: float | None = None,
) -> ExecutionIntent:
    order = _json_object(algorithmic_order)
    agent = _json_object(execution_agent)
    side = str(order.get("side") or "").upper()
    requested_notional = _number(order.get("notional_usd")) or 0.0
    order_leverage = _number(order.get("leverage")) or planned_leverage or 1.0
    leverage_consistent = (
        planned_leverage is None or abs(order_leverage - planned_leverage) <= 1e-9
    )

    upstream_ready = (
        final_state == "READY"
        and str(order.get("state") or "").upper() == "READY"
        and side in {"BUY", "SELL"}
        and requested_notional > 0
        and execution_state == "ROUTE"
        and leverage_consistent
    )
    if cycle_mode == "EXECUTION_AGENT":
        upstream_ready = upstream_ready and str(agent.get("state") or "").upper() == "READY"
    elif cycle_mode != "ALGORITHMIC_PAPER":
        upstream_ready = False

    fill_ratio = 0.0
    if requested_notional > 0:
        fill_ratio = max(0.0, min(1.0, routable_notional_usd / requested_notional))

    safe_notional = max(requested_notional, 1e-9)
    return ExecutionIntent(
        decision_id=autonomy_cycle_id,
        instrument_id=symbol,
        side=side if side in {"BUY", "SELL"} else "BUY",
        requested_notional_usd=safe_notional,
        decision_state="ENTER" if upstream_ready else "WAIT",
        confidence=_confidence_percent(admission_confidence),
        decision_created_at=admission_event_ts,
        decision_expires_at=admission_expires_at,
        execution_state="EXECUTABLE" if upstream_ready else "WAIT",
        fill_ratio=fill_ratio,
        execution_cost_bps=execution_cost_bps,
        portfolio_limit_breached=False,
        leverage=order_leverage,
        funding_rate_bps=funding_rate_bps,
    )


async def _daily_paper_notional(conn: asyncpg.Connection, now: datetime) -> float:
    value = await conn.fetchval(
        """select coalesce(sum(approved_notional_usd),0)::float
           from veto.paper_execution_intents
           where mode='PAPER' and gate_decision='ACCEPT'
             and evaluated_at >= date_trunc('day',$1::timestamptz)""",
        now,
    )
    return float(value or 0.0)


async def materialize_autonomy_paper(
    pool: asyncpg.Pool,
    *,
    limit: int = 100,
) -> PaperMaterializationStats:
    """Materialize only fail-closed derivatives-aware SHADOW/PAPER authority."""
    if limit <= 0:
        raise ValueError("limit must be positive")

    server_profile = await sync_bot_risk_profile(pool)
    environment_policy = load_execution_policy(server_profile)
    if environment_policy.mode is ExecutionMode.DISABLED:
        return PaperMaterializationStats()

    now = datetime.now(timezone.utc)
    intents_written = 0
    fills_written = 0

    async with pool.acquire() as conn:
        control = await conn.fetchrow(
            """select mode,risk_profile,kill_switch,control_version,updated_at
               from veto.bot_control_state where singleton=true"""
        )
        if control is None or str(control["risk_profile"]) != server_profile.value:
            return PaperMaterializationStats()

        rows = await conn.fetch(
            """select c.autonomy_cycle_id::text autonomy_cycle_id,c.symbol,c.direction,
                      c.admission_event_ts,c.mode,c.final_state,c.algorithmic_order,
                      c.execution_agent,c.input_snapshot,c.created_at,
                      c.paper_portfolio_id::text paper_portfolio_id,
                      a.allocation_id::text allocation_id,a.state allocation_state,
                      e.execution_plan_id::text execution_plan_id,e.state execution_state,
                      e.routable_notional_usd::float routable_notional_usd,
                      e.weighted_cost_bps::float weighted_cost_bps,e.venue_snapshot,
                      e.instrument_mode,e.margin_mode,e.position_mode,
                      e.leverage::float planned_leverage,e.maximum_leverage::float maximum_leverage,
                      e.required_initial_margin_usd::float required_initial_margin_usd,
                      e.estimated_liquidation_buffer_pct::float estimated_liquidation_buffer_pct,
                      e.maximum_abs_funding_rate_bps::float maximum_abs_funding_rate_bps,
                      e.reduce_only_exits_required
               from veto.bot_autonomy_cycles c
               join lateral (
                 select allocation_id,state
                 from veto.capital_allocation_assessments a
                 where upper(a.instrument_id)=upper(c.symbol)
                   and a.source_admission_event_ts=c.admission_event_ts
                   and (
                     (c.paper_portfolio_id is null and a.paper_portfolio_id is null)
                     or a.paper_portfolio_id=c.paper_portfolio_id
                   )
                 order by a.assessed_at desc limit 1
               ) a on true
               join lateral (
                 select execution_plan_id,allocation_id,state,routable_notional_usd,weighted_cost_bps,
                        venue_snapshot,instrument_mode,margin_mode,position_mode,leverage,
                        maximum_leverage,required_initial_margin_usd,estimated_liquidation_buffer_pct,
                        maximum_abs_funding_rate_bps,reduce_only_exits_required
                 from veto.execution_plans e
                 where upper(e.instrument_id)=upper(c.symbol)
                   and e.source_admission_event_ts=c.admission_event_ts
                   and e.allocation_id=a.allocation_id
                   and (
                     (c.paper_portfolio_id is null and e.paper_portfolio_id is null)
                     or e.paper_portfolio_id=c.paper_portfolio_id
                   )
                 order by e.created_at desc limit 1
               ) e on true
               where c.final_state='READY'
                 and c.mode in ('ALGORITHMIC_PAPER','EXECUTION_AGENT')
               order by c.created_at asc
               limit $1""",
            limit,
        )

        daily_used = await _daily_paper_notional(conn, now)
        for row in rows:
            cycle_mode = str(row["mode"])
            policy = effective_execution_policy(
                environment_policy,
                cycle_mode=cycle_mode,
                current_bot_mode=str(control["mode"]),
                bot_kill_switch=bool(control["kill_switch"]),
            )
            control_identity = _control_identity(
                execution_policy=policy,
                bot_control_version=str(control["control_version"]),
                bot_control_updated_at=control["updated_at"],
                bot_mode=str(control["mode"]),
            )

            existing = await conn.fetchval(
                """select intent_id from veto.paper_execution_intents
                   where autonomy_cycle_id=$1::uuid and mode=$2 and control_version=$3""",
                row["autonomy_cycle_id"],
                policy.mode.value,
                control_identity,
            )
            if existing is not None:
                continue

            admission = await conn.fetchrow(
                """select confidence::float,expires_at
                   from veto.signal_observations
                   where signal_type='trade_admission'
                     and upper(symbol)=upper($1)
                     and created_at=$2
                     and upper(direction)=upper($3)
                   order by created_at desc limit 1""",
                row["symbol"],
                row["admission_event_ts"],
                row["direction"],
            )
            if admission is None or admission["expires_at"] is None:
                continue

            input_snapshot = _json_object(row["input_snapshot"])
            admission_snapshot = _json_object(input_snapshot.get("admission"))
            snapshot_confidence = admission_snapshot.get("confidence") if admission_snapshot else None
            confidence = snapshot_confidence if snapshot_confidence is not None else admission["confidence"]

            order = _json_object(row["algorithmic_order"])
            agent = _json_object(row["execution_agent"])
            observed_funding_bps = _maximum_abs_funding_bps(row["venue_snapshot"])
            intent = build_persisted_cycle_intent(
                autonomy_cycle_id=row["autonomy_cycle_id"],
                symbol=row["symbol"],
                final_state=row["final_state"],
                cycle_mode=cycle_mode,
                algorithmic_order=order,
                execution_agent=agent,
                admission_confidence=confidence,
                admission_event_ts=row["admission_event_ts"],
                admission_expires_at=admission["expires_at"],
                execution_state=row["execution_state"],
                routable_notional_usd=float(row["routable_notional_usd"] or 0.0),
                execution_cost_bps=_number(row["weighted_cost_bps"]),
                planned_leverage=_number(row["planned_leverage"]),
                funding_rate_bps=observed_funding_bps,
            )
            gate = evaluate_execution_intent(intent, policy, daily_notional_used_usd=daily_used, now=now)

            async with conn.transaction():
                intent_id = await conn.fetchval(
                    """insert into veto.paper_execution_intents(
                         decision_id,autonomy_cycle_id,allocation_id,execution_plan_id,
                         source_admission_event_ts,user_id,instrument_id,side,
                         requested_notional_usd,approved_notional_usd,mode,gate_decision,
                         gate_reasons,decision_confidence,execution_state,estimated_fill_ratio,
                         estimated_execution_cost_bps,portfolio_limit_breached,control_version,
                         decision_created_at,decision_expires_at,evaluated_at,
                         instrument_mode,margin_mode,position_mode,leverage,required_initial_margin_usd,
                         estimated_liquidation_buffer_pct,reduce_only_exits_required,paper_portfolio_id)
                       values(null,$1::uuid,$2::uuid,$3::uuid,$4,null,$5,$6,$7,$8,$9,$10,
                              $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
                              $21,$22,$23,$24,$25,$26,$27,$28::uuid)
                       on conflict do nothing returning intent_id::text""",
                    row["autonomy_cycle_id"], row["allocation_id"], row["execution_plan_id"],
                    row["admission_event_ts"], row["symbol"], intent.side,
                    intent.requested_notional_usd, gate.approved_notional_usd,
                    gate.mode.value, gate.decision.value, list(gate.reasons), intent.confidence,
                    intent.execution_state, intent.fill_ratio, intent.execution_cost_bps,
                    intent.portfolio_limit_breached, control_identity, intent.decision_created_at,
                    intent.decision_expires_at, gate.evaluated_at,
                    row["instrument_mode"], row["margin_mode"], row["position_mode"], intent.leverage,
                    row["required_initial_margin_usd"], row["estimated_liquidation_buffer_pct"],
                    bool(row["reduce_only_exits_required"]) if row["reduce_only_exits_required"] is not None else True,
                    row["paper_portfolio_id"],
                )
                if intent_id is None:
                    continue
                intents_written += 1

                if gate.decision is ExecutionDecision.ACCEPT and gate.mode is ExecutionMode.PAPER:
                    reference_price = _number(order.get("entry"))
                    stop_price = _number(order.get("stop"))
                    target_price = _number(order.get("target"))
                    execution_cost = intent.execution_cost_bps
                    if (
                        reference_price is None
                        or reference_price <= 0
                        or stop_price is None
                        or target_price is None
                        or execution_cost is None
                    ):
                        raise RuntimeError(
                            "accepted PAPER intent lacks entry/stop/target or execution cost"
                        )
                    fill_price = paper_fill_price(
                        reference_price=reference_price,
                        side=intent.side,
                        execution_cost_bps=execution_cost,
                    )
                    quantity = gate.approved_notional_usd / fill_price
                    reduce_only_required = (
                        bool(row["reduce_only_exits_required"])
                        if row["reduce_only_exits_required"] is not None
                        else False
                    )
                    protection = build_protective_bundle(
                        entry_side=intent.side,
                        planned_entry_price_usd=reference_price,
                        observed_fill_price_usd=fill_price,
                        filled_quantity=quantity,
                        stop_price_usd=stop_price,
                        target_price_usd=target_price,
                        reduce_only_required=reduce_only_required,
                    )

                    fill_id = await conn.fetchval(
                        """insert into veto.paper_execution_fills(
                             intent_id,reference_price,modeled_execution_cost_bps,fill_price,
                             filled_notional_usd,filled_quantity,filled_at,model_version)
                           values($1::uuid,$2,$3,$4,$5,$6,$7,$8)
                           on conflict(intent_id) do nothing returning fill_id::text""",
                        intent_id, reference_price, execution_cost, fill_price,
                        gate.approved_notional_usd, quantity, gate.evaluated_at,
                        PAPER_FILL_MODEL_VERSION,
                    )
                    if fill_id is not None:
                        evidence = {
                            "runtime_version": AUTONOMY_PAPER_RUNTIME_VERSION,
                            "fill_model_version": PAPER_FILL_MODEL_VERSION,
                            "protection_version": protection.version,
                            "algorithmic_order_version": order.get("version"),
                            "reduce_only_policy_observed": reduce_only_required,
                            "coverage": protection.coverage.value,
                            "grants_execution_authority": protection.grants_execution_authority,
                            "paper_portfolio_id": row["paper_portfolio_id"],
                        }
                        inserted_protection = await conn.execute(
                            """insert into veto.paper_protective_requirements(
                                 fill_id,intent_id,autonomy_cycle_id,instrument_id,entry_side,exit_side,
                                 planned_entry_price_usd,observed_fill_price_usd,filled_quantity,
                                 stop_trigger_price_usd,target_trigger_price_usd,
                                 stop_coverage_quantity,target_coverage_quantity,reduce_only_required,
                                 coverage_state,grants_execution_authority,evidence,methodology_version)
                               values($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,
                                      true,$14,false,$15::jsonb,$16)
                               on conflict(fill_id) do nothing""",
                            fill_id,
                            intent_id,
                            row["autonomy_cycle_id"],
                            row["symbol"],
                            protection.entry_side,
                            protection.stop.exit_side,
                            protection.planned_entry_price_usd,
                            protection.observed_fill_price_usd,
                            protection.filled_quantity,
                            protection.stop.trigger_price_usd,
                            protection.target.trigger_price_usd,
                            protection.stop.quantity,
                            protection.target.quantity,
                            protection.coverage.value,
                            json.dumps(evidence),
                            PROTECTIVE_ORDERS_VERSION,
                        )
                        if not inserted_protection.endswith("1"):
                            raise RuntimeError(
                                "PAPER fill was not atomically paired with protective evidence"
                            )
                        fills_written += 1
                        daily_used += gate.approved_notional_usd

    return PaperMaterializationStats(intents_written, fills_written)


async def autonomy_paper_loop(
    pool: asyncpg.Pool,
    *,
    interval_seconds: int = 2,
) -> None:
    while True:
        try:
            await materialize_autonomy_paper(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"autonomy-paper error: {exc}")
        await asyncio.sleep(interval_seconds)
