from __future__ import annotations

import hashlib
import json
from collections import defaultdict
from typing import Any

import asyncpg

from .factor_influence_lab import (
    DEFAULT_FACTORS,
    FACTOR_INFLUENCE_LAB_VERSION,
    FactorEvidence,
    propose_factor_influence,
)


def _jsonable(value: Any) -> Any:
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _proposal_key(strategy_id: str, market_regime: str, evidence_snapshot: dict[str, Any]) -> str:
    payload = {
        "strategy_id": strategy_id,
        "market_regime": market_regime,
        "evidence": evidence_snapshot,
        "version": FACTOR_INFLUENCE_LAB_VERSION,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=_jsonable).encode()).hexdigest()


async def recompute_factor_influence_proposals(pool: asyncpg.Pool) -> int:
    """Persist research-only influence proposals for shadow evaluation.

    Proposals are immutable evidence objects. They never write Admission weights,
    model specs, Bot Control, promotion state or execution settings.
    """
    async with pool.acquire() as conn:
        if not await conn.fetchval("select to_regclass('veto.decision_factor_performance')"):
            return 0
        if not await conn.fetchval("select to_regclass('veto.decision_factor_drift_assessments')"):
            return 0
        if not await conn.fetchval("select to_regclass('veto.factor_influence_proposals')"):
            return 0

        performance_rows = await conn.fetch(
            """select factor,market_regime,strategy_id,n,mean_realized_net_edge_bps::float,
                      directional_accuracy::float,health,computed_at,methodology_version
                 from veto.decision_factor_performance
                where evidence_class='PAPER_EXECUTION_EVIDENCE'
                order by strategy_id,market_regime,factor"""
        )
        if not performance_rows:
            return 0

        drift_rows = await conn.fetch(
            """select distinct on(strategy_id,market_regime,factor)
                      assessment_key,factor,market_regime,strategy_id,state,
                      recent_n,assessed_at,methodology_version
                 from veto.decision_factor_drift_assessments
                order by strategy_id,market_regime,factor,assessed_at desc"""
        )
        drift_by_segment = {
            (str(row["strategy_id"]), str(row["market_regime"]), str(row["factor"])): dict(row)
            for row in drift_rows
        }

        grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
        for row in performance_rows:
            grouped[(str(row["strategy_id"]), str(row["market_regime"]))].append(dict(row))

        written = 0
        for (strategy_id, market_regime), rows in grouped.items():
            performance_by_factor = {str(row["factor"]): row for row in rows}
            evidence: dict[str, FactorEvidence] = {}
            snapshot_factors: dict[str, Any] = {}

            for factor in DEFAULT_FACTORS:
                perf = performance_by_factor.get(factor)
                if perf is None:
                    snapshot_factors[factor] = {"missing": True}
                    continue

                drift = drift_by_segment.get((strategy_id, market_regime, factor))
                drift_state = str(drift["state"]) if drift else "INSUFFICIENT"
                evidence[factor] = FactorEvidence(
                    factor=factor,
                    health=str(perf["health"]),
                    drift_state=drift_state,
                    sample_n=int(perf["n"] or 0),
                    mean_realized_net_edge_bps=(
                        float(perf["mean_realized_net_edge_bps"])
                        if perf["mean_realized_net_edge_bps"] is not None
                        else None
                    ),
                    directional_accuracy=(
                        float(perf["directional_accuracy"])
                        if perf["directional_accuracy"] is not None
                        else None
                    ),
                )
                snapshot_factors[factor] = {
                    "performance_computed_at": perf["computed_at"],
                    "performance_methodology_version": str(perf["methodology_version"]),
                    "performance_health": str(perf["health"]),
                    "performance_n": int(perf["n"] or 0),
                    "drift_assessment_key": str(drift["assessment_key"]) if drift else None,
                    "drift_state": drift_state,
                    "drift_assessed_at": drift["assessed_at"] if drift else None,
                    "drift_methodology_version": str(drift["methodology_version"]) if drift else None,
                }

            proposal = propose_factor_influence(evidence=evidence)
            evidence_snapshot = {
                "strategy_id": strategy_id,
                "market_regime": market_regime,
                "factors": snapshot_factors,
            }
            key = _proposal_key(strategy_id, market_regime, evidence_snapshot)
            changes = [
                {
                    "factor": row.factor,
                    "current_multiplier": row.current_multiplier,
                    "proposed_multiplier": row.proposed_multiplier,
                    "delta": row.delta,
                    "reason_codes": list(row.reason_codes),
                }
                for row in proposal.changes
            ]
            status = await conn.execute(
                """insert into veto.factor_influence_proposals(
                     proposal_key,strategy_id,market_regime,proposal_state,changes,
                     evidence_snapshot,reason_codes,requires_shadow_validation,
                     requires_operator_approval,grants_weight_mutation_authority,
                     grants_execution_authority,methodology_version)
                   values($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,true,true,false,false,$8)
                   on conflict(proposal_key) do nothing""",
                key,
                strategy_id,
                market_regime,
                proposal.state.value,
                json.dumps(changes),
                json.dumps(evidence_snapshot, default=_jsonable),
                list(proposal.reason_codes),
                proposal.version,
            )
            written += int(status.endswith("1"))
        return written
