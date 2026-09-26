from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import asdict, dataclass, field, is_dataclass
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Any
from uuid import UUID

import asyncpg

from .admission import AdmissionResult
from .algorithmic_bot import StrategyContract
from .autonomy_orchestrator import AUTONOMY_ORCHESTRATOR_VERSION, AutonomyInputs, evaluate_autonomy
from .bot_control import BotMode
from .capital_allocation import CapitalAllocation
from .execution_router import ExecutionPlan, ExecutionSlice
from .fund_factor_map import normalize_instrument_id
from .market_simulator import stress_authority
from .portfolio_brain import PortfolioExposure
from .portfolio_correlation import load_empirical_correlations
from .strategy_lab import DEFAULT_STRATEGIES, normalize_strategy_regime
from .strategy_sample_status import load_strategy_sample_statuses


BOT_AUTONOMY_RUNTIME_VERSION = "bot-autonomy-runtime-v3-empirical-correlations"
DEFAULT_MAX_EVIDENCE_AGE_SECONDS = 30
REGIME_MAX_AGE_SECONDS = 300
FIO_MAX_AGE_SECONDS = 600
PRIVATE_RISK_MAX_AGE_SECONDS = 120
_RED_TEAM_LEVEL = {"LOW": 0.20, "MODERATE": 0.45, "HIGH": 0.70, "CRITICAL": 0.90}


@dataclass(frozen=True, slots=True)
class RuntimeBundle:
    symbol: str
    mode: BotMode
    kill_switch: bool
    admission: dict[str, Any] | None
    feature: dict[str, Any] | None
    safety: dict[str, Any] | None
    regime: dict[str, Any] | None
    fio: dict[str, Any] | None
    allocation: dict[str, Any] | None
    execution: dict[str, Any] | None
    fund_id: str | None
    equity_usd: float | None
    positions: tuple[PortfolioExposure, ...]
    correlations: dict[tuple[str, str], float]
    portfolio_observed_at: datetime | None = None
    correlation_observed_at: datetime | None = None
    strategy_samples: dict[str, str] | None = field(default=None)


def strategy_regime(raw: str | None) -> str:
    """Compatibility alias used by existing tests and callers."""
    return normalize_strategy_regime(raw)


def _jsonable(value: Any) -> Any:
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, datetime):
        ts = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
        return ts.astimezone(timezone.utc).isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, UUID):
        return str(value)
    if is_dataclass(value):
        return {key: _jsonable(item) for key, item in asdict(value).items()}
    if isinstance(value, dict):
        return {str(key): _jsonable(item) for key, item in value.items()}
    if isinstance(value, (tuple, list, set, frozenset)):
        return [_jsonable(item) for item in value]
    return value


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _unit_interval(value: Any) -> float | None:
    number = _number(value)
    if number is None:
        return None
    if 0.0 <= number <= 1.0:
        return number
    if 0.0 <= number <= 100.0:
        return number / 100.0
    return None


def _age_seconds(value: Any, now: datetime) -> float | None:
    if not isinstance(value, datetime):
        return None
    ts = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    return max(0.0, (now - ts.astimezone(timezone.utc)).total_seconds())


def _event_risk(external_context: Any) -> float | None:
    if not isinstance(external_context, dict):
        return None
    values: list[float] = []
    for key in ("scheduled_event_risk", "geopolitical_event_risk", "event_risk"):
        value = _unit_interval(external_context.get(key))
        if value is not None:
            values.append(value)
    return max(values) if values else None


def _evidence_identity(bundle: RuntimeBundle) -> dict[str, Any]:
    return {
        "admission": bundle.admission.get("event_ts") if bundle.admission else None,
        "feature": bundle.feature.get("event_ts") if bundle.feature else None,
        "safety": bundle.safety.get("event_ts") if bundle.safety else None,
        "regime": bundle.regime.get("observed_at") if bundle.regime else None,
        "fio": bundle.fio.get("assessment_id") if bundle.fio else None,
        "allocation": bundle.allocation.get("assessed_at") if bundle.allocation else None,
        "execution": bundle.execution.get("created_at") if bundle.execution else None,
        "portfolio": bundle.portfolio_observed_at,
        "correlation": bundle.correlation_observed_at,
        "strategy_samples": bundle.strategy_samples or {},
    }


def _cycle_key(bundle: RuntimeBundle, gaps: tuple[str, ...], final_state: str) -> str:
    identity = {
        "symbol": bundle.symbol,
        "mode": bundle.mode.value,
        "state": final_state,
        "gaps": list(gaps),
        "evidence": _jsonable(_evidence_identity(bundle)),
        "runtime": BOT_AUTONOMY_RUNTIME_VERSION,
    }
    return hashlib.sha256(json.dumps(identity, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def required_data_gaps(
    bundle: RuntimeBundle,
    *,
    now: datetime | None = None,
    maximum_age_seconds: int = DEFAULT_MAX_EVIDENCE_AGE_SECONDS,
) -> tuple[str, ...]:
    now = now or datetime.now(timezone.utc)
    gaps: list[str] = []

    if bundle.admission is None:
        gaps.append("TRADE_ADMISSION")
    elif (_age_seconds(bundle.admission.get("event_ts"), now) or 0.0) > maximum_age_seconds:
        gaps.append("TRADE_ADMISSION_STALE")
    elif _age_seconds(bundle.admission.get("event_ts"), now) is None:
        gaps.append("TRADE_ADMISSION_STALE")

    if bundle.feature is None:
        gaps.append("MARKET_FEATURES")
    else:
        age = _age_seconds(bundle.feature.get("event_ts"), now)
        if age is None or age > maximum_age_seconds:
            gaps.append("MARKET_FEATURES_STALE")
        if (_number(bundle.feature.get("mid_price")) or 0.0) <= 0:
            gaps.append("REFERENCE_PRICE")
        if _number(bundle.feature.get("market_integrity_score")) is None:
            gaps.append("DATA_QUALITY")

    if bundle.safety is None:
        gaps.append("MARKET_SAFETY")
    else:
        age = _age_seconds(bundle.safety.get("event_ts"), now)
        if age is None or age > maximum_age_seconds:
            gaps.append("MARKET_SAFETY_STALE")

    if bundle.mode is BotMode.SIGNAL_ONLY:
        return tuple(dict.fromkeys(gaps))
    if bundle.mode is BotMode.GUARDED_LIVE:
        gaps.append("LIVE_TRANSPORT_DISABLED")
        return tuple(dict.fromkeys(gaps))

    if bundle.regime is None:
        gaps.append("REGIME")
    else:
        age = _age_seconds(bundle.regime.get("observed_at"), now)
        if age is None or age > REGIME_MAX_AGE_SECONDS:
            gaps.append("REGIME_STALE")

    if bundle.fio is None:
        gaps.extend(("FIO_ASSESSMENT", "SOURCE_INDEPENDENCE", "RED_TEAM"))
    else:
        age = _age_seconds(bundle.fio.get("generated_at"), now)
        if age is None or age > FIO_MAX_AGE_SECONDS:
            gaps.append("FIO_ASSESSMENT_STALE")
        if _unit_interval(bundle.fio.get("source_independence")) is None:
            gaps.append("SOURCE_INDEPENDENCE")
        if bundle.fio.get("red_team_disagreement") is None:
            gaps.append("RED_TEAM")

    if bundle.admission is not None and _event_risk(bundle.admission.get("external_context")) is None:
        gaps.append("EVENT_RISK")

    if bundle.allocation is None:
        gaps.append("CAPITAL_ALLOCATION")
    else:
        age = _age_seconds(bundle.allocation.get("assessed_at"), now)
        if age is None or age > PRIVATE_RISK_MAX_AGE_SECONDS:
            gaps.append("CAPITAL_ALLOCATION_STALE")

    if bundle.execution is None:
        gaps.append("EXECUTION_PLAN")
    else:
        age = _age_seconds(bundle.execution.get("created_at"), now)
        if age is None or age > PRIVATE_RISK_MAX_AGE_SECONDS:
            gaps.append("EXECUTION_PLAN_STALE")

    if bundle.equity_usd is None or bundle.equity_usd <= 0:
        gaps.append("PORTFOLIO_EQUITY")
    elif bundle.portfolio_observed_at is not None:
        age = _age_seconds(bundle.portfolio_observed_at, now)
        if age is None or age > PRIVATE_RISK_MAX_AGE_SECONDS:
            gaps.append("PORTFOLIO_STALE")

    if bundle.positions:
        if not bundle.correlations:
            gaps.append("CORRELATION_MATRIX")
        else:
            age = _age_seconds(bundle.correlation_observed_at, now)
            if age is None or age > PRIVATE_RISK_MAX_AGE_SECONDS:
                gaps.append("CORRELATION_MATRIX_STALE")
    if bundle.strategy_samples is None:
        gaps.append("STRATEGY_VALIDATION")

    return tuple(dict.fromkeys(gaps))


async def _load_bundle(conn: asyncpg.Connection, symbol: str) -> RuntimeBundle:
    control = await conn.fetchrow("select mode,kill_switch from veto.bot_control_state where singleton=true")
    mode = BotMode(str(control["mode"])) if control else BotMode.SIGNAL_ONLY
    kill_switch = bool(control["kill_switch"]) if control else True

    admission_row = await conn.fetchrow(
        """select symbol,direction,event_ts,action,candidate_action,score,confidence,net_edge_bps,
                  required_edge_bps,evidence_coverage,hard_vetoes,review_reasons,factors,
                  reevaluate_when,external_context,model_version,expires_at
           from public.veto_trade_admission_latest
           where upper(symbol)=upper($1)
           order by event_ts desc limit 1""", symbol,
    )
    admission = dict(admission_row) if admission_row else None

    feature_row = await conn.fetchrow(
        """select event_ts,mid_price,market_integrity_score,volatility_shock_z,features
           from veto.feature_snapshots where upper(symbol)=upper($1)
           order by event_ts desc limit 1""", symbol,
    )
    feature = dict(feature_row) if feature_row else None

    safety_row = await conn.fetchrow(
        """select event_ts,verdict,safety_score,volatility_risk
           from public.veto_market_safety_latest where upper(symbol)=upper($1) limit 1""", symbol,
    )
    safety = dict(safety_row) if safety_row else None

    regime_row = await conn.fetchrow(
        """select observed_at,primary_regime,confidence,data_quality_score,probabilities
           from veto.regime_snapshots
           where upper(coalesce(instrument_id,''))=upper($1)
              or instrument_id in (
                select canonical_id from veto.instruments where upper(canonical_asset)=upper($1)
              )
           order by observed_at desc limit 1""", symbol,
    )
    regime = dict(regime_row) if regime_row else None

    fio_row = await conn.fetchrow(
        """select a.assessment_id,a.generated_at,a.warning_state,a.confidence,
                  s.independence_score as source_independence,
                  r.disagreement_level,r.confidence as red_team_confidence
           from veto.intelligence_missions m
           join veto.intelligence_assessments a on a.mission_id=m.mission_id
           left join veto.intelligence_source_independence s on s.assessment_id=a.assessment_id
           left join lateral (
             select disagreement_level,confidence from veto.red_team_assessments r
             where r.assessment_id=a.assessment_id order by r.created_at desc limit 1
           ) r on true
           where upper(m.target)=upper($1) and m.status='ACTIVE'
           order by a.generated_at desc limit 1""", symbol,
    )
    fio = dict(fio_row) if fio_row else None
    if fio is not None:
        fio["red_team_disagreement"] = _RED_TEAM_LEVEL.get(str(fio.get("disagreement_level") or "").upper())

    allocation_row = await conn.fetchrow(
        """select assessed_at,state,maximum_notional_usd,maximum_notional_pct_equity,
                  binding_constraint,constraint_limits_usd,reasons,input_snapshot,methodology_version
           from veto.capital_allocation_assessments
           where upper(instrument_id)=upper($1) order by assessed_at desc limit 1""", symbol,
    )
    allocation = dict(allocation_row) if allocation_row else None

    execution_row = await conn.fetchrow(
        """select created_at,state,requested_notional_usd,routable_notional_usd,
                  expected_edge_bps,weighted_cost_bps,venue_slices,rejected_venues,reasons,methodology_version
           from veto.execution_plans
           where upper(instrument_id)=upper($1) order by created_at desc limit 1""", symbol,
    )
    execution = dict(execution_row) if execution_row else None

    funds = await conn.fetch(
        """select fund_id::text,sum(equity_usd)::float as equity_usd,max(observed_at) observed_at
           from veto.fund_accounts where active=true group by fund_id"""
    )
    fund_id: str | None = None
    equity: float | None = None
    portfolio_observed_at: datetime | None = None
    correlation_observed_at: datetime | None = None
    positions: tuple[PortfolioExposure, ...] = ()
    correlations: dict[tuple[str, str], float] = {}
    if len(funds) == 1:
        fund_id = str(funds[0]["fund_id"])
        equity = _number(funds[0]["equity_usd"])
        portfolio_observed_at = funds[0]["observed_at"]
        position_rows = await conn.fetch(
            """select distinct on(account_id,strategy_id,instrument_id)
                    instrument_id,signed_notional_usd::float signed_notional_usd,observed_at
               from veto.fund_positions where fund_id=$1::uuid
               order by account_id,strategy_id,instrument_id,observed_at desc""", fund_id,
        )
        aggregated: dict[str, float] = {}
        for row in position_rows:
            asset = normalize_instrument_id(str(row["instrument_id"]))
            aggregated[asset] = aggregated.get(asset, 0.0) + float(row["signed_notional_usd"])
        positions = tuple(
            PortfolioExposure(asset, round(notional, 2))
            for asset, notional in sorted(aggregated.items()) if abs(notional) > 1e-9
        )
        if positions:
            try:
                correlation_evidence = await load_empirical_correlations(conn, symbol, positions)
                correlations = correlation_evidence.correlations
                correlation_observed_at = correlation_evidence.latest_observed_at
            except Exception as exc:
                print(f"portfolio-correlation evidence error for {symbol}: {exc}")

    try:
        strategy_samples = await load_strategy_sample_statuses(conn, symbol)
    except Exception:
        # V162 may be deployed after the worker. Missing validation schema is a
        # DATA_GAP, never an implicit qualification.
        strategy_samples = None

    return RuntimeBundle(
        symbol=symbol,
        mode=mode,
        kill_switch=kill_switch,
        admission=admission,
        feature=feature,
        safety=safety,
        regime=regime,
        fio=fio,
        allocation=allocation,
        execution=execution,
        fund_id=fund_id,
        equity_usd=equity,
        positions=positions,
        correlations=correlations,
        portfolio_observed_at=portfolio_observed_at,
        correlation_observed_at=correlation_observed_at,
        strategy_samples=strategy_samples,
    )


def _execution_plan(row: dict[str, Any]) -> ExecutionPlan:
    slices: list[ExecutionSlice] = []
    raw_slices = row.get("venue_slices") or []
    if isinstance(raw_slices, list):
        for item in raw_slices:
            if not isinstance(item, dict):
                continue
            venue = str(item.get("venue") or "").strip()
            notional = _number(item.get("notional_usd"))
            if venue and notional is not None and notional > 0:
                slices.append(ExecutionSlice(
                    venue, notional, _number(item.get("estimated_cost_bps")), _unit_interval(item.get("confidence")) or 0.0
                ))
    rejected = row.get("rejected_venues") or []
    reasons = row.get("reasons") or []
    return ExecutionPlan(
        str(row.get("state") or "WAIT"),
        _number(row.get("requested_notional_usd")) or 0.0,
        _number(row.get("routable_notional_usd")) or 0.0,
        _number(row.get("weighted_cost_bps")),
        tuple(slices),
        tuple(str(item) for item in rejected) if isinstance(rejected, list) else (),
        tuple(str(item) for item in reasons) if isinstance(reasons, list) else (),
    )


def _allocation(row: dict[str, Any]) -> CapitalAllocation:
    limits = row.get("constraint_limits_usd") or {}
    reasons = row.get("reasons") or []
    return CapitalAllocation(
        str(row.get("state") or "VETO"),
        _number(row.get("maximum_notional_usd")) or 0.0,
        _number(row.get("maximum_notional_pct_equity")) or 0.0,
        str(row.get("binding_constraint") or "UNKNOWN"),
        {str(key): float(value) for key, value in limits.items()} if isinstance(limits, dict) else {},
        tuple(str(item) for item in reasons) if isinstance(reasons, list) else (),
    )


def _admission(row: dict[str, Any]) -> AdmissionResult:
    action = str(row.get("action") or "WAIT").upper()
    direction = "LONG" if action == "ENTER_LONG" else "SHORT" if action == "ENTER_SHORT" else None
    return AdmissionResult(
        decision=action if action in {"ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"} else "WAIT",
        direction=direction,
        score=_number(row.get("score")) or 0.0,
        confidence=_unit_interval(row.get("confidence")) or 0.0,
        net_edge_bps=_number(row.get("net_edge_bps")),
        required_edge_bps=_number(row.get("required_edge_bps")) or 0.0,
        evidence_coverage=_number(row.get("evidence_coverage")) or 0.0,
        hard_vetoes=[str(item) for item in (row.get("hard_vetoes") or [])],
        review_reasons=[str(item) for item in (row.get("review_reasons") or [])],
        factors=dict(row.get("factors") or {}),
        reevaluate_when=[str(item) for item in (row.get("reevaluate_when") or [])],
    )


def _audit_snapshot(bundle: RuntimeBundle) -> dict[str, Any]:
    return {
        "runtime_version": BOT_AUTONOMY_RUNTIME_VERSION,
        "evidence_identity": _evidence_identity(bundle),
        "market": {
            "safety": bundle.safety.get("verdict") if bundle.safety else None,
            "data_quality": bundle.feature.get("market_integrity_score") if bundle.feature else None,
        },
        "admission": {
            "action": bundle.admission.get("action") if bundle.admission else None,
            "score": bundle.admission.get("score") if bundle.admission else None,
            "confidence": bundle.admission.get("confidence") if bundle.admission else None,
        },
        "regime": {
            "raw": bundle.regime.get("primary_regime") if bundle.regime else None,
            "strategy_regime": strategy_regime(bundle.regime.get("primary_regime") if bundle.regime else None),
        },
        "fio": {
            "warning_state": bundle.fio.get("warning_state") if bundle.fio else None,
            "source_independence": bundle.fio.get("source_independence") if bundle.fio else None,
            "red_team_disagreement": bundle.fio.get("red_team_disagreement") if bundle.fio else None,
        },
        "portfolio": {
            "fund_id": bundle.fund_id,
            "equity_observed": bool(bundle.equity_usd and bundle.equity_usd > 0),
            "position_assets": [row.asset for row in bundle.positions],
            "correlation_pairs": len(bundle.correlations),
            "correlation_observed_at": bundle.correlation_observed_at,
        },
        "strategy_samples": bundle.strategy_samples,
    }


async def _persist_cycle(
    conn: asyncpg.Connection,
    bundle: RuntimeBundle,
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
    result = await conn.execute(
        """insert into veto.bot_autonomy_cycles(
             cycle_key,symbol,direction,admission_event_ts,mode,final_state,data_gaps,
             selected_strategy_id,selected_strategy_family,meta_authority,meta_risk_only,
             portfolio_state,portfolio_size_multiplier,stress_state,algorithmic_order,
             execution_agent,input_snapshot,reasons,orchestrator_version)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb,$17::jsonb,$18,$19)
           on conflict(cycle_key) do nothing""",
        _cycle_key(bundle, gaps, final_state), bundle.symbol, direction, admission_ts,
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
        json.dumps(_jsonable(_audit_snapshot(bundle))),
        list(dict.fromkeys(reasons)), AUTONOMY_ORCHESTRATOR_VERSION,
    )
    return result.endswith("1")


async def evaluate_bot_autonomy_cycles(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    maximum_age_seconds: int = DEFAULT_MAX_EVIDENCE_AGE_SECONDS,
) -> int:
    written = 0
    now = datetime.now(timezone.utc)
    for symbol in symbols:
        async with pool.acquire() as conn:
            bundle = await _load_bundle(conn, symbol)
            gaps = required_data_gaps(bundle, now=now, maximum_age_seconds=maximum_age_seconds)

            if bundle.mode is BotMode.GUARDED_LIVE:
                written += int(await _persist_cycle(
                    conn, bundle, final_state="LOCKED", gaps=gaps,
                    reasons=("Guarded Live remains physically locked: no live order transport is installed.",),
                ))
                continue

            if bundle.mode is BotMode.SIGNAL_ONLY:
                state = "OBSERVE" if not gaps else "WAIT"
                reasons = () if not gaps else tuple(f"DATA_GAP:{gap}" for gap in gaps)
                written += int(await _persist_cycle(conn, bundle, final_state=state, gaps=gaps, reasons=reasons))
                continue

            if gaps:
                written += int(await _persist_cycle(
                    conn, bundle, final_state="WAIT", gaps=gaps,
                    reasons=tuple(f"DATA_GAP:{gap}" for gap in gaps),
                ))
                continue

            assert bundle.admission and bundle.feature and bundle.safety and bundle.regime
            assert bundle.fio and bundle.allocation and bundle.execution and bundle.equity_usd
            assert bundle.strategy_samples is not None
            admission = _admission(bundle.admission)
            allocation = _allocation(bundle.allocation)
            execution = _execution_plan(bundle.execution)
            event_risk = _event_risk(bundle.admission.get("external_context"))
            decision = evaluate_autonomy(AutonomyInputs(
                requested_mode=bundle.mode,
                admission=admission,
                allocation=allocation,
                execution=execution,
                reference_price=_number(bundle.feature.get("mid_price")) or 0.0,
                expected_edge_bps=admission.net_edge_bps,
                strategy_contract=StrategyContract(
                    stop_distance_bps=150.0,
                    target_r_multiple=2.0,
                    leverage=1.0,
                    maximum_notional_usd=max(1.0, allocation.maximum_notional_usd),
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
            written += int(await _persist_cycle(
                conn, bundle, final_state=final_state, gaps=(), reasons=decision.reasons, decision=decision,
            ))
    return written


async def bot_autonomy_loop(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    interval_seconds: int = 5,
) -> None:
    while True:
        try:
            await evaluate_bot_autonomy_cycles(pool, symbols)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"bot-autonomy error: {exc}")
        await asyncio.sleep(interval_seconds)
