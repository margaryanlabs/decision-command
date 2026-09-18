from __future__ import annotations

import asyncio
import os
from datetime import datetime, timedelta, timezone

import asyncpg

from .autonomous_research import ResearchRequirement, ResearchState, plan_research_cycle
from .institutional_feeds import fetch_institutional_context
from .intelligence_clickhouse import ClickHouseIntelligenceReader
from .intelligence_collection_repository import persist_collection_tasks
from .intelligence_collection_tasking import build_collection_tasks, merge_autonomous_research_tasks
from .intelligence_corroborated_assessment import assess_mission_corroborated
from .intelligence_corroboration import SourceIndependenceReport
from .intelligence_corroboration_repository import persist_source_independence
from .intelligence_evidence_adapter import evidence_from_market_features
from .intelligence_external_evidence import evidence_from_external_context_lineage
from .intelligence_mission_planner import plan_mission
from .intelligence_officer import Hypothesis, IntelligenceAssessment, IntelligenceMission, MissionPriority
from .intelligence_options_evidence import options_evidence
from .intelligence_repository import IntelligenceRepository


ASSESSMENT_MODEL_VERSION = "fio-deterministic-v3"
ASSESSMENT_METHODOLOGY_VERSION = "fio-assessment-v3-source-lineage-tasking"
OPTIONS_FEATURES=("atm_iv","iv_term_slope","risk_reversal_25d")
CRYPTO_TARGETS={"BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"}


def _as_float(value: object) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _reader_from_environment() -> ClickHouseIntelligenceReader | None:
    endpoint=(os.getenv("VETO_CLICKHOUSE_URL") or "").strip()
    if not endpoint:
        return None
    return ClickHouseIntelligenceReader(
        endpoint=endpoint,
        database=(os.getenv("VETO_CLICKHOUSE_DATABASE") or "default").strip(),
        username=(os.getenv("VETO_CLICKHOUSE_USERNAME") or "default").strip(),
        password=os.getenv("VETO_CLICKHOUSE_PASSWORD") or "",
    )


def _risk_scores(features: dict[str, object], context_rows: list) -> tuple[float, float, float]:
    volatility = abs(_as_float(features.get("volatility_shock_z")) or 0.0)
    dislocation = abs(_as_float(features.get("venue_dislocation_bps")) or 0.0)
    liquidity = abs(_as_float(features.get("liquidity_vacuum_z")) or 0.0)
    funding = abs(_as_float(features.get("funding_z")) or 0.0)
    oi = abs(_as_float(features.get("oi_shock_z")) or _as_float(features.get("oi_delta_pct")) or _as_float(features.get("oi_change_pct")) or 0.0)
    liquidations = abs(_as_float(features.get("liquidation_pressure_z")) or 0.0)
    anomaly = min(1.0, max(volatility / 4.0, dislocation / 60.0, liquidity / 4.0))
    pressure = min(1.0, max(funding / 4.0, oi / 4.0, liquidations / 4.0))
    event = max(
        (max(0.0, min(1.0, float(row.value))) for row in context_rows if row.category in {"scheduled_event", "geopolitical_event"}),
        default=0.0,
    )
    return round(anomaly, 4), round(pressure, 4), round(event, 4)


def _evidence_memory_window(horizon: str) -> timedelta:
    value=(horizon or "").strip().lower().replace(" ","")
    if any(marker in value for marker in ("30d","1m","month")):
        return timedelta(days=45)
    if any(marker in value for marker in ("7d","1w","week")):
        return timedelta(days=14)
    if any(marker in value for marker in ("24h","1d","day")):
        return timedelta(days=3)
    if any(marker in value for marker in ("1h","4h","8h","12h")):
        return timedelta(days=1)
    return timedelta(days=7)


def _collection_capabilities(
    mission: IntelligenceMission,
    *,
    feature_state_available: bool,
    options_reader_available: bool,
    context_rows: list,
) -> set[str]:
    """Return collector capabilities, not evidence conclusions.

    Families are included only when a configured runtime path exists. A family
    may still remain OPEN if that collector has not produced fresh evidence.
    """
    capabilities:set[str]=set()
    target=mission.target.upper()
    if feature_state_available and target in CRYPTO_TARGETS:
        capabilities.update({"spot","derivatives","liquidations","market","liquidity"})
    if options_reader_available and target in CRYPTO_TARGETS:
        capabilities.add("options")
    categories={str(getattr(row,"category","") or "") for row in context_rows}
    if categories & {"macro","dollar","real_yield","financial_conditions"}:
        capabilities.add("macro")
    if categories & {"scheduled_event","geopolitical_event"}:
        capabilities.add("events")
    if categories & {"positioning","flow"}:
        capabilities.update({"flows","positioning"})
    # onchain, filings, credit, insiders, capital_markets and regulatory are
    # intentionally absent until dedicated licensed/verified collectors exist.
    return capabilities


async def _latest_feature_state(connection: asyncpg.Connection, symbol: str) -> tuple[datetime | None, dict[str, object], float]:
    row = await connection.fetchrow(
        """select event_ts,spread_bps,depth_imbalance,order_flow_imbalance,
                  microprice_edge_bps,liquidity_vacuum_z,liquidation_pressure_z,
                  oi_change_pct,oi_shock_z,funding_z,crowding_score,
                  venue_dislocation_bps,volatility_shock_z,market_integrity_score,features
           from veto.feature_snapshots
           where upper(symbol)=upper($1)
           order by event_ts desc
           limit 1""",
        symbol,
    )
    if row is None:
        return None, {}, 0.0
    features: dict[str, object] = {}
    for name in (
        "spread_bps","depth_imbalance","order_flow_imbalance","microprice_edge_bps",
        "liquidity_vacuum_z","liquidation_pressure_z","oi_change_pct","oi_shock_z",
        "funding_z","crowding_score","venue_dislocation_bps","volatility_shock_z",
        "market_integrity_score",
    ):
        numeric=_as_float(row[name])
        if numeric is not None:
            features[name]=numeric
    extra=row["features"] or {}
    if isinstance(extra,dict):
        features.update({key:value for key,value in extra.items() if key not in features})
    quality=max(0.0,min(1.0,(_as_float(row["market_integrity_score"]) or 0.0)/100.0))
    return row["event_ts"],features,quality


async def _load_hypotheses(connection: asyncpg.Connection, mission_id: str) -> tuple[Hypothesis, ...]:
    rows=await connection.fetch(
        """select hypothesis_id::text,statement,expected_if_true,expected_if_false,prior
           from veto.intelligence_hypotheses
           where mission_id=$1::uuid and retired_at is null
           order by created_at,hypothesis_id""",
        mission_id,
    )
    return tuple(
        Hypothesis(
            hypothesis_id=row["hypothesis_id"],
            mission_id=mission_id,
            statement=row["statement"],
            expected_if_true=tuple(row["expected_if_true"] or ()),
            expected_if_false=tuple(row["expected_if_false"] or ()),
            prior=float(row["prior"]),
        )
        for row in rows
    )


async def _recent_unknown_unknown_count(
    pool: asyncpg.Pool,
    *,
    target: str,
    since: datetime,
) -> int:
    try:
        async with pool.acquire() as conn:
            value = await conn.fetchval(
                """select count(*) from veto.unknown_unknown_leads
                   where upper(target)=upper($1) and observed_at >= $2""",
                target,
                since,
            )
        return int(value or 0)
    except Exception as exc:
        # Unknown-unknown research is additive; schema/runtime lag must not erase
        # the base assessment or cause the officer to invent anomaly evidence.
        print(f"fio-unknown-unknown tasking degraded for {target}: {exc}")
        return 0


def _research_state(
    assessment: IntelligenceAssessment,
    independence: SourceIndependenceReport,
    *,
    unknown_unknown_count: int,
) -> ResearchState:
    ranked = sorted(
        (row.posterior_score for row in assessment.hypothesis_assessments),
        reverse=True,
    )
    dominant = ranked[0] if ranked else 0.0
    second = ranked[1] if len(ranked) > 1 else 0.0
    contradiction_count = sum(
        len(row.contradicting_evidence) for row in assessment.hypothesis_assessments
    )
    spread = abs(dominant - second)
    red_team_disagreement = 0.0
    if contradiction_count:
        red_team_disagreement = max(0.65, second)
    elif len(ranked) > 1 and dominant >= 0.45 and second >= 0.45 and spread < 0.15:
        red_team_disagreement = max(0.58, second)

    return ResearchState(
        fio_state=assessment.warning_state.value,
        dominant_hypothesis_probability=round(dominant, 4),
        second_hypothesis_probability=round(second, 4),
        red_team_disagreement=round(min(1.0, red_team_disagreement), 4),
        contradiction_count=contradiction_count,
        unknown_unknown_count=max(0, unknown_unknown_count),
        source_independence=round(independence.independence_score, 4),
    )


async def assess_active_missions(
    pool: asyncpg.Pool,
    *,
    derived_reader: ClickHouseIntelligenceReader | None = None,
    minimum_reassessment_seconds: int = 300,
    limit: int = 20,
) -> int:
    now=datetime.now(timezone.utc)
    cutoff=now-timedelta(seconds=minimum_reassessment_seconds)
    async with pool.acquire() as conn:
        mission_rows=await conn.fetch(
            """select m.mission_id::text,m.target,m.objective,m.horizon,m.priority,
                      m.capital_context,m.user_thesis,m.created_at,
                      max(a.generated_at) as last_assessment_at
               from veto.intelligence_missions m
               join veto.intelligence_hypotheses h on h.mission_id=m.mission_id and h.retired_at is null
               left join veto.intelligence_assessments a on a.mission_id=m.mission_id
               where m.status='ACTIVE'
               group by m.mission_id,m.target,m.objective,m.horizon,m.priority,
                        m.capital_context,m.user_thesis,m.created_at
               having max(a.generated_at) is null or max(a.generated_at)<$1
               order by m.created_at
               limit $2""",
            cutoff,
            limit,
        )
    if not mission_rows:
        return 0

    try:
        context_rows=await fetch_institutional_context()
    except Exception as exc:
        print(f"fio-context collection degraded: {exc}")
        context_rows=[]

    repo=IntelligenceRepository(pool)
    completed=0
    for row in mission_rows:
        capital_context=row["capital_context"] or {}
        mission=IntelligenceMission(
            mission_id=row["mission_id"],
            target=row["target"],
            objective=row["objective"],
            horizon=row["horizon"],
            priority=MissionPriority(row["priority"]),
            created_at=row["created_at"].astimezone(timezone.utc),
            capital_context=capital_context.get("description") if isinstance(capital_context,dict) else None,
            user_thesis=row["user_thesis"],
        )
        try:
            plan=plan_mission(mission)
        except ValueError as exc:
            print(f"fio-assessment skipped {mission.target}: {exc}")
            continue

        async with pool.acquire() as conn:
            hypotheses=await _load_hypotheses(conn,mission.mission_id)
            feature_ts,features,quality=await _latest_feature_state(conn,mission.target)

        current_evidence=[]
        if feature_ts is not None:
            current_evidence.extend(evidence_from_market_features(
                mission,hypotheses,features,observed_at=feature_ts,quality=quality,
            ))
        current_evidence.extend(evidence_from_external_context_lineage(mission,hypotheses,context_rows))

        if derived_reader is not None and mission.target.upper() in CRYPTO_TARGETS:
            try:
                derived=await derived_reader.latest_features(mission.target,feature_names=OPTIONS_FEATURES)
                if derived.observed_at is not None:
                    current_evidence.extend(options_evidence(
                        mission,hypotheses,derived.values,derived.qualities,observed_at=derived.observed_at,
                    ))
            except Exception as exc:
                print(f"fio-options evidence degraded for {mission.target}: {exc}")

        for item in current_evidence:
            await repo.add_evidence(item)

        memory_since=now-_evidence_memory_window(mission.horizon)
        try:
            evidence=await repo.load_recent_evidence(mission.mission_id,since=memory_since,limit=1500)
        except Exception as exc:
            print(f"fio-evidence memory degraded for {mission.target}: {exc}")
            evidence=tuple(current_evidence)

        capabilities=_collection_capabilities(
            mission,
            feature_state_available=feature_ts is not None,
            options_reader_available=derived_reader is not None,
            context_rows=context_rows,
        )
        try:
            await repo.update_requirement_collection_state(
                mission.mission_id,
                evidence,
                supported_families=capabilities,
                now=now,
            )
        except Exception as exc:
            # Requirement-state persistence is useful operationally but must not
            # erase the assessment itself if a rollout is temporarily behind.
            print(f"fio-requirement collection state degraded for {mission.target}: {exc}")

        anomaly,pressure,event=_risk_scores(features,context_rows)
        assessment,independence=assess_mission_corroborated(
            mission,
            hypotheses,
            evidence,
            required_families=plan.required_families,
            anomaly_score=anomaly,
            pressure_score=pressure,
            event_score=event,
            now=now,
            minimum_coverage=0.70,
        )
        assessment_id=await repo.persist_assessment(
            assessment,
            model_version=ASSESSMENT_MODEL_VERSION,
            methodology_version=ASSESSMENT_METHODOLOGY_VERSION,
        )
        try:
            await persist_source_independence(
                pool,
                assessment_id=assessment_id,
                mission_id=mission.mission_id,
                report=independence,
                methodology_version=ASSESSMENT_METHODOLOGY_VERSION,
                computed_at=assessment.generated_at,
            )
        except Exception as exc:
            # Rollouts may briefly have the worker ahead of V157. The immutable
            # assessment remains useful; the audit is retried next cycle.
            print(f"fio-source-independence persistence degraded for {mission.target}: {exc}")

        collection_tasks=build_collection_tasks(
            mission.mission_id,
            plan.requirements,
            evidence,
            supported_families=capabilities,
            now=now,
        )
        research_requirements = tuple(
            ResearchRequirement(
                requirement_id=task.requirement_id,
                family=task.family,
                state=task.state,
                fresh_evidence_count=task.fresh_evidence_count,
                independent_lineages=task.current_independent_lineages,
                desired_independent_lineages=task.desired_independent_lineages,
            )
            for task in collection_tasks
            if task.requirement_id is not None
        )
        unknown_unknown_count = await _recent_unknown_unknown_count(
            pool,
            target=mission.target,
            since=memory_since,
        )
        research_tasks = plan_research_cycle(
            research_requirements,
            _research_state(
                assessment,
                independence,
                unknown_unknown_count=unknown_unknown_count,
            ),
        )
        tasking = merge_autonomous_research_tasks(
            mission.mission_id,
            collection_tasks,
            research_tasks,
        )
        try:
            await persist_collection_tasks(
                pool,
                mission_id=mission.mission_id,
                assessment_id=assessment_id,
                tasks=tasking,
                evaluated_at=assessment.generated_at,
            )
        except Exception as exc:
            # Collection/research tasking is advisory and must never erase or
            # block an otherwise valid assessment or create execution authority.
            print(f"fio-collection-tasking persistence degraded for {mission.target}: {exc}")
        completed+=1
    return completed


async def intelligence_assessment_loop(
    pool: asyncpg.Pool,
    *,
    derived_reader: ClickHouseIntelligenceReader | None = None,
    interval_seconds: int = 30,
    minimum_reassessment_seconds: int = 300,
) -> None:
    reader=derived_reader if derived_reader is not None else _reader_from_environment()
    while True:
        try:
            await assess_active_missions(
                pool,
                derived_reader=reader,
                minimum_reassessment_seconds=minimum_reassessment_seconds,
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"fio-assessment error: {exc}")
        await asyncio.sleep(interval_seconds)
