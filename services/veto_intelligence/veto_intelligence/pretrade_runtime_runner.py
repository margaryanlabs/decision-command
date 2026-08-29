from __future__ import annotations

import asyncio
import json
from dataclasses import asdict
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .bot_control import load_bot_policy
from .capital_allocation import AllocationContext, allocate_capital
from .execution_router import build_venue_profiles, route_execution
from .fund_factor_map import factor_profile
from .fund_risk import FundPosition, assess_fund_risk
from .venue_context import fetch_all


PRETRADE_RUNTIME_VERSION = "pretrade-runtime-v2-nonblocking-io"
CAPITAL_METHODOLOGY_VERSION = "capital-allocation-v2-runtime"
EXECUTION_METHODOLOGY_VERSION = "execution-router-v2-runtime"
MAX_ADMISSION_AGE_SECONDS = 30
MAX_ACCOUNT_AGE_SECONDS = 120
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
                # Oldest latest constituent determines portfolio freshness.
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


async def _latest_entry_admission(conn: asyncpg.Connection, symbol: str, now: datetime) -> dict[str, Any] | None:
    row = await conn.fetchrow(
        """select symbol,direction,event_ts,action,score,confidence,net_edge_bps,
                  evidence_coverage,external_context,model_version,expires_at
           from public.veto_trade_admission_latest
           where upper(symbol)=upper($1) and action in ('ENTER_LONG','ENTER_SHORT')
           order by event_ts desc limit 1""",
        symbol,
    )
    if row is None:
        return None
    age = _age_seconds(row["event_ts"], now)
    if age is None or age > MAX_ADMISSION_AGE_SECONDS or row["expires_at"] <= now:
        return None
    return dict(row)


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


async def produce_pretrade_evidence(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
) -> int:
    """Persist allocation and routing evidence without holding DB leases over network I/O.

    The one-connection background pool is shared by many research/runtime loops.
    Venue HTTP calls therefore run only after the DB connection has been released.
    Before any write, fund and admission evidence are loaded again and must match
    the exact snapshots used for the calculation. Allocation + execution plan are
    committed atomically so a transient route write failure cannot strand a new
    allocation with no matching execution plan.

    This runtime never submits an exchange order.
    """
    policy = load_bot_policy()
    written = 0

    initial_now = datetime.now(timezone.utc)
    async with pool.acquire() as conn:
        fund = await _single_observed_fund(conn, initial_now)
    if fund is None:
        return 0

    equity = float(fund["equity_usd"])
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

        # Important: no asyncpg connection is held while venue adapters perform
        # network I/O. This keeps the shared background pool available to FIO,
        # autonomy, lifecycle, learning and other low-priority workers.
        try:
            venue_rows = await fetch_all(symbol)
        except Exception as exc:
            print(f"pretrade venue context degraded for {symbol}: {exc}")
            continue
        if not venue_rows:
            continue

        capacity_probe = min(
            equity * MAX_GROSS_LEVERAGE,
            max(policy.maximum_order_notional_usd, 1.0) * 20.0,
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
        requested = min(policy.maximum_order_notional_usd, allocation.maximum_notional_usd)
        execution = route_execution(
            venue_rows,
            requested_notional_usd=requested,
            expected_edge_bps=_number(admission["net_edge_bps"]),
            maximum_execution_cost_bps=policy.maximum_execution_cost_bps,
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
            "policy": {
                "maximum_order_notional_usd": policy.maximum_order_notional_usd,
                "maximum_gross_leverage": MAX_GROSS_LEVERAGE,
                "maximum_factor_abs": MAX_FACTOR_ABS,
                "stress_loss_budget_pct": STRESS_LOSS_BUDGET_PCT,
                "proposed_stop_stress_pct_per_1x_equity": PROPOSED_STOP_STRESS_PCT_PER_1X,
            },
            "market_capacity_is_derived_estimate": True,
        }
        venue_snapshot = [
            {
                "venue": row.venue,
                "health_score": row.health_score,
                "spread_bps": row.spread_bps,
                "market_type": row.market_type,
                "volume_24h_usd": row.volume_24h_usd,
            }
            for row in venue_rows
        ]

        persist_now = datetime.now(timezone.utc)
        async with pool.acquire() as conn:
            current_admission = await _latest_entry_admission(conn, symbol, persist_now)
            current_fund = await _single_observed_fund(conn, persist_now)
            if not _admission_matches(admission, current_admission):
                continue
            if not _fund_snapshot_matches(fund, current_fund):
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
                    policy.maximum_order_notional_usd,
                    allocation.maximum_notional_usd,
                    allocation.maximum_notional_pct_equity,
                    allocation.state,
                    allocation.binding_constraint,
                    json.dumps(allocation.constraint_limits_usd),
                    json.dumps(list(allocation.reasons)),
                    json.dumps(input_snapshot),
                    CAPITAL_METHODOLOGY_VERSION,
                    admission["event_ts"],
                )
                if allocation_id is None:
                    # Another worker/cycle won the idempotency race.
                    continue

                result = await conn.execute(
                    """insert into veto.execution_plans(
                         allocation_id,instrument_id,created_at,state,requested_notional_usd,
                         routable_notional_usd,expected_edge_bps,weighted_cost_bps,venue_slices,
                         rejected_venues,reasons,venue_snapshot,methodology_version,source_admission_event_ts)
                       values($1,$2,now(),$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13)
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
                )
                if not result.endswith("1"):
                    raise RuntimeError("execution-plan insert lost atomic V166 pretrade transaction")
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
