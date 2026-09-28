from __future__ import annotations

import json
import logging
import uuid
from hashlib import sha256
from typing import Any

import asyncpg

from .decision_object import StructuredDecision
from .historical_memory_publisher import publish_decision_memory_on_connection
from .outcome_core import DEFAULT_HORIZONS, OUTCOME_CALCULATION_VERSION


logger = logging.getLogger(__name__)


def _json(value: object) -> str:
    return json.dumps(value, separators=(",", ":"), default=str)


def _canonical_hypothesis_id(decision_id: str) -> str:
    """Return a stable hypothesis id so persistence retries stay idempotent."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"veto:trade-hypothesis:{decision_id}"))


async def _ensure_canonical_trade_hypothesis(
    connection: asyncpg.Connection,
    decision: StructuredDecision,
    *,
    user_id: str,
    hypothesis_id: str | None,
) -> str:
    """Materialize and verify the private hypothesis represented by the V100 proposal.

    The hypothesis is a persistence projection of ``decision.proposal`` only.  This
    function never scores, reinterprets, or changes the V100 decision.  The caller
    runs it inside the same transaction as the immutable decision graph so a broken
    or mismatched hypothesis fails closed before the decision can be committed.
    """
    proposal = decision.proposal
    resolved_id = hypothesis_id or _canonical_hypothesis_id(decision.decision_id)

    await connection.execute(
        """insert into veto.trade_hypotheses(
          hypothesis_id,user_id,instrument_id,direction,entry,stop,target,position_size,
          account_size,horizon,strategy_tag,status,created_at,expires_at,updated_at
        ) values(
          $1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ACTIVE',$12,$13,$12
        ) on conflict(hypothesis_id) do nothing""",
        resolved_id,
        user_id,
        proposal.instrument_id,
        proposal.direction.value,
        proposal.entry,
        proposal.stop,
        proposal.target,
        proposal.position_size,
        proposal.account_size,
        proposal.horizon,
        proposal.strategy_tag,
        decision.created_at,
        decision.expires_at,
    )

    matched_id = await connection.fetchval(
        """select hypothesis_id::text
           from veto.trade_hypotheses
           where hypothesis_id=$1::uuid
             and user_id=$2::uuid
             and instrument_id=$3
             and direction=$4
             and entry=$5
             and stop=$6
             and target=$7
             and position_size=$8
             and account_size is not distinct from $9
             and horizon=$10
             and strategy_tag is not distinct from $11""",
        resolved_id,
        user_id,
        proposal.instrument_id,
        proposal.direction.value,
        proposal.entry,
        proposal.stop,
        proposal.target,
        proposal.position_size,
        proposal.account_size,
        proposal.horizon,
        proposal.strategy_tag,
    )
    if matched_id is None:
        raise ValueError("Trade hypothesis does not match the canonical V100 proposal")
    return str(matched_id)


async def _verify_persisted_decision_identity(
    connection: asyncpg.Connection,
    decision: StructuredDecision,
    *,
    user_id: str | None,
    hypothesis_id: str | None,
    privacy_scope: str,
) -> None:
    """Reject idempotency conflicts instead of silently accepting a different graph."""
    proposal = decision.proposal
    matched_decision_id = await connection.fetchval(
        """select decision_id::text
           from veto.decision_records
           where decision_id=$1::uuid
             and user_id is not distinct from $2::uuid
             and hypothesis_id is not distinct from $3::uuid
             and instrument_id=$4
             and direction=$5
             and entry=$6
             and stop=$7
             and target=$8
             and position_size=$9
             and account_size is not distinct from $10
             and horizon=$11
             and strategy_tag is not distinct from $12
             and decision=$13
             and schema_version=$14
             and model_version=$15
             and calculation_version=$16
             and privacy_scope=$17""",
        decision.decision_id,
        user_id,
        hypothesis_id,
        proposal.instrument_id,
        proposal.direction.value,
        proposal.entry,
        proposal.stop,
        proposal.target,
        proposal.position_size,
        proposal.account_size,
        proposal.horizon,
        proposal.strategy_tag,
        decision.decision.value,
        decision.schema_version,
        decision.model_version,
        decision.calculation_version,
        privacy_scope,
    )
    if matched_decision_id is None:
        raise ValueError("Decision id is already bound to a different canonical V100 graph")


async def persist_structured_decision(
    connection: asyncpg.Connection,
    decision: StructuredDecision,
    *,
    user_id: str | None,
    hypothesis_id: str | None = None,
    privacy_scope: str = "PRIVATE_USER",
    feature_snapshot_reference: str,
    raw_lineage_references: tuple[str, ...] = (),
) -> None:
    """Append a complete decision graph and idempotent outcome jobs atomically."""
    if privacy_scope == "PRIVATE_USER" and not user_id:
        raise ValueError("Private decisions require a user id")
    if privacy_scope != "PRIVATE_USER" and hypothesis_id is not None:
        raise ValueError("Only private decisions may reference a private trade hypothesis")
    user_gate = decision.portfolio_effect.get("user_risk_gate", {})
    if user_gate.get("state", "NOT_CONFIGURED") != "NOT_CONFIGURED":
        if privacy_scope != "PRIVATE_USER" or not user_id:
            raise ValueError("User-risk decisions cannot enter public market history")
        binding = user_gate.get("owner_binding")
        if binding is not None and binding != sha256(user_id.encode()).hexdigest():
            raise ValueError("User-risk decision owner mismatch")
    proposal = decision.proposal
    async with connection.transaction():
        resolved_hypothesis_id = hypothesis_id
        if privacy_scope == "PRIVATE_USER":
            assert user_id is not None
            resolved_hypothesis_id = await _ensure_canonical_trade_hypothesis(
                connection,
                decision,
                user_id=user_id,
                hypothesis_id=hypothesis_id,
            )

        await connection.execute(
            """insert into veto.decision_records(
              decision_id,user_id,hypothesis_id,instrument_id,direction,entry,stop,target,
              position_size,account_size,horizon,strategy_tag,decision,confidence,
              confidence_components,expected_value,regime_probabilities,market_context,
              data_quality,event_risk,execution_analysis,portfolio_effect,evidence,
              counter_evidence,risks,feature_snapshot_reference,raw_lineage_references,
              schema_version,model_version,calculation_version,privacy_scope,created_at,expires_at,
              market_change_indicator
            ) values(
              $1,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,
              $15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb,$19::jsonb,$20::jsonb,
              $21::jsonb,$22::jsonb,$23::jsonb,$24::jsonb,$25::jsonb,$26,$27,
              $28,$29,$30,$31,$32,$33,$34
            ) on conflict(decision_id) do nothing""",
            decision.decision_id,
            user_id,
            resolved_hypothesis_id,
            proposal.instrument_id,
            proposal.direction.value,
            proposal.entry,
            proposal.stop,
            proposal.target,
            proposal.position_size,
            proposal.account_size,
            proposal.horizon,
            proposal.strategy_tag,
            decision.decision.value,
            decision.confidence.overall,
            _json(decision.confidence.__dict__ if hasattr(decision.confidence, "__dict__") else {
                "overall": decision.confidence.overall,
                "data_quality": decision.confidence.data_quality,
                "model_agreement": decision.confidence.model_agreement,
                "sample_support": decision.confidence.sample_support,
                "regime_certainty": decision.confidence.regime_certainty,
                "feature_reliability": decision.confidence.feature_reliability,
                "label": decision.confidence.label,
            }),
            None if decision.expected_value is None else _json({
                field: getattr(decision.expected_value, field)
                for field in decision.expected_value.__dataclass_fields__
            }),
            _json(decision.regime_probabilities),
            _json({"last_evaluated_at": decision.last_evaluated_at.isoformat()}),
            _json(decision.data_quality),
            _json(decision.event_risk),
            _json(decision.execution_analysis),
            _json(decision.portfolio_effect),
            _json(decision.evidence),
            _json(decision.counter_evidence),
            _json(decision.risks),
            feature_snapshot_reference,
            list(raw_lineage_references),
            decision.schema_version,
            decision.model_version,
            decision.calculation_version,
            privacy_scope,
            decision.created_at,
            decision.expires_at,
            decision.market_change_indicator,
        )
        await _verify_persisted_decision_identity(
            connection,
            decision,
            user_id=user_id,
            hypothesis_id=resolved_hypothesis_id,
            privacy_scope=privacy_scope,
        )
        await connection.executemany(
            """insert into veto.decision_factors(
              decision_id,ordinal,factor,contribution,evidence,feature_version,feature_quality,
              lineage_references
            ) values($1,$2,$3,$4,$5,$6,$7,$8)
            on conflict(decision_id,ordinal) do nothing""",
            [
                (
                    decision.decision_id,
                    index,
                    factor.factor,
                    factor.contribution,
                    factor.evidence,
                    factor.feature_version,
                    factor.quality,
                    [],
                )
                for index, factor in enumerate(decision.factor_scores)
            ],
        )
        await connection.executemany(
            """insert into veto.reevaluation_conditions(
              condition_id,decision_id,metric,operator,threshold,current_value,description,
              source,calculation_version
            ) values($1,$2::uuid,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9)
            on conflict(decision_id,metric,operator,threshold) do nothing""",
            [
                (
                    condition.condition_id,
                    decision.decision_id,
                    condition.metric,
                    condition.operator.value,
                    _json(condition.threshold),
                    _json(condition.current_value),
                    condition.description,
                    condition.source,
                    condition.calculation_version,
                )
                for condition in decision.reconsideration_conditions
            ],
        )
        await connection.executemany(
            """insert into veto.background_jobs(
              queue,job_type,idempotency_key,payload,available_at
            ) values('outcomes','MEASURE_DECISION_OUTCOME',$1,$2::jsonb,$3)
            on conflict(queue,idempotency_key) do nothing""",
            [
                (
                    f"{decision.decision_id}:{horizon}:{OUTCOME_CALCULATION_VERSION}",
                    _json({"decision_id": decision.decision_id, "horizon": horizon}),
                    decision.created_at + duration,
                )
                for horizon, duration in DEFAULT_HORIZONS.items()
            ],
        )

    # Historical memory is derived, descriptive and non-authoritative. It runs only after
    # the decision graph has committed, and failure here must never roll back or invalidate
    # the source decision. The publisher itself skips private decisions and missing schema.
    try:
        await publish_decision_memory_on_connection(connection, decision.decision_id)
    except Exception:
        logger.exception("historical-memory publication failed for decision %s", decision.decision_id)


async def record_user_action(
    connection: asyncpg.Connection,
    *,
    decision_id: str,
    user_id: str,
    action: str,
    reason: str | None,
    consent_scope: str = "PRIVATE_DECISION_STORAGE",
) -> str:
    row = await connection.fetchrow(
        """insert into veto.user_actions(decision_id,user_id,action,reason,consent_scope)
        values($1::uuid,$2::uuid,$3,$4,$5) returning action_id::text""",
        decision_id,
        user_id,
        action,
        reason,
        consent_scope,
    )
    return str(row["action_id"])
