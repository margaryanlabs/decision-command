from __future__ import annotations

import asyncio
import json
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .bot_control import load_bot_policy
from .capital_allocation import AllocationContext, allocate_capital
from .capital_governor import (
    CapitalGovernorState,
    CapitalMode,
    bounded_notional,
    evaluate_capital_governor,
)
from .derivatives_policy import (
    DerivativesPolicy,
    estimated_liquidation_buffer_pct,
    load_derivatives_policy,
    required_initial_margin_usd,
    select_venues_for_policy,
)
from .execution_router import build_venue_profiles, route_execution
from .fund_factor_map import factor_profile
from .fund_risk import FundPosition, assess_fund_risk
from .portfolio_circuit_breaker import (
    PortfolioCircuitAction,
    evaluate_portfolio_circuit,
)
from .venue_context import fetch_all


PRETRADE_RUNTIME_VERSION = "pretrade-runtime-v5-portfolio-circuit"
CAPITAL_METHODOLOGY_VERSION = "capital-allocation-v5-portfolio-circuit"
EXECUTION_METHODOLOGY_VERSION = "execution-router-v5-portfolio-circuit"
MAX_ADMISSION_AGE_SECONDS = 30
MAX_ACCOUNT_AGE_SECONDS = 120
MAX_GOVERNOR_AGE_SECONDS = 120
MAX_STRESS_AGE_SECONDS = 120
MAX_GROSS_LEVERAGE = 2.0
MAX_FACTOR_ABS = 1.0
STRESS_LOSS_BUDGET_PCT = 2.0
PROPOSED_STOP_STRESS_PCT_PER_1X = 1.5


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _age_seconds(ts: datetime | None, now: datetime) -> float | None:
    if ts is None:
        return None
    value = ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
    return max(0.0, (now - value.astimezone(timezone.utc)).total_seconds())


def private_candidate_action(
    public_action: Any,
    candidate_action: Any,
) -> str | None:
    """Resolve an entry candidate for a private preflight.

    Public admission intentionally downgrades ENTER to WAIT until private
    portfolio context exists. The private pretrade layer is the place where
    that context is supplied, so it must consume the preserved candidate
    action rather than the public WAIT projection. A WAIT/VETO candidate is
    never upgraded.
    """
    candidate = str(candidate_action or "").upper()
    public = str(public_action or "").upper()
    if candidate in {"ENTER_LONG", "ENTER_SHORT"}:
        return candidate
    if public in {"ENTER_LONG", "ENTER_SHORT"}:
        return public
    return None


def _equity_matches(left: Any, right: Any) -> bool:
    left_value = _number(left)
    right_value = _number(right)
    if left_value is None or right_value is None:
        return False
    tolerance = max(0.01, abs(right_value) * 1e-6)
    return abs(left_value - right_value) <= tolerance


async def _single_observed_fund(conn: asyncpg.Connection, now: datetime) -> dict[str, Any] | None:
    funds = await conn.fetch(
        """select fund_id::text,sum(equity_usd)::float equity_usd,max(observed_at) observed_at
           from veto.fund_accounts where active=true group by fund_id"""
    )
    if len(funds) != 1:
        return None
    equity = _number(funds[0]["equity_usd"])
    observed_at = funds[0]["observed_at"]
    if equity is None or equity <= 0:
        return None
    age = _age_seconds(observed_at, now)
    if age is None or age > MAX_ACCOUNT_AGE_SECONDS:
        return None
    fund_id = str(funds[0]["fund_id"])
    rows = await conn.fetch(
        """select distinct on(account_id,strategy_id,instrument_id)
                account_id,strategy_id,instrument_id,signed_notional_usd::float signed_notional_usd,observed_at
           from veto.fund_positions where fund_id=$1::uuid
           order by account_id,strategy_id,instrument_id,observed_at desc""",
        fund_id,
    )
    positions: list[FundPosition] = []
    position_observed_at: datetime | None = None
    for row in rows:
        row_observed_at = row["observed_at"]
        if row_observed_at is not None:
            if position_observed_at is None or row_observed_at < position_observed_at:
                position_observed_at = row_observed_at
        notional = _number(row["signed_notional_usd"])
        if notional is None or abs(notional) <= 1e-9:
            continue
        profile = factor_profile(str(row["instrument_id"]))
        positions.append(FundPosition(
            account_id=str(row["account_id"]),
            strategy_id=str(row["strategy_id"]),
            instrument_id=str(row["instrument_id"]),
            signed_notional_usd=notional,
            factor_exposures=profile.exposures,
        ))
    if position_observed_at is not None:
        position_age = _age_seconds(position_observed_at, now)
        if position_age is None or position_age > MAX_ACCOUNT_AGE_SECONDS:
            return None
    return {
        "fund_id": fund_id,
        "equity_usd": equity,
        "observed_at": observed_at,
        "position_observed_at": position_observed_at,
        "positions": tuple(positions),
    }


async def _latest_capital_governor(
    conn: asyncpg.Connection,
    fund_id: str,
    now: datetime,
    expected_equity_usd: float,
) -> dict[str, Any] | None:
    row = await conn.fetchrow(
        """select snapshot_id::text snapshot_id,fund_id::text fund_id,observed_at,
                  equity_usd::float equity_usd,peak_equity_usd::float peak_equity_usd,
                  session_start_equity_usd::float session_start_equity_usd,
                  daily_pnl_usd::float daily_pnl_usd,open_risk_usd::float open_risk_usd,
                  consecutive_losses,system_quality_score::float system_quality_score,
                  source_provenance,methodology_version
           from veto.capital_governor_snapshots
           where fund_id=$1::uuid
           order by observed_at desc limit 1""",
        fund_id,
    )
    if row is None:
        return None
    snapshot = dict(row)
    age = _age_seconds(snapshot.get("observed_at"), now)
    if age is None or age > MAX_GOVERNOR_AGE_SECONDS:
        return None
    if not _equity_matches(snapshot.get("equity_usd"), expected_equity_usd):
        return None
    return snapshot


async def _latest_stress_envelope(
    conn: asyncpg.Connection,
    fund_id: str,
    now: datetime,
) -> dict[str, Any] | None:
    active_count = await conn.fetchval(
        "select count(*) from veto.fund_stress_scenarios where active=true"
    )
    if active_count is None or int(active_count) <= 0:
        return None

    rows = await conn.fetch(
        """with active as (
             select scenario_id from veto.fund_stress_scenarios where active=true
           ), latest as (
             select distinct on(r.scenario_id)
                    r.result_id::text result_id,r.scenario_id,r.observed_at,
                    r.loss_pct_equity::float loss_pct_equity,r.state,r.methodology_version
             from veto.fund_stress_results r
             join active a on a.scenario_id=r.scenario_id
             where r.fund_id=$1
             order by r.scenario_id,r.observed_at desc
           )
           select * from latest order by scenario_id""",
        fund_id,
    )
    if len(rows) != int(active_count):
        return None

    snapshots = [dict(row) for row in rows]
    for row in snapshots:
        age = _age_seconds(row.get("observed_at"), now)
        if age is None or age > MAX_STRESS_AGE_SECONDS:
            return None
        loss = _number(row.get("loss_pct_equity"))
        if loss is None or loss < 0:
            return None

    worst = max(snapshots, key=lambda row: float(row["loss_pct_equity"]))
    oldest_observed_at = min(row["observed_at"] for row in snapshots)
    return {
        "scenario_count": int(active_count),
        "result_ids": tuple(str(row["result_id"]) for row in snapshots),
        "oldest_observed_at": oldest_observed_at,
        "worst_scenario_id": str(worst["scenario_id"]),
        "worst_loss_pct_equity": float(worst["loss_pct_equity"]),
        "states": {str(row["scenario_id"]): str(row["state"]) for row in snapshots},
        "methodology_versions": {
            str(row["scenario_id"]): str(row["methodology_version"]) for row in snapshots
        },
    }


async def _latest_entry_admission(conn: asyncpg.Connection, symbol: str, now: datetime) -> dict[str, Any] | None:
    row = await conn.fetchrow(
        """select symbol,direction,event_ts,action,candidate_action,score,confidence,
                  net_edge_bps,evidence_coverage,external_context,model_version,expires_at
           from public.veto_trade_admission_latest
           where upper(symbol)=upper($1)
           order by event_ts desc limit 1""",
        symbol,
    )
    if row is None:
        return None
    action = private_candidate_action(row["action"], row["candidate_action"])
    if action is None:
        return None
    age = _age_seconds(row["event_ts"], now)
    if age is None or age > MAX_ADMISSION_AGE_SECONDS or row["expires_at"] <= now:
        return None
    result = dict(row)
    result["public_action"] = str(row["action"] or "WAIT").upper()
    result["action"] = action
    return result


def _fund_snapshot_matches(left: dict[str, Any] | None, right: dict[str, Any] | None) -> bool:
    if left is None or right is None:
        return False
    return (
        left.get("fund_id") == right.get("fund_id")
        and left.get("observed_at") == right.get("observed_at")
        and left.get("position_observed_at") == right.get("position_observed_at")
        and _number(left.get("equity_usd")) == _number(right.get("equity_usd"))
        and left.get("positions") == right.get("positions")
    )


def _governor_snapshot_matches(left: dict[str, Any] | None, right: dict[str, Any] | None) -> bool:
    if left is None or right is None:
        return False
    fields = (
        "snapshot_id",
        "fund_id",
        "observed_at",
        "equity_usd",
        "peak_equity_usd",
        "session_start_equity_usd",
        "daily_pnl_usd",
        "open_risk_usd",
        "consecutive_losses",
        "system_quality_score",
        "methodology_version",
    )
    return all(left.get(field) == right.get(field) for field in fields)


def _stress_envelope_matches(left: dict[str, Any] | None, right: dict[str, Any] | None) -> bool:
    if left is None or right is None:
        return False
    fields = (
        "scenario_count",
        "result_ids",
        "oldest_observed_at",
        "worst_scenario_id",
        "worst_loss_pct_equity",
        "states",
        "methodology_versions",
    )
    return all(left.get(field) == right.get(field) for field in fields)


def _admission_matches(left: dict[str, Any] | None, right: dict[str, Any] | None) -> bool:
    if left is None or right is None:
        return False
    return (
        left.get("event_ts") == right.get("event_ts")
        and left.get("direction") == right.get("direction")
        and left.get("action") == right.get("action")
        and left.get("expires_at") == right.get("expires_at")
    )


def _signed_profile(symbol: str, action: str) -> dict[str, float]:
    sign = -1.0 if action == "ENTER_SHORT" else 1.0
    return {key: sign * float(value) for key, value in factor_profile(symbol).exposures.items()}


async def _sync_derivatives_policy(conn: asyncpg.Connection, policy: DerivativesPolicy) -> None:
    """Publish deployment-selected derivatives policy without touching bot authority."""
    await conn.execute(
        """update veto.derivatives_policy_state
           set instrument_mode=$1,margin_mode=$2,position_mode=$3,target_leverage=$4,
               maximum_leverage=$5,minimum_liquidation_buffer_pct=$6,
               maximum_abs_funding_rate_bps=$7,maximum_margin_utilization_pct=$8,
               allow_cross_margin=$9,reduce_only_exits_required=true,
               policy_version=$10,updated_at=now(),updated_by='runtime-env'
           where singleton=true and (
             instrument_mode is distinct from $1 or margin_mode is distinct from $2 or
             position_mode is distinct from $3 or target_leverage is distinct from $4 or
             maximum_leverage is distinct from $5 or minimum_liquidation_buffer_pct is distinct from $6 or
             maximum_abs_funding_rate_bps is distinct from $7 or
             maximum_margin_utilization_pct is distinct from $8 or allow_cross_margin is distinct from $9 or
             reduce_only_exits_required is distinct from true or policy_version is distinct from $10
           )""",
        policy.instrument_mode.value,
        policy.margin_mode.value,
        policy.position_mode.value,
        policy.target_leverage,
        policy.maximum_leverage,
        policy.minimum_liquidation_buffer_pct,
        policy.maximum_abs_funding_rate_bps,
        policy.maximum_margin_utilization_pct,
        policy.allow_cross_margin,
        policy.version,
    )


async def produce_pretrade_evidence(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
) -> int:
    """Persist derivatives-aware allocation/routing evidence without live order authority."""
    bot_policy = load_bot_policy()
    derivatives = load_derivatives_policy(bot_policy.risk_profile)
    written = 0

    initial_now = datetime.now(timezone.utc)
    async with pool.acquire() as conn:
        await _sync_derivatives_policy(conn, derivatives)
        fund = await _single_observed_fund(conn, initial_now)
        if fund is None:
            return 0
        governor = await _latest_capital_governor(
            conn,
            str(fund["fund_id"]),
            initial_now,
            float(fund["equity_usd"]),
        )
        stress = await _latest_stress_envelope(conn, str(fund["fund_id"]), initial_now)
    if governor is None or stress is None:
        return 0

    equity = float(fund["equity_usd"])
    try:
        governor_directive = evaluate_capital_governor(CapitalGovernorState(
            equity_usd=float(governor["equity_usd"]),
            peak_equity_usd=float(governor["peak_equity_usd"]),
            session_start_equity_usd=float(governor["session_start_equity_usd"]),
            daily_pnl_usd=float(governor["daily_pnl_usd"]),
            open_risk_usd=float(governor["open_risk_usd"]),
            consecutive_losses=int(governor["consecutive_losses"]),
            system_quality_score=float(governor["system_quality_score"]),
        ))
        portfolio_circuit = evaluate_portfolio_circuit(
            equity_usd=equity,
            high_watermark_equity_usd=float(governor["peak_equity_usd"]),
            daily_start_equity_usd=float(governor["session_start_equity_usd"]),
            stress_loss_fraction=float(stress["worst_loss_pct_equity"]) / 100.0,
        )
    except (TypeError, ValueError):
        return 0
    if not governor_directive.allow_new_entries or governor_directive.mode is CapitalMode.HALTED:
        return 0
    if portfolio_circuit.action is not PortfolioCircuitAction.ALLOW:
        return 0

    positions: tuple[FundPosition, ...] = fund["positions"]
    fund_risk = assess_fund_risk(equity, positions)
    current_gross = sum(abs(row.signed_notional_usd) for row in positions)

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
                     and methodology_version=$3 limit 1""",
                symbol,
                admission["event_ts"],
                CAPITAL_METHODOLOGY_VERSION,
            )
        if existing is not None:
            continue

        try:
            all_venue_rows = await fetch_all(symbol)
        except Exception as exc:
            print(f"pretrade venue context degraded for {symbol}: {exc}")
            continue
        venue_rows = select_venues_for_policy(all_venue_rows, derivatives)
        if not venue_rows:
            continue

        capacity_probe = min(
            equity * MAX_GROSS_LEVERAGE,
            max(bot_policy.maximum_order_notional_usd, 1.0) * 20.0,
        )
        profiles = build_venue_profiles(venue_rows, target_notional_usd=capacity_probe)
        execution_capacity = sum(
            row.capacity_usd for row in profiles if row.eligible and row.confidence >= 0.45
        )
        if execution_capacity <= 0:
            continue

        proposed_factors = _signed_profile(symbol, str(admission["action"]))
        allocation = allocate_capital(AllocationContext(
            equity_usd=equity,
            current_gross_notional_usd=current_gross,
            maximum_gross_leverage=MAX_GROSS_LEVERAGE,
            current_factor_exposures=fund_risk.factor_exposures,
            maximum_factor_abs=MAX_FACTOR_ABS,
            proposed_factor_exposures=proposed_factors,
            stress_loss_budget_pct=STRESS_LOSS_BUDGET_PCT,
            proposed_stress_loss_pct_per_1x_equity=PROPOSED_STOP_STRESS_PCT_PER_1X,
            execution_capacity_usd=execution_capacity,
            personal_risk_state="INSUFFICIENT_HISTORY",
            personal_risk_confidence=0.0,
        ))

        governed_allocation_usd = bounded_notional(
            allocation.maximum_notional_usd,
            governor_directive,
        )
        governed_allocation_pct = round(100.0 * governed_allocation_usd / equity, 3)
        governor_is_binding = governed_allocation_usd + 0.01 < allocation.maximum_notional_usd
        governed_state = (
            "REDUCE"
            if governor_is_binding or governor_directive.mode is CapitalMode.THROTTLED
            else allocation.state
        )
        governed_binding = "CAPITAL_GOVERNOR" if governor_is_binding else allocation.binding_constraint
        governed_limits = dict(allocation.constraint_limits_usd)
        governed_limits["CAPITAL_GOVERNOR"] = governed_allocation_usd
        governed_reasons = list(allocation.reasons)
        governed_reasons.extend(
            f"Capital Governor: {code}" for code in governor_directive.reason_codes
        )

        leverage = derivatives.target_leverage
        liquidation_buffer = estimated_liquidation_buffer_pct(leverage)
        margin_notional_limit = (
            equity * (derivatives.maximum_margin_utilization_pct / 100.0) * leverage
        )
        requested = min(
            bot_policy.maximum_order_notional_usd,
            governed_allocation_usd,
            margin_notional_limit,
        )
        if requested <= 0:
            continue
        required_margin = required_initial_margin_usd(requested, leverage)
        execution = route_execution(
            venue_rows,
            requested_notional_usd=requested,
            expected_edge_bps=_number(admission["net_edge_bps"]),
            maximum_execution_cost_bps=bot_policy.maximum_execution_cost_bps,
        )

        input_snapshot = {
            "runtime_version": PRETRADE_RUNTIME_VERSION,
            "source_admission_event_ts": admission["event_ts"].isoformat(),
            "admission_action": admission["action"],
            "admission_score": _number(admission["score"]),
            "admission_confidence": _number(admission["confidence"]),
            "fund_id": fund["fund_id"],
            "fund_observed_at": fund["observed_at"].isoformat(),
            "position_observed_at": (
                fund["position_observed_at"].isoformat()
                if fund.get("position_observed_at") is not None
                else None
            ),
            "equity_usd": equity,
            "current_gross_notional_usd": current_gross,
            "current_factor_exposures": fund_risk.factor_exposures,
            "proposed_factor_exposures": proposed_factors,
            "venue_capacity_usd": execution_capacity,
            "capital_governor": {
                "snapshot_id": governor["snapshot_id"],
                "observed_at": governor["observed_at"].isoformat(),
                "mode": governor_directive.mode.value,
                "risk_multiplier": governor_directive.risk_multiplier,
                "allow_new_entries": governor_directive.allow_new_entries,
                "reason_codes": list(governor_directive.reason_codes),
                "governor_version": governor_directive.version,
                "observation_methodology_version": governor["methodology_version"],
                "source_provenance": governor.get("source_provenance") or {},
                "upstream_allocation_usd": allocation.maximum_notional_usd,
                "governed_allocation_usd": governed_allocation_usd,
            },
            "portfolio_circuit": {
                "action": portfolio_circuit.action.value,
                "reason_codes": list(portfolio_circuit.reason_codes),
                "drawdown_fraction": portfolio_circuit.drawdown_fraction,
                "daily_loss_fraction": portfolio_circuit.daily_loss_fraction,
                "stress_loss_fraction": portfolio_circuit.stress_loss_fraction,
                "circuit_version": portfolio_circuit.version,
                "stress_scenario_count": stress["scenario_count"],
                "stress_result_ids": list(stress["result_ids"]),
                "stress_oldest_observed_at": stress["oldest_observed_at"].isoformat(),
                "worst_stress_scenario_id": stress["worst_scenario_id"],
                "worst_stress_loss_pct_equity": stress["worst_loss_pct_equity"],
                "stress_states": stress["states"],
                "stress_methodology_versions": stress["methodology_versions"],
            },
            "policy": {
                "risk_profile": bot_policy.risk_profile.value,
                "maximum_order_notional_usd": bot_policy.maximum_order_notional_usd,
                "maximum_gross_leverage": MAX_GROSS_LEVERAGE,
                "maximum_factor_abs": MAX_FACTOR_ABS,
                "stress_loss_budget_pct": STRESS_LOSS_BUDGET_PCT,
                "proposed_stop_stress_pct_per_1x_equity": PROPOSED_STOP_STRESS_PCT_PER_1X,
            },
            "derivatives_policy": {
                "instrument_mode": derivatives.instrument_mode.value,
                "margin_mode": derivatives.margin_mode.value,
                "position_mode": derivatives.position_mode.value,
                "leverage": leverage,
                "maximum_leverage": derivatives.maximum_leverage,
                "required_initial_margin_usd": required_margin,
                "estimated_liquidation_buffer_pct": liquidation_buffer,
                "minimum_liquidation_buffer_pct": derivatives.minimum_liquidation_buffer_pct,
                "maximum_abs_funding_rate_bps": derivatives.maximum_abs_funding_rate_bps,
                "maximum_margin_utilization_pct": derivatives.maximum_margin_utilization_pct,
                "allow_cross_margin": derivatives.allow_cross_margin,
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
            current_admission = await _latest_entry_admission(conn, symbol, persist_now)
            current_fund = await _single_observed_fund(conn, persist_now)
            current_governor = (
                await _latest_capital_governor(
                    conn,
                    str(fund["fund_id"]),
                    persist_now,
                    equity,
                )
                if current_fund is not None
                else None
            )
            current_stress = (
                await _latest_stress_envelope(conn, str(fund["fund_id"]), persist_now)
                if current_fund is not None
                else None
            )
            if not _admission_matches(admission, current_admission):
                continue
            if not _fund_snapshot_matches(fund, current_fund):
                continue
            if not _governor_snapshot_matches(governor, current_governor):
                continue
            if not _stress_envelope_matches(stress, current_stress):
                continue

            async with conn.transaction():
                allocation_id = await conn.fetchval(
                    """insert into veto.capital_allocation_assessments(
                         instrument_id,assessed_at,proposed_notional_usd,maximum_notional_usd,
                         maximum_notional_pct_equity,state,binding_constraint,constraint_limits_usd,
                         reasons,input_snapshot,methodology_version,source_admission_event_ts)
                       values($1,now(),$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11)
                       on conflict(instrument_id,source_admission_event_ts,methodology_version)
                       where source_admission_event_ts is not null do nothing
                       returning allocation_id""",
                    symbol,
                    bot_policy.maximum_order_notional_usd,
                    governed_allocation_usd,
                    governed_allocation_pct,
                    governed_state,
                    governed_binding,
                    json.dumps(governed_limits),
                    json.dumps(governed_reasons),
                    json.dumps(input_snapshot),
                    CAPITAL_METHODOLOGY_VERSION,
                    admission["event_ts"],
                )
                if allocation_id is None:
                    continue

                result = await conn.execute(
                    """insert into veto.execution_plans(
                         allocation_id,instrument_id,created_at,state,requested_notional_usd,
                         routable_notional_usd,expected_edge_bps,weighted_cost_bps,venue_slices,
                         rejected_venues,reasons,venue_snapshot,methodology_version,source_admission_event_ts,
                         instrument_mode,margin_mode,position_mode,leverage,maximum_leverage,
                         required_initial_margin_usd,estimated_liquidation_buffer_pct,
                         maximum_abs_funding_rate_bps,reduce_only_exits_required)
                       values($1,$2,now(),$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13,
                              $14,$15,$16,$17,$18,$19,$20,$21,true)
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
                    EXECUTION_METHODOLOGY_VERSION,
                    admission["event_ts"],
                    derivatives.instrument_mode.value,
                    derivatives.margin_mode.value,
                    derivatives.position_mode.value,
                    leverage,
                    derivatives.maximum_leverage,
                    required_margin,
                    liquidation_buffer,
                    derivatives.maximum_abs_funding_rate_bps,
                )
                if not result.endswith("1"):
                    raise RuntimeError("execution-plan insert lost atomic V176 circuit-gated transaction")
            written += 2

    return written


async def pretrade_runtime_loop(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    interval_seconds: int = 5,
) -> None:
    while True:
        try:
            await produce_pretrade_evidence(pool, symbols)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"pretrade-runtime error: {exc}")
        await asyncio.sleep(interval_seconds)
