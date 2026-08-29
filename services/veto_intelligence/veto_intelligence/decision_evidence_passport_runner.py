from __future__ import annotations

import asyncpg

from .decision_evidence_passport import (
    ClosedLoopEvidence,
    DecisionRecordEvidence,
    build_decision_evidence_passport,
)


async def _table_exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_decision_evidence_passports(
    pool: asyncpg.Pool,
    *,
    limit: int = 500,
) -> int:
    """Bind current immutable decision rows to progressively richer closed-loop traces.

    A new passport row is created when the trace evidence changes. Older passport
    identities remain immutable, preserving the distinction between what existed
    before an outcome and what became known later.
    """
    if limit <= 0:
        raise ValueError("limit must be positive")

    async with pool.acquire() as conn:
        required = (
            "veto.decision_records",
            "veto.decision_execution_traces",
            "veto.decision_evidence_passports",
        )
        if not all([await _table_exists(conn, name) for name in required]):
            return 0

        rows = await conn.fetch(
            """select
                   d.decision_id::text decision_id,
                   d.decision_version,
                   d.user_id::text user_id,
                   d.instrument_id,
                   d.direction,
                   d.decision,
                   d.confidence::float confidence,
                   d.horizon,
                   d.strategy_tag,
                   d.model_version,
                   d.calculation_version,
                   d.schema_version,
                   d.feature_snapshot_reference,
                   d.created_at decision_created_at,
                   d.expires_at decision_expires_at,
                   d.privacy_scope,
                   t.trace_id::text trace_id,
                   t.intelligence_assessment_id::text intelligence_assessment_id,
                   t.allocation_assessment_id::text allocation_assessment_id,
                   t.execution_plan_id::text execution_plan_id,
                   t.execution_outcome_id::text execution_outcome_id,
                   t.market_outcome_id::text market_outcome_id,
                   t.expected_edge_bps::float expected_edge_bps,
                   t.approved_notional_usd::float approved_notional_usd,
                   t.predicted_execution_cost_bps::float predicted_execution_cost_bps,
                   t.realized_execution_cost_bps::float realized_execution_cost_bps,
                   t.forward_return_bps::float forward_return_bps,
                   t.net_edge_bps::float net_edge_bps,
                   t.edge_stage,
                   t.updated_at trace_updated_at
              from veto.decision_records d
              left join veto.decision_execution_traces t
                on t.decision_id=d.decision_id
             order by d.created_at desc
             limit $1""",
            limit,
        )

        written = 0
        for row in rows:
            decision = DecisionRecordEvidence(
                decision_id=str(row["decision_id"]),
                decision_version=int(row["decision_version"]),
                instrument_id=str(row["instrument_id"]),
                direction=str(row["direction"]),
                decision=str(row["decision"]),
                confidence=float(row["confidence"]),
                horizon=str(row["horizon"]),
                strategy_tag=str(row["strategy_tag"]) if row["strategy_tag"] is not None else None,
                model_version=str(row["model_version"]),
                calculation_version=str(row["calculation_version"]),
                schema_version=str(row["schema_version"]),
                feature_snapshot_reference=str(row["feature_snapshot_reference"]),
                created_at=row["decision_created_at"],
                expires_at=row["decision_expires_at"],
                privacy_scope=str(row["privacy_scope"]),
            )
            trace = None
            if row["trace_id"] is not None:
                trace = ClosedLoopEvidence(
                    trace_id=str(row["trace_id"]),
                    decision_id=str(row["decision_id"]),
                    intelligence_assessment_id=(
                        str(row["intelligence_assessment_id"])
                        if row["intelligence_assessment_id"] is not None
                        else None
                    ),
                    allocation_assessment_id=(
                        str(row["allocation_assessment_id"])
                        if row["allocation_assessment_id"] is not None
                        else None
                    ),
                    execution_plan_id=(
                        str(row["execution_plan_id"])
                        if row["execution_plan_id"] is not None
                        else None
                    ),
                    execution_outcome_id=(
                        str(row["execution_outcome_id"])
                        if row["execution_outcome_id"] is not None
                        else None
                    ),
                    market_outcome_id=(
                        str(row["market_outcome_id"])
                        if row["market_outcome_id"] is not None
                        else None
                    ),
                    expected_edge_bps=row["expected_edge_bps"],
                    approved_notional_usd=row["approved_notional_usd"],
                    predicted_execution_cost_bps=row["predicted_execution_cost_bps"],
                    realized_execution_cost_bps=row["realized_execution_cost_bps"],
                    forward_return_bps=row["forward_return_bps"],
                    net_edge_bps=row["net_edge_bps"],
                    edge_stage=str(row["edge_stage"]),
                    updated_at=row["trace_updated_at"],
                )

            passport = build_decision_evidence_passport(decision, trace)
            status = await conn.execute(
                """insert into veto.decision_evidence_passports(
                       passport_key,decision_id,decision_version,user_id,state,
                       model_version,feature_snapshot_reference,decision_created_at,
                       trace_id,market_outcome_id,predecision_evidence_locked,
                       outcome_separated_from_predecision,closed_loop_complete,
                       grants_execution_authority,grants_model_promotion_authority,
                       proves_profitability,methodology_version)
                   values($1,$2::uuid,$3,$4::uuid,$5,$6,$7,$8,$9::uuid,$10::uuid,
                          true,true,$11,false,false,false,$12)
                   on conflict(passport_key) do nothing""",
                passport.passport_key,
                passport.decision_id,
                passport.decision_version,
                row["user_id"],
                passport.state.value,
                passport.model_version,
                passport.feature_snapshot_reference,
                row["decision_created_at"],
                passport.trace_id,
                passport.market_outcome_id,
                passport.closed_loop_complete,
                passport.version,
            )
            written += int(status.endswith("1"))
        return written
