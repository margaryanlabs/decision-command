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
)
from .paper_partial_fill import build_modeled_slice_fills
from .protective_orders import PROTECTIVE_ORDERS_VERSION, build_protective_bundle


AUTONOMY_PAPER_RUNTIME_VERSION = "autonomy-paper-runtime-v5-partial-fills"
PAPER_FILL_MODEL_VERSION = "autonomy-paper-fill-v5-route-slices"
CANONICAL_PAPER_DECISION_VERSION = "autonomy-canonical-decision-v1"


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
    """Combine independent environment and DB authority without upgrading it."""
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
    leverage_consistent = planned_leverage is None or abs(order_leverage - planned_leverage) <= 1e-9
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
    return ExecutionIntent(
        decision_id=autonomy_cycle_id,
        instrument_id=symbol,
        side=side if side in {"BUY", "SELL"} else "BUY",
        requested_notional_usd=max(requested_notional, 1e-9),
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


def governed_paper_lineage_vetoes(
    *,
    cycle_direction: str | None,
    private_admission_action: str | None,
    private_admission_direction: str | None,
    allocation_state: str | None,
    execution_state: str | None,
    algorithmic_order: dict[str, Any],
) -> tuple[str, ...]:
    """Require the SAME owned governor decision, capital and route authority.

    The SQL Paper Lab's indicator rules cannot authorize this pipeline.
    Admission, the canonical Autonomy order and the portfolio risk allocation
    must describe one identical directional trade with valid protective prices.
    """
    reasons: list[str] = []
    order = algorithmic_order
    side = str(order.get("side") or "").upper()
    direction = "LONG" if side == "BUY" else "SHORT" if side == "SELL" else None
    if direction is None:
        reasons.append("GOVERNED_ORDER_SIDE_MISSING")
    if str(cycle_direction or "").upper() != direction:
        reasons.append("GOVERNED_CYCLE_DIRECTION_MISMATCH")
    if str(private_admission_direction or "").upper() != direction:
        reasons.append("GOVERNED_ADMISSION_DIRECTION_MISMATCH")
    expected_action = ("ENTER_" + direction) if direction else None
    if str(private_admission_action or "").upper() != expected_action:
        reasons.append("GOVERNED_ADMISSION_ACTION_MISMATCH")
    if str(allocation_state or "").upper() not in {"ALLOW", "REDUCE"}:
        reasons.append("GOVERNED_ALLOCATION_NOT_APPROVED")
    if str(execution_state or "").upper() != "ROUTE":
        reasons.append("GOVERNED_EXECUTION_NOT_ROUTABLE")
    entry = _number(order.get("entry"))
    stop = _number(order.get("stop"))
    target = _number(order.get("target"))
    if (
        entry is None or entry <= 0 or stop is None or stop <= 0
        or target is None or target <= 0
        or (direction == "LONG" and not stop < entry < target)
        or (direction == "SHORT" and not target < entry < stop)
    ):
        reasons.append("GOVERNED_PROTECTION_GEOMETRY_INVALID")
    return tuple(dict.fromkeys(reasons))


async def _daily_paper_notional(
    conn: asyncpg.Connection, now: datetime, owner_user_id: str,
) -> float:
    """Risk budget is owner-scoped. Another client's paper trades cannot exhaust it."""
    if not owner_user_id:
        raise ValueError("paper notional risk budget requires bound owner")
    value = await conn.fetchval(
        """select coalesce(sum(approved_notional_usd),0)::float
           from veto.paper_execution_intents
           where mode='PAPER' and gate_decision='ACCEPT'
             and user_id=$2::uuid
             and evaluated_at >= date_trunc('day',$1::timestamptz)""",
        now, owner_user_id,
    )
    return float(value or 0.0)


async def _persist_canonical_autonomy_decision(
    conn: asyncpg.Connection,
    *,
    row: asyncpg.Record,
    admission: asyncpg.Record,
    order: dict[str, Any],
    intent: ExecutionIntent,
    gate: Any,
    control_identity: str,
) -> str | None:
    """Persist a real READY autonomy proposal into the immutable decision graph.

    No synthetic WAIT/VETO rows are manufactured. A canonical decision exists
    only when the upstream autonomy layer produced a complete entry/stop/target
    proposal with positive notional and a bound paper owner.
    """
    owner_user_id = row.get("owner_user_id")
    if owner_user_id is None:
        return None
    entry = _number(order.get("entry"))
    stop = _number(order.get("stop"))
    target = _number(order.get("target"))
    notional = _number(order.get("notional_usd"))
    side = str(order.get("side") or "").upper()
    if (
        entry is None or entry <= 0
        or stop is None or stop <= 0
        or target is None or target <= 0
        or notional is None or notional <= 0
        or side not in {"BUY", "SELL"}
    ):
        return None

    direction = "LONG" if side == "BUY" else "SHORT"
    # Preserve the proposed trade geometry exactly. Invalid geometry must fail
    # closed rather than creating a misleading outcome sample.
    if direction == "LONG" and not (stop < entry < target):
        return None
    if direction == "SHORT" and not (target < entry < stop):
        return None

    feature = await conn.fetchrow(
        """select event_ts,market_integrity_score,features
             from veto.feature_snapshots
            where upper(symbol)=upper($1) and event_ts <= $2
            order by event_ts desc limit 1""",
        row["symbol"],
        row["admission_event_ts"],
    )
    regime = await conn.fetchrow(
        """select observed_at,primary_regime,confidence,data_quality_score,probabilities
             from veto.regime_snapshots
            where (
                upper(coalesce(instrument_id,''))=upper($1)
                or instrument_id in (
                  select canonical_id from veto.instruments
                   where upper(canonical_asset)=upper($1)
                )
              )
              and observed_at <= $2
            order by observed_at desc limit 1""",
        row["symbol"],
        row["admission_event_ts"],
    )

    feature_payload = _json_object(feature["features"]) if feature is not None else {}
    admission_evidence = _json_object(admission["evidence"])
    external_context = _json_object(admission_evidence.get("external_context"))
    data_quality_status = str(
        feature_payload.get("data_quality_status")
        or admission_evidence.get("data_quality_status")
        or "UNKNOWN"
    )
    data_quality_score = (
        _number(feature_payload.get("data_quality_score"))
        or (_number(feature["market_integrity_score"]) if feature is not None else None)
        or (_number(regime["data_quality_score"]) if regime is not None else None)
        or 0.0
    )
    regime_probabilities = (
        _json_object(regime["probabilities"]) if regime is not None else {}
    )
    feature_reference = (
        f"{row['symbol']}:{feature['event_ts'].isoformat()}"
        if feature is not None and feature["event_ts"] is not None
        else f"{row['symbol']}:{row['admission_event_ts'].isoformat()}"
    )
    raw_lineage = [
        f"autonomy_cycle:{row['autonomy_cycle_id']}",
        f"admission:{row['admission_event_ts'].isoformat()}",
        f"allocation:{row['allocation_id']}",
        f"execution_plan:{row['execution_plan_id']}",
    ]
    confidence = max(0.0, min(100.0, float(intent.confidence)))
    gate_reasons = [str(item) for item in getattr(gate, "reasons", ())]
    input_snapshot = _json_object(row["input_snapshot"])

    inserted = await conn.fetchval(
        """insert into veto.decision_records(
             decision_id,user_id,instrument_id,direction,entry,stop,target,position_size,
             account_size,horizon,strategy_tag,decision,confidence,confidence_components,
             expected_value,regime_probabilities,market_context,data_quality,event_risk,
             execution_analysis,portfolio_effect,evidence,counter_evidence,risks,
             feature_snapshot_reference,raw_lineage_references,schema_version,model_version,
             calculation_version,privacy_scope,created_at,expires_at,market_change_indicator
           ) values(
             $1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,null,'multi_horizon',$9,'ENTER',$10,
             $11::jsonb,null,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,
             $17::jsonb,$18::jsonb,$19::jsonb,$20::jsonb,$21::jsonb,$22,$23,
             'decision-object-v1',$24,$25,'PRIVATE_USER',$26,$27,0
           )
           on conflict(decision_id) do nothing
           returning decision_id::text""",
        row["autonomy_cycle_id"],
        owner_user_id,
        row["symbol"],
        direction,
        entry,
        stop,
        target,
        notional,
        row.get("selected_strategy_id") or "paper-autonomy",
        confidence,
        json.dumps({
            "overall": confidence,
            "admission_score": _number(admission["score"]),
            "source": "trade_admission",
            "execution_gate": str(getattr(gate, "decision", "")),
            "execution_mode": str(getattr(gate, "mode", "")),
        }),
        json.dumps(regime_probabilities),
        json.dumps({
            "source_autonomy_cycle_id": str(row["autonomy_cycle_id"]),
            "orchestrator_version": row.get("orchestrator_version"),
            "selected_strategy_family": row.get("selected_strategy_family"),
            "admission_action": admission["action"],
            "canonical_regime": None if regime is None else regime["primary_regime"],
            "regime_observed_at": None if regime is None else regime["observed_at"],
            "input_snapshot": input_snapshot,
        }, default=str),
        json.dumps({
            "status": data_quality_status,
            "score": data_quality_score,
            "feature_event_ts": None if feature is None else feature["event_ts"],
        }, default=str),
        json.dumps({
            "external_context": external_context,
        }, default=str),
        json.dumps({
            "mode": str(getattr(gate, "mode", "")),
            "gate_decision": str(getattr(gate, "decision", "")),
            "gate_reasons": gate_reasons,
            "execution_state": intent.execution_state,
            "estimated_fill_ratio": intent.fill_ratio,
            "estimated_execution_cost_bps": intent.execution_cost_bps,
            "execution_plan_id": str(row["execution_plan_id"]),
            "control_version": control_identity,
            "grants_live_execution_authority": False,
        }),
        json.dumps({
            "paper_portfolio_id": str(row["paper_portfolio_id"]),
            "capital_authority": "PAPER_ONLY",
            "source_class": "PAPER_SIMULATED",
            "grants_live_execution_authority": False,
            "eligible_for_proof_edge": False,
        }),
        json.dumps([
            {
                "source": "trade_admission",
                "event_ts": row["admission_event_ts"].isoformat(),
                "model_version": admission["model_version"],
                "evidence": admission_evidence,
            },
            {
                "source": "autonomy_cycle",
                "cycle_id": str(row["autonomy_cycle_id"]),
                "order_version": order.get("version"),
            },
        ], default=str),
        json.dumps(gate_reasons),
        json.dumps([*list(row.get("reasons") or ()), *gate_reasons]),
        feature_reference,
        raw_lineage,
        str(admission["model_version"] or "admission-unknown"),
        CANONICAL_PAPER_DECISION_VERSION,
        row["admission_event_ts"],
        admission["expires_at"],
    )
    decision_id = inserted or str(row["autonomy_cycle_id"])

    # The outcome worker consumes the same canonical graph. Jobs are idempotent
    # and remain private because the source decision itself is PRIVATE_USER.
    await conn.execute(
        """insert into veto.background_jobs(queue,job_type,idempotency_key,payload,available_at)
           select 'outcomes','MEASURE_DECISION_OUTCOME',
                  $1||':'||h.label||':outcome-path-v2',
                  jsonb_build_object('decision_id',$1::uuid,'horizon',h.label),
                  $2::timestamptz+h.duration
             from (values
               ('5m',interval '5 minutes'),
               ('15m',interval '15 minutes'),
               ('1h',interval '1 hour'),
               ('4h',interval '4 hours'),
               ('24h',interval '24 hours')
             ) as h(label,duration)
           on conflict(queue,idempotency_key) do nothing""",
        decision_id,
        row["admission_event_ts"],
    )
    return decision_id


async def materialize_autonomy_paper(
    pool: asyncpg.Pool,
    *,
    limit: int = 100,
) -> PaperMaterializationStats:
    """Materialize fail-closed SHADOW/PAPER intents and route-slice PAPER fills."""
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
                      c.execution_agent,c.input_snapshot,c.created_at,c.reasons,
                      c.selected_strategy_id,c.selected_strategy_family,c.orchestrator_version,
                      c.paper_portfolio_id::text paper_portfolio_id,
                      p.owner_user_id::text owner_user_id,
                      a.allocation_id::text allocation_id,a.state allocation_state,
                      e.execution_plan_id::text execution_plan_id,e.state execution_state,
                      e.routable_notional_usd::float routable_notional_usd,
                      e.weighted_cost_bps::float weighted_cost_bps,e.venue_snapshot,e.venue_slices,
                      e.instrument_mode,e.margin_mode,e.position_mode,
                      e.leverage::float planned_leverage,e.maximum_leverage::float maximum_leverage,
                      e.required_initial_margin_usd::float required_initial_margin_usd,
                      e.estimated_liquidation_buffer_pct::float estimated_liquidation_buffer_pct,
                      e.maximum_abs_funding_rate_bps::float maximum_abs_funding_rate_bps,
                      e.reduce_only_exits_required
               from veto.bot_autonomy_cycles c
               left join veto.paper_portfolios p
                 on p.paper_portfolio_id=c.paper_portfolio_id
               join lateral (
                 select allocation_id,state
                 from veto.capital_allocation_assessments a
                 where upper(a.instrument_id)=upper(c.symbol)
                   and a.source_admission_event_ts=c.admission_event_ts
                   and ((c.paper_portfolio_id is null and a.paper_portfolio_id is null)
                        or a.paper_portfolio_id=c.paper_portfolio_id)
                 order by a.assessed_at desc limit 1
               ) a on true
               join lateral (
                 select execution_plan_id,allocation_id,state,routable_notional_usd,weighted_cost_bps,
                        venue_snapshot,venue_slices,instrument_mode,margin_mode,position_mode,leverage,
                        maximum_leverage,required_initial_margin_usd,estimated_liquidation_buffer_pct,
                        maximum_abs_funding_rate_bps,reduce_only_exits_required
                 from veto.execution_plans e
                 where upper(e.instrument_id)=upper(c.symbol)
                   and e.source_admission_event_ts=c.admission_event_ts
                   and e.allocation_id=a.allocation_id
                   and ((c.paper_portfolio_id is null and e.paper_portfolio_id is null)
                        or e.paper_portfolio_id=c.paper_portfolio_id)
                 order by e.created_at desc limit 1
               ) e on true
               where c.final_state='READY'
                 and c.mode in ('ALGORITHMIC_PAPER','EXECUTION_AGENT')
               order by c.created_at asc
               limit $1""",
            limit,
        )

        daily_by_owner: dict[str, float] = {}
        for row in rows:
            # Never infer an owner from a NULL legacy cycle, even in SHADOW.
            owner = str(row["owner_user_id"] or "")
            if not owner or not row["paper_portfolio_id"]:
                continue
            if owner not in daily_by_owner:
                daily_by_owner[owner] = await _daily_paper_notional(conn, now, owner)
            daily_used = daily_by_owner[owner]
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
                row["autonomy_cycle_id"], policy.mode.value, control_identity,
            )
            if existing is not None:
                continue

            admission = await conn.fetchrow(
                """select confidence::float,expires_at,score::float,action,direction,
                          evidence,model_version
                   from veto.signal_observations
                   where signal_type='trade_admission'
                     and upper(symbol)=upper($1) and created_at=$2
                     and upper(direction)=upper($3)
                   order by created_at desc limit 1""",
                row["symbol"], row["admission_event_ts"], row["direction"],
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
                autonomy_cycle_id=row["autonomy_cycle_id"], symbol=row["symbol"],
                final_state=row["final_state"], cycle_mode=cycle_mode,
                algorithmic_order=order, execution_agent=agent,
                admission_confidence=confidence,
                admission_event_ts=row["admission_event_ts"],
                admission_expires_at=admission["expires_at"],
                execution_state=row["execution_state"],
                routable_notional_usd=float(row["routable_notional_usd"] or 0.0),
                execution_cost_bps=_number(row["weighted_cost_bps"]),
                planned_leverage=_number(row["planned_leverage"]),
                funding_rate_bps=observed_funding_bps,
            )
            # The DB cycle was computed by VETO's shared autonomy engine.
            # Re-verify its full lineage at execution time; no SQL Lab signal
            # or client-supplied direction can override this safety boundary.
            lineage_vetoes = governed_paper_lineage_vetoes(
                cycle_direction=row["direction"],
                private_admission_action=admission_snapshot.get("action"),
                private_admission_direction=admission_snapshot.get("direction"),
                allocation_state=row["allocation_state"],
                execution_state=row["execution_state"],
                algorithmic_order=order,
            )
            if lineage_vetoes:
                intent = replace(intent, decision_state="WAIT", execution_state="WAIT")
            gate = evaluate_execution_intent(
                intent, policy, daily_notional_used_usd=daily_used, now=now,
            )
            if lineage_vetoes:
                gate = replace(
                    gate, reasons=tuple(dict.fromkeys((*gate.reasons, *lineage_vetoes))),
                )

            async with conn.transaction():
                canonical_decision_id = await _persist_canonical_autonomy_decision(
                    conn,
                    row=row,
                    admission=admission,
                    order=order,
                    intent=intent,
                    gate=gate,
                    control_identity=control_identity,
                )
                intent_id = await conn.fetchval(
                    """insert into veto.paper_execution_intents(
                         decision_id,autonomy_cycle_id,canonical_decision_id,allocation_id,execution_plan_id,
                         source_admission_event_ts,user_id,instrument_id,side,
                         requested_notional_usd,approved_notional_usd,mode,gate_decision,
                         gate_reasons,decision_confidence,execution_state,estimated_fill_ratio,
                         estimated_execution_cost_bps,portfolio_limit_breached,control_version,
                         decision_created_at,decision_expires_at,evaluated_at,
                         instrument_mode,margin_mode,position_mode,leverage,required_initial_margin_usd,
                         estimated_liquidation_buffer_pct,reduce_only_exits_required,paper_portfolio_id)
                       values(null,$1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6::uuid,$7,$8,$9,$10,$11,$12,
                              $13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30::uuid)
                       on conflict do nothing returning intent_id::text""",
                    row["autonomy_cycle_id"], canonical_decision_id, row["allocation_id"], row["execution_plan_id"],
                    row["admission_event_ts"], row["owner_user_id"], row["symbol"], intent.side,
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

                if gate.decision is not ExecutionDecision.ACCEPT or gate.mode is not ExecutionMode.PAPER:
                    continue

                reference_price = _number(order.get("entry"))
                stop_price = _number(order.get("stop"))
                target_price = _number(order.get("target"))
                execution_cost = intent.execution_cost_bps
                if (
                    reference_price is None or reference_price <= 0
                    or stop_price is None or target_price is None
                    or execution_cost is None
                ):
                    raise RuntimeError("accepted PAPER intent lacks entry/stop/target or execution cost")

                modeled_fills = build_modeled_slice_fills(
                    approved_notional_usd=gate.approved_notional_usd,
                    reference_price=reference_price,
                    side=intent.side,
                    venue_slices=tuple(
                        item for item in _json_array(row["venue_slices"])
                        if isinstance(item, dict)
                    ),
                    fallback_execution_cost_bps=execution_cost,
                )
                if not modeled_fills:
                    raise RuntimeError("accepted PAPER intent has no valid execution route slices")

                reduce_only_required = (
                    bool(row["reduce_only_exits_required"])
                    if row["reduce_only_exits_required"] is not None else False
                )
                for modeled in modeled_fills:
                    protection = build_protective_bundle(
                        entry_side=intent.side,
                        planned_entry_price_usd=reference_price,
                        observed_fill_price_usd=modeled.fill_price,
                        filled_quantity=modeled.filled_quantity,
                        stop_price_usd=stop_price,
                        target_price_usd=target_price,
                        reduce_only_required=reduce_only_required,
                    )
                    fill_id = await conn.fetchval(
                        """insert into veto.paper_execution_fills(
                             intent_id,fill_sequence,venue,reference_price,
                             modeled_execution_cost_bps,fill_price,filled_notional_usd,
                             filled_quantity,filled_at,model_version)
                           values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                           on conflict(intent_id,fill_sequence) do nothing returning fill_id::text""",
                        intent_id, modeled.sequence, modeled.venue, reference_price,
                        modeled.modeled_execution_cost_bps, modeled.fill_price,
                        modeled.filled_notional_usd, modeled.filled_quantity,
                        gate.evaluated_at, PAPER_FILL_MODEL_VERSION,
                    )
                    if fill_id is None:
                        continue
                    evidence = {
                        "runtime_version": AUTONOMY_PAPER_RUNTIME_VERSION,
                        "fill_model_version": PAPER_FILL_MODEL_VERSION,
                        "fill_sequence": modeled.sequence,
                        "venue": modeled.venue,
                        "route_slice_notional_usd": modeled.filled_notional_usd,
                        "protection_version": protection.version,
                        "algorithmic_order_version": order.get("version"),
                        "reduce_only_policy_observed": reduce_only_required,
                        "coverage": protection.coverage.value,
                        "grants_execution_authority": protection.grants_execution_authority,
                        "paper_portfolio_id": row["paper_portfolio_id"],
                    }
                    inserted = await conn.execute(
                        """insert into veto.paper_protective_requirements(
                             fill_id,intent_id,autonomy_cycle_id,instrument_id,entry_side,exit_side,
                             planned_entry_price_usd,observed_fill_price_usd,filled_quantity,
                             stop_trigger_price_usd,target_trigger_price_usd,
                             stop_coverage_quantity,target_coverage_quantity,reduce_only_required,
                             coverage_state,grants_execution_authority,evidence,methodology_version)
                           values($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,
                                  true,$14,false,$15::jsonb,$16)
                           on conflict(fill_id) do nothing""",
                        fill_id, intent_id, row["autonomy_cycle_id"], row["symbol"],
                        protection.entry_side, protection.stop.exit_side,
                        protection.planned_entry_price_usd, protection.observed_fill_price_usd,
                        protection.filled_quantity, protection.stop.trigger_price_usd,
                        protection.target.trigger_price_usd, protection.stop.quantity,
                        protection.target.quantity, protection.coverage.value,
                        json.dumps(evidence), PROTECTIVE_ORDERS_VERSION,
                    )
                    if not inserted.endswith("1"):
                        raise RuntimeError("PAPER fill was not atomically paired with protective evidence")
                    fills_written += 1
                daily_by_owner[owner] += gate.approved_notional_usd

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
