from __future__ import annotations

from dataclasses import dataclass
import json

import asyncpg

from .model_specs import TacticalSpec


@dataclass(frozen=True, slots=True)
class EnrolledShadow:
    shadow_version: str
    research_version: str
    parent_version: str
    approved_by: str
    approved_at: str
    spec: TacticalSpec


def _spec_from_row(row) -> TacticalSpec:
    params = row["params_snapshot"] or {}
    if isinstance(params, str):
        params = json.loads(params)
    required = (
        "safety_weight", "flow_weight", "continuation_weight",
        "bias_ofi", "bias_micro", "bias_depth", "bias_liquidation",
    )
    missing = [key for key in required if key not in params]
    if missing:
        raise ValueError(f"Shadow enrollment missing immutable params: {', '.join(missing)}")
    return TacticalSpec(
        version=row["shadow_version"],
        safety_weight=float(params["safety_weight"]),
        flow_weight=float(params["flow_weight"]),
        continuation_weight=float(params["continuation_weight"]),
        bias_ofi=float(params["bias_ofi"]),
        bias_micro=float(params["bias_micro"]),
        bias_depth=float(params["bias_depth"]),
        bias_liquidation=float(params["bias_liquidation"]),
        regime_adjustments={},
    )


async def list_enrolled_shadows(dsn: str) -> list[EnrolledShadow]:
    conn = await asyncpg.connect(dsn)
    try:
        rows = await conn.fetch(
            """
            select shadow_version,research_version,parent_version,params_snapshot,
                   approved_by,approved_at
            from veto.shadow_enrollments
            where status='ENROLLED_SHADOW'
            order by approved_at asc
            """
        )
        return [
            EnrolledShadow(
                shadow_version=row["shadow_version"],
                research_version=row["research_version"],
                parent_version=row["parent_version"],
                approved_by=row["approved_by"],
                approved_at=row["approved_at"].isoformat(),
                spec=_spec_from_row(row),
            )
            for row in rows
        ]
    finally:
        await conn.close()


async def enroll_candidate(dsn: str, research_version: str, actor: str) -> str:
    """Manual server-side enrollment only.

    This function can create a shadow version, never champion/active state.
    The database function enforces RESEARCH_ELIGIBLE and immutable snapshotting.
    """
    if not research_version.startswith("research-"):
        raise ValueError("Only research candidates may be enrolled into shadow.")
    if not actor.strip():
        raise ValueError("Explicit actor is required for governance audit.")
    conn = await asyncpg.connect(dsn)
    try:
        version = await conn.fetchval(
            "select veto.enroll_research_candidate($1,$2)", research_version, actor.strip()
        )
        if not str(version).startswith("shadow-"):
            raise RuntimeError("Enrollment did not return a shadow version.")
        return str(version)
    finally:
        await conn.close()
