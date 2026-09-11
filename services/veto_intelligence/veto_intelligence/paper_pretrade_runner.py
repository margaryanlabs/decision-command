from __future__ import annotations

import json
from dataclasses import asdict
from datetime import date, datetime, timezone
from typing import Any

import asyncpg

from .bot_control import BotMode, load_bot_policy
from .capital_allocation import AllocationContext, allocate_capital
from .derivatives_policy import (
    InstrumentMode,
    estimated_liquidation_buffer_pct,
    load_derivatives_policy,
    required_initial_margin_usd,
    select_venues_for_policy,
)
from .execution_router import ExecutionPlan, build_venue_profiles, route_execution
from .fund_factor_map import factor_profile
from .fund_risk import FundPosition, assess_fund_risk
from .paper_capital_context import PaperCapitalContext, load_bound_paper_capital_context
from .paper_risk import PaperPosition, aggregate_risk_snapshot, evaluate_paper_risk
from .pretrade_runtime_runner import _latest_entry_admission, _number, _signed_profile
from .venue_context import fetch_all


PAPER_PRETRADE_RUNTIME_VERSION = "paper-pretrade-runtime-v1"
PAPER_ALLOCATION_VERSION = "paper-capital-allocation-v1"
PAPER_EXECUTION_VERSION = "paper-execution-router-v1"
MAX_PAPER_POSITION_MARK_AGE_SECONDS = 30
MAX_GROSS_LEVERAGE = 2.0
MAX_FACTOR_ABS = 1.0
STRESS_LOSS_BUDGET_PCT = 2.0
PROPOSED_STOP_STRESS_PCT_PER_1X = 1.5


def _age_seconds(ts: datetime | None, now: datetime) -> float | None:
    if ts is None:
        return None
    value = ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
    return max(0.0, (now - value.astimezone(timezone.utc)).total_seconds())


async def _load_or_initialize_risk_state(
    conn: asyncpg.Connection,
    context: PaperCapitalContext,
    *,
    today: date,
) -> dict[str, Any]:
    row = await conn.fetchrow(
        """select session_date,session_start_equity_usd::float session_start_equity_usd,
                  high_watermark_equity_usd::float high_watermark_equity_usd,
                  consecutive_losses,kill_switch,updated_at
             from veto.paper_portfolio_risk_state
            where paper_portfolio_id=$1::uuid
            for update""",
        context.paper_portfolio_id,
    )
    if row is None:
        await conn.execute(
            """insert into veto.paper_portfolio_risk_state(
                 paper_portfolio_id,session_date,session_start_equity_usd,
                 high_watermark_equity_usd,consecutive_losses,kill_switch,
                 source_class,capital_authority,grants_live_execution_authority,
                 eligible_for_proof_edge,updated_at)
               values($1::uuid,$2,$3,$3,0,true,'PAPER_SIMULATED','PAPER_ONLY',false,false,now())
               on conflict(paper_portfolio_id) do nothing""",
            context.paper_portfolio_id,
            today,
            context.equity_usd,
        )
        row = await conn.fetchrow(
            """select session_date,session_start_equity_usd::float session_start_equity_usd,
                      high_watermark_equity_usd::float high_watermark_equity_usd,
                      consecutive_losses,kill_switch,updated_at
                 from veto.paper_portfolio_risk_state
                where paper_portfolio_id=$1::uuid""",
            context.paper_portfolio_id,
        )
    if row is None:
        raise RuntimeError("PAPER_RISK_STATE_UNAVAILABLE")

    state = dict(row)
    session_date = state["session_date"]
    high_water = max(float(state["high_watermark_equity_usd"]), context.equity_usd)
    if session_date != today:
        await conn.execute(
            """update veto.paper_portfolio_risk_state
                  set session_date=$2,session_start_equity_usd=$3,
                      high_watermark_equity_usd=greatest(high_watermark_equity_usd,$3),updated_at=now()
                where paper_portfolio_id=$1::uuid""",
            context.paper_portfolio_id,
            today,
            context.equity_usd,
        )
        state["session_date"] = today
        state["session_start_equity_usd"] = context.equity_usd
        state["high_watermark_equity_usd"] = high_water
    elif high_water > float(state["high_watermark_equity_usd"]):
        await conn.execute(
            """update veto.paper_portfolio_risk_state
                  set high_watermark_equity_usd=$2,updated_at=now()
                where paper_portfolio_id=$1::uuid""",
            context.paper_portfolio_id,
            high_water,
        )
        state["high_watermark_equity_usd"] = high_water
    return state


async def _load_detailed_positions(
    conn: asyncpg.Connection,
    paper_portfolio_id: str,
    *,
    now: datetime,
) -> tuple[tuple[PaperPosition, ...], bool]:
    rows = await conn.fetch(
        """select symbol,side,size_base::float size_base,entry_price::float entry_price,
                  coalesce(mark_price,entry_price)::float mark_price,
                  leverage::float leverage,instrument_mode,margin_mode,updated_at
             from veto.paper_portfolio_positions
            where paper_portfolio_id=$1::uuid and size_base>0
            order by symbol,side""",
        paper_portfolio_id,
    )
    positions: list[PaperPosition] = []
    fresh = True
    for row in rows:
        age = _age_seconds(row["updated_at"], now)
        if age is None or age > MAX_PAPER_POSITION_MARK_AGE_SECONDS:
            fresh = False
        positions.append(PaperPosition(
            symbol=str(row["symbol"]),
            side=str(row["side"]),
            size_base=float(row["size_base"]),
            entry_price=float(row["entry_price"]),
            mark_price=float(row["mark_price"]),
            leverage=float(row["leverage"]),
            instrument_mode=str(row["instrument_mode"]),
            margin_mode=str(row["margin_mode"]),
        ))
    return tuple(positions), fresh


def _fund_risk_positions(context: PaperCapitalContext) -> tuple[FundPosition, ...]:
    return tuple(
        FundPosition(
            account_id=f"paper:{context.paper_portfolio_id}",
            strategy_id="paper-autonomy",
            instrument_id=row.asset,
            signed_notional_usd=row.signed_notional_usd,
            factor_exposures=factor_profile(row.asset).exposures,
        )
        for row in context.positions
    )


def _paper_context_matches(left: PaperCapitalContext, right: PaperCapitalContext | None) -> bool:
    if right is None:
        return False
    return (
        left.paper_portfolio_id == right.paper_portfolio_id
        and left.owner_user_id == right.owner_user_id
        and abs(left.cash_usd - right.cash_usd) <= 1e-8
        and abs(left.equity_usd - right.equity_usd) <= 1e-8
        and left.positions == right.positions
    )


async def produce_paper_pretrade_evidence(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
) -> int:
    # Environment supplies bounded numeric/profile configuration only. The
    # current execution authority is the server-side DB control state.
    bot_policy = load_bot_policy()
    derivatives = load_derivatives_policy(bot_policy.risk_profile)
    if derivatives.instrument_mode is not InstrumentMode.PERPETUAL:
        return 0

    now = datetime.now(timezone.utc)
    async with pool.acquire() as conn:
        async with conn.transaction():
            control = await conn.fetchrow(
                "select mode,risk_profile from veto.bot_control_state where singleton=true"
            )
            if (
                control is None
                or str(control["mode"]) != BotMode.ALGORITHMIC_PAPER.value
                or str(control["risk_profile"]) != bot_policy.risk_profile.value
            ):
                return 0
            context, _ = await load_bound_paper_capital_context(conn)
            if context is None:
                return 0
            risk_state = await _load_or_initialize_risk_state(conn, context, today=now.date())
            detailed_positions, marks_fresh = await _load_detailed_positions(
                conn, context.paper_portfolio_id, now=now
            )
    risk_snapshot = aggregate_risk_snapshot(
        cash_usd=context.cash_usd,
        session_start_equity_usd=float(risk_state["session_start_equity_usd"]),
        high_watermark_equity_usd=float(risk_state["high_watermark_equity_usd"]),
        positions=detailed_positions,
        consecutive_losses=int(risk_state["consecutive_losses"]),
        kill_switch=bool(risk_state["kill_switch"]),
        source_fresh=marks_fresh,
    )
    fund_risk_positions = _fund_risk_positions(context)
    fund_risk = assess_fund_risk(context.equity_usd, fund_risk_positions)
    current_gross = sum(abs(row.signed_notional_usd) for row in context.positions)
    written = 0

    for symbol in symbols:
        read_now = datetime.now(timezone.utc)
        async with pool.acquire() as conn:
            admission = await _latest_entry_admission(conn, symbol, read_now)
            if admission is None:
                continue
            existing = await conn.fetchval(
                """select allocation_id from veto.capital_allocation_assessments
                   where upper(instrument_id)=upper($1)
                     and source_admission_event_ts=$2
                     and methodology_version=$3
                     and paper_portfolio_id=$4::uuid
                   limit 1""",
                symbol, admission["event_ts"], PAPER_ALLOCATION_VERSION,
                context.paper_portfolio_id,
            )
        if existing is not None:
            continue

        paper_risk = evaluate_paper_risk(
            risk_snapshot,
            proposed_notional_usd=bot_policy.maximum_order_notional_usd,
        )
        venue_rows = []
        execution_capacity = 0.0
        if paper_risk.allow_new_entries:
            try:
                all_rows = await fetch_all(symbol)
                venue_rows = select_venues_for_policy(all_rows, derivatives)
            except Exception as exc:
                print(f"paper-pretrade venue context degraded for {symbol}: {exc}")
                venue_rows = []
            if venue_rows:
                profiles = build_venue_profiles(
                    venue_rows,
                    target_notional_usd=max(1.0, bot_policy.maximum_order_notional_usd),
                )
                execution_capacity = sum(
                    row.capacity_usd for row in profiles if row.eligible and row.confidence >= 0.45
                )

        allocation = allocate_capital(AllocationContext(
            equity_usd=context.equity_usd,
            current_gross_notional_usd=current_gross,
            maximum_gross_leverage=MAX_GROSS_LEVERAGE,
            current_factor_exposures=fund_risk.factor_exposures,
            maximum_factor_abs=MAX_FACTOR_ABS,
            proposed_factor_exposures=_signed_profile(symbol, str(admission["action"])),
            stress_loss_budget_pct=STRESS_LOSS_BUDGET_PCT,
            proposed_stress_loss_pct_per_1x_equity=PROPOSED_STOP_STRESS_PCT_PER_1X,
            execution_capacity_usd=execution_capacity,
            personal_risk_state="INSUFFICIENT_HISTORY",
            personal_risk_confidence=0.0,
        ))
        maximum = min(allocation.maximum_notional_usd, paper_risk.maximum_new_notional_usd)
        state = "VETO" if maximum <= 0 else "REDUCE" if maximum + 0.01 < allocation.maximum_notional_usd else allocation.state
        binding = "PAPER_RISK" if maximum + 0.01 < allocation.maximum_notional_usd else allocation.binding_constraint
        limits = dict(allocation.constraint_limits_usd)
        limits["PAPER_RISK"] = paper_risk.maximum_new_notional_usd
        reasons = list(allocation.reasons) + list(paper_risk.reasons)

        leverage = derivatives.target_leverage
        liquidation_buffer = estimated_liquidation_buffer_pct(leverage)
        requested = min(bot_policy.maximum_order_notional_usd, maximum)
        required_margin = required_initial_margin_usd(requested, leverage)
        if requested > 0 and venue_rows:
            execution = route_execution(
                venue_rows,
                requested_notional_usd=requested,
                expected_edge_bps=_number(admission["net_edge_bps"]),
                maximum_execution_cost_bps=bot_policy.maximum_execution_cost_bps,
            )
        else:
            execution = ExecutionPlan(
                "VETO", requested, 0.0, None, (), (), tuple(reasons or ["PAPER_RISK_BLOCKED"])
            )

        input_snapshot = {
            "runtime_version": PAPER_PRETRADE_RUNTIME_VERSION,
            "paper_portfolio_id": context.paper_portfolio_id,
            "owner_user_id": context.owner_user_id,
            "source_class": context.source_class,
            "capital_authority": context.capital_authority,
            "observed_equity_eligible": False,
            "grants_live_execution_authority": False,
            "eligible_for_proof_edge": False,
            "equity_usd": context.equity_usd,
            "cash_usd": context.cash_usd,
            "unrealized_pnl_usd": context.unrealized_pnl_usd,
            "current_gross_notional_usd": current_gross,
            "paper_risk": {
                "state": paper_risk.state,
                "allow_new_entries": paper_risk.allow_new_entries,
                "risk_multiplier": paper_risk.risk_multiplier,
                "maximum_new_notional_usd": paper_risk.maximum_new_notional_usd,
                "reasons": list(paper_risk.reasons),
                "risk_version": paper_risk.version,
                "kill_switch": bool(risk_state["kill_switch"]),
                "session_start_equity_usd": risk_snapshot.session_start_equity_usd,
                "high_watermark_equity_usd": risk_snapshot.high_watermark_equity_usd,
                "gross_notional_usd": risk_snapshot.gross_notional_usd,
                "margin_used_usd": risk_snapshot.margin_used_usd,
            },
            "admission": {
                "event_ts": admission["event_ts"].isoformat(),
                "action": admission["action"],
                "confidence": _number(admission["confidence"]),
                "net_edge_bps": _number(admission["net_edge_bps"]),
            },
            "derivatives_policy": {
                "instrument_mode": derivatives.instrument_mode.value,
                "margin_mode": derivatives.margin_mode.value,
                "position_mode": derivatives.position_mode.value,
                "leverage": leverage,
                "maximum_leverage": derivatives.maximum_leverage,
                "required_initial_margin_usd": required_margin,
                "estimated_liquidation_buffer_pct": liquidation_buffer,
                "maximum_abs_funding_rate_bps": derivatives.maximum_abs_funding_rate_bps,
                "reduce_only_exits_required": derivatives.reduce_only_exits_required,
            },
            "market_capacity_is_derived_estimate": True,
        }
        venue_snapshot = [
            {
                "venue": row.venue,
                "health_score": row.health_score,
                "spread_bps": row.spread_bps,
                "market_type": row.market_type,
                "funding_rate": row.funding,
                "volume_24h_usd": row.volume_24h_usd,
            }
            for row in venue_rows
        ]

        persist_now = datetime.now(timezone.utc)
        async with pool.acquire() as conn:
            current_context, _ = await load_bound_paper_capital_context(conn)
            current_admission = await _latest_entry_admission(conn, symbol, persist_now)
            if not _paper_context_matches(context, current_context):
                continue
            if current_admission is None or current_admission["event_ts"] != admission["event_ts"]:
                continue
            async with conn.transaction():
                allocation_id = await conn.fetchval(
                    """insert into veto.capital_allocation_assessments(
                         user_id,instrument_id,assessed_at,proposed_notional_usd,
                         maximum_notional_usd,maximum_notional_pct_equity,state,binding_constraint,
                         constraint_limits_usd,reasons,input_snapshot,methodology_version,
                         source_admission_event_ts,paper_portfolio_id)
                       values($1::uuid,$2,now(),$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13::uuid)
                       on conflict(instrument_id,source_admission_event_ts,methodology_version)
                       where source_admission_event_ts is not null do nothing
                       returning allocation_id""",
                    context.owner_user_id,
                    symbol,
                    bot_policy.maximum_order_notional_usd,
                    maximum,
                    round(100.0 * maximum / context.equity_usd, 3),
                    state,
                    binding,
                    json.dumps(limits),
                    json.dumps(reasons),
                    json.dumps(input_snapshot),
                    PAPER_ALLOCATION_VERSION,
                    admission["event_ts"],
                    context.paper_portfolio_id,
                )
                if allocation_id is None:
                    continue
                result = await conn.execute(
                    """insert into veto.execution_plans(
                         allocation_id,fund_id,instrument_id,created_at,state,
                         requested_notional_usd,routable_notional_usd,expected_edge_bps,
                         weighted_cost_bps,venue_slices,rejected_venues,reasons,venue_snapshot,
                         methodology_version,source_admission_event_ts,instrument_mode,margin_mode,
                         position_mode,leverage,maximum_leverage,required_initial_margin_usd,
                         estimated_liquidation_buffer_pct,maximum_abs_funding_rate_bps,
                         reduce_only_exits_required,paper_portfolio_id)
                       values($1,null,$2,now(),$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,
                              $12,$13,$14,$15,$16,$17,$18,$19,$20,$21,true,$22::uuid)
                       on conflict(instrument_id,source_admission_event_ts,methodology_version)
                       where source_admission_event_ts is not null do nothing""",
                    allocation_id,
                    symbol,
                    execution.state,
                    execution.requested_notional_usd,
                    execution.routable_notional_usd,
                    _number(admission["net_edge_bps"]),
                    execution.weighted_cost_bps,
                    json.dumps([asdict(row) for row in execution.slices]),
                    json.dumps(list(execution.rejected_venues)),
                    json.dumps(list(execution.reasons)),
                    json.dumps(venue_snapshot),
                    PAPER_EXECUTION_VERSION,
                    admission["event_ts"],
                    derivatives.instrument_mode.value,
                    derivatives.margin_mode.value,
                    derivatives.position_mode.value,
                    leverage,
                    derivatives.maximum_leverage,
                    required_margin,
                    liquidation_buffer,
                    derivatives.maximum_abs_funding_rate_bps,
                    context.paper_portfolio_id,
                )
                if not result.endswith("1"):
                    raise RuntimeError("PAPER execution-plan insert lost atomic lineage transaction")
            written += 2
    return written
