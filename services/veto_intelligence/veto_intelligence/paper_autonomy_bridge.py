from __future__ import annotations

import hashlib
import json
from dataclasses import replace
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .algorithmic_bot import StrategyContract
from .autonomy_orchestrator import AUTONOMY_ORCHESTRATOR_VERSION, AutonomyInputs, evaluate_autonomy
from .bot_autonomy_runner import (
    RuntimeBundle,
    _admission,
    _allocation,
    _audit_snapshot,
    _cycle_key,
    _event_risk,
    _execution_plan,
    _jsonable,
    _load_bundle,
    _number,
    _unit_interval,
    required_data_gaps,
    strategy_regime,
)
from .bot_control import BotMode
from .fund_factor_map import normalize_instrument_id
from .market_simulator import stress_authority
from .paper_capital_context import PaperCapitalContext, load_bound_paper_capital_context
from .pretrade_runtime_runner import private_candidate_action
from .portfolio_correlation import load_empirical_correlations


PAPER_AUTONOMY_BRIDGE_VERSION = "paper-autonomy-bridge-v1"


async def _paper_allocation_and_execution(
    conn: asyncpg.Connection,
    *,
    symbol: str,
    paper_portfolio_id: str,
    admission_event_ts: datetime | None,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    if admission_event_ts is None:
        return None, None
    allocation_row = await conn.fetchrow(
        """select allocation_id::text allocation_id,assessed_at,state,maximum_notional_usd,
                  maximum_notional_pct_equity,binding_constraint,constraint_limits_usd,
                  reasons,input_snapshot,methodology_version,source_admission_event_ts,
                  paper_portfolio_id::text paper_portfolio_id
             from veto.capital_allocation_assessments
            where upper(instrument_id)=upper($1)
              and source_admission_event_ts=$2
              and paper_portfolio_id=$3::uuid
            order by assessed_at desc limit 1""",
        symbol, admission_event_ts, paper_portfolio_id,
    )
    if allocation_row is None:
        return None, None
    allocation = dict(allocation_row)
    execution_row = await conn.fetchrow(
        """select execution_plan_id::text execution_plan_id,allocation_id::text allocation_id,
                  created_at,state,requested_notional_usd,routable_notional_usd,
                  expected_edge_bps,weighted_cost_bps,venue_slices,rejected_venues,reasons,
                  venue_snapshot,methodology_version,source_admission_event_ts,
                  instrument_mode,margin_mode,position_mode,leverage,maximum_leverage,
                  required_initial_margin_usd,estimated_liquidation_buffer_pct,
                  maximum_abs_funding_rate_bps,reduce_only_exits_required,
                  paper_portfolio_id::text paper_portfolio_id
             from veto.execution_plans
            where allocation_id=$1::uuid
              and paper_portfolio_id=$2::uuid
            order by created_at desc limit 1""",
        allocation["allocation_id"], paper_portfolio_id,
    )
    return allocation, dict(execution_row) if execution_row else None


def _paper_cycle_key(bundle: RuntimeBundle, paper_portfolio_id: str, gaps: tuple[str, ...], state: str) -> str:
    base = _cycle_key(bundle, gaps, state)
    return hashlib.sha256(
        f"{base}:{paper_portfolio_id}:{PAPER_AUTONOMY_BRIDGE_VERSION}".encode()
    ).hexdigest()


def _paper_audit_snapshot(bundle: RuntimeBundle, context: PaperCapitalContext) -> dict[str, Any]:
    payload = _audit_snapshot(bundle)
    payload["runtime_version"] = PAPER_AUTONOMY_BRIDGE_VERSION
    payload["paper_capital"] = {
        "paper_portfolio_id": context.paper_portfolio_id,
        "owner_user_id": context.owner_user_id,
        "source_class": context.source_class,
        "capital_authority": context.capital_authority,
        "simulated_equity_usd": context.equity_usd,
        "cash_usd": context.cash_usd,
        "realized_pnl_usd": context.realized_pnl_usd,
        "unrealized_pnl_usd": context.unrealized_pnl_usd,
        "observed_equity_eligible": False,
        "grants_execution_authority": False,
        "grants_live_execution_authority": False,
        "eligible_for_proof_edge": False,
    }
    payload["portfolio"]["fund_id"] = None
    payload["portfolio"]["equity_observed"] = False
    payload["portfolio"]["paper_simulated_equity_available"] = True
    return payload


async def _persist_paper_cycle(
    conn: asyncpg.Connection,
    bundle: RuntimeBundle,
    context: PaperCapitalContext,
    *,
    final_state: str,
    gaps: tuple[str, ...],
    reasons: tuple[str, ...],
    decision: Any | None = None,
) -> bool:
    direction = None
    admission_ts = None
    if bundle.admission:
        raw_direction = str(bundle.admission.get("direction") or "").upper()
        direction = raw_direction if raw_direction in {"LONG", "SHORT"} else None
        admission_ts = bundle.admission.get("event_ts")
    meta = decision.meta if decision is not None else None
    portfolio = decision.portfolio if decision is not None else None
    stress_state = stress_authority(decision.stress) if decision is not None and decision.stress else None
    cycle_key = _paper_cycle_key(bundle, context.paper_portfolio_id, gaps, final_state)
    result = await conn.execute(
        """insert into veto.bot_autonomy_cycles(
             cycle_key,symbol,direction,admission_event_ts,mode,final_state,data_gaps,
             selected_strategy_id,selected_strategy_family,meta_authority,meta_risk_only,
             portfolio_state,portfolio_size_multiplier,stress_state,algorithmic_order,
             execution_agent,input_snapshot,reasons,orchestrator_version,paper_portfolio_id)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb,
                  $17::jsonb,$18,$19,$20::uuid)
           on conflict(cycle_key) do nothing""",
        cycle_key, bundle.symbol, direction, admission_ts,
        bundle.mode.value, final_state, list(gaps),
        meta.selected_strategy_id if meta else None,
        meta.selected_family if meta else None,
        meta.authority.value if meta else None,
        bool(meta.risk_only) if meta else False,
        portfolio.state if portfolio else None,
        portfolio.size_multiplier if portfolio else None,
        stress_state,
        json.dumps(_jsonable(decision.algorithmic_order)) if decision and decision.algorithmic_order else None,
        json.dumps(_jsonable(decision.execution_agent)) if decision and decision.execution_agent else None,
        json.dumps(_jsonable(_paper_audit_snapshot(bundle, context))),
        list(dict.fromkeys(reasons)),
        AUTONOMY_ORCHESTRATOR_VERSION,
        context.paper_portfolio_id,
    )
    return result.endswith("1")


async def evaluate_paper_autonomy_cycles(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
) -> int:
    written = 0
    for symbol in symbols:
        now = datetime.now(timezone.utc)
        async with pool.acquire() as conn:
            base = await _load_bundle(conn, symbol)
            if base.mode is not BotMode.ALGORITHMIC_PAPER:
                return written
            context, _ = await load_bound_paper_capital_context(conn)
            if context is None:
                return written
            admission_ts = base.admission.get("event_ts") if base.admission else None
            allocation, execution = await _paper_allocation_and_execution(
                conn,
                symbol=symbol,
                paper_portfolio_id=context.paper_portfolio_id,
                admission_event_ts=admission_ts,
            )
            correlations: dict[tuple[str, str], float] = {}
            correlation_observed_at = None
            if context.positions:
                try:
                    evidence = await load_empirical_correlations(conn, symbol, context.positions)
                    correlations = evidence.correlations
                    correlation_observed_at = evidence.latest_observed_at
                except Exception as exc:
                    print(f"paper portfolio-correlation evidence error for {symbol}: {exc}")

            private_admission = dict(base.admission) if base.admission else None
            if private_admission is not None:
                resolved_action = private_candidate_action(
                    private_admission.get("action"),
                    private_admission.get("candidate_action"),
                )
                private_admission["public_action"] = str(
                    private_admission.get("action") or "WAIT"
                ).upper()
                if resolved_action is not None:
                    private_admission["action"] = resolved_action

            bundle = replace(
                base,
                admission=private_admission,
                allocation=allocation,
                execution=execution,
                fund_id=None,
                equity_usd=context.equity_usd,
                positions=context.positions,
                correlations=correlations,
                portfolio_observed_at=context.updated_at,
                correlation_observed_at=correlation_observed_at,
            )
            admission_action = str((bundle.admission or {}).get("action") or "WAIT").upper()
            if admission_action not in {"ENTER_LONG", "ENTER_SHORT"}:
                written += int(await _persist_paper_cycle(
                    conn,
                    bundle,
                    context,
                    final_state="WAIT",
                    gaps=(),
                    reasons=(f"TRADE_ADMISSION:{admission_action}",),
                ))
                continue
            raw_gaps = required_data_gaps(bundle, now=now)
            gaps = tuple(gap for gap in raw_gaps if gap != "PORTFOLIO_STALE")
            if gaps:
                written += int(await _persist_paper_cycle(
                    conn, bundle, context, final_state="WAIT", gaps=gaps,
                    reasons=tuple(f"DATA_GAP:{gap}" for gap in gaps),
                ))
                continue

            assert bundle.admission and bundle.feature and bundle.safety and bundle.regime
            assert bundle.fio and bundle.allocation and bundle.execution and bundle.equity_usd
            assert bundle.strategy_samples is not None
            admission = _admission(bundle.admission)
            allocation_obj = _allocation(bundle.allocation)
            execution_obj = _execution_plan(bundle.execution)
            event_risk = _event_risk(bundle.admission.get("external_context"))
            leverage = _number(bundle.execution.get("leverage")) or 1.0
            decision = evaluate_autonomy(AutonomyInputs(
                requested_mode=bundle.mode,
                admission=admission,
                allocation=allocation_obj,
                execution=execution_obj,
                reference_price=_number(bundle.feature.get("mid_price")) or 0.0,
                expected_edge_bps=admission.net_edge_bps,
                strategy_contract=StrategyContract(
                    stop_distance_bps=150.0,
                    target_r_multiple=2.0,
                    leverage=leverage,
                    maximum_notional_usd=max(1.0, allocation_obj.maximum_notional_usd),
                ),
                regime=strategy_regime(str(bundle.regime.get("primary_regime") or "UNKNOWN")),
                regime_confidence=_unit_interval(bundle.regime.get("confidence")) or 0.0,
                fio_state=str(bundle.fio.get("warning_state") or "WATCH"),
                data_quality=_number(bundle.feature.get("market_integrity_score")) or 0.0,
                source_independence=_unit_interval(bundle.fio.get("source_independence")) or 0.0,
                red_team_disagreement=_unit_interval(bundle.fio.get("red_team_disagreement")) or 1.0,
                event_risk=event_risk if event_risk is not None else 1.0,
                market_safety=str(bundle.safety.get("verdict") or "UNKNOWN"),
                strategy_sample_status=bundle.strategy_samples,
                portfolio_existing=bundle.positions,
                proposed_asset=normalize_instrument_id(bundle.symbol),
                portfolio_equity_usd=bundle.equity_usd,
                correlations=bundle.correlations,
                volatility_risk=_unit_interval(bundle.safety.get("volatility_risk")) or 1.0,
                kill_switch_engaged=bundle.kill_switch,
            ))
            final_state = "READY" if decision.state == "READY" else "WAIT"
            written += int(await _persist_paper_cycle(
                conn, bundle, context, final_state=final_state, gaps=(),
                reasons=decision.reasons, decision=decision,
            ))
    return written
