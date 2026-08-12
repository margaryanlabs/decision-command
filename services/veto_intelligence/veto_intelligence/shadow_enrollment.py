from __future__ import annotations

from dataclasses import dataclass
import json

from .connection import open_connection
from .model_specs import TacticalSpec

MAX_ACTIVE_DYNAMIC_SHADOWS = 5


@dataclass(frozen=True, slots=True)
class EnrolledShadow:
    shadow_version: str
    research_version: str
    parent_version: str
    approved_by: str
    approved_at: str
    observation_budget: int
    observations_used: int
    expires_at: str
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


async def enforce_shadow_limits(dsn: str) -> dict[str, list[str]]:
    """Pause dynamic shadows that exhaust TTL or observation budget.

    This is a safety pause only. It never retires, promotes or switches a model.
    """
    conn = await open_connection(dsn)
    paused: list[str] = []
    try:
        rows = await conn.fetch(
            """
            select e.shadow_version,e.expires_at,e.observation_budget,
                   count(s.id)::bigint as observations_used
            from veto.shadow_enrollments e
            left join veto.signal_observations s on s.model_version=e.shadow_version
            where e.status='ENROLLED_SHADOW'
            group by e.shadow_version,e.expires_at,e.observation_budget,e.approved_at
            order by e.approved_at asc
            """
        )
        for row in rows:
            reason = None
            if row["expires_at"] is not None:
                expired = await conn.fetchval("select $1::timestamptz <= now()", row["expires_at"])
                if expired:
                    reason = "TTL_EXPIRED"
            if reason is None and int(row["observations_used"] or 0) >= int(row["observation_budget"]):
                reason = "OBSERVATION_BUDGET_EXHAUSTED"
            if reason:
                await conn.execute(
                    "select veto.set_shadow_status($1,'PAUSED','SYSTEM',$2)",
                    row["shadow_version"], reason,
                )
                paused.append(row["shadow_version"])
        return {"paused": paused}
    finally:
        await conn.close()


async def list_enrolled_shadows(dsn: str) -> list[EnrolledShadow]:
    conn = await open_connection(dsn)
    try:
        rows = await conn.fetch(
            """
            select e.shadow_version,e.research_version,e.parent_version,e.params_snapshot,
                   e.approved_by,e.approved_at,e.observation_budget,e.expires_at,
                   count(s.id)::bigint as observations_used
            from veto.shadow_enrollments e
            left join veto.signal_observations s on s.model_version=e.shadow_version
            where e.status='ENROLLED_SHADOW' and e.expires_at>now()
            group by e.shadow_version,e.research_version,e.parent_version,e.params_snapshot,
                     e.approved_by,e.approved_at,e.observation_budget,e.expires_at
            having count(s.id) < e.observation_budget
            order by e.approved_at asc
            limit $1
            """, MAX_ACTIVE_DYNAMIC_SHADOWS,
        )
        return [
            EnrolledShadow(
                shadow_version=row["shadow_version"],
                research_version=row["research_version"],
                parent_version=row["parent_version"],
                approved_by=row["approved_by"],
                approved_at=row["approved_at"].isoformat(),
                observation_budget=int(row["observation_budget"]),
                observations_used=int(row["observations_used"] or 0),
                expires_at=row["expires_at"].isoformat(),
                spec=_spec_from_row(row),
            )
            for row in rows
        ]
    finally:
        await conn.close()


async def enroll_candidate(dsn: str, research_version: str, actor: str) -> str:
    """Manual server-side enrollment only.

    This function can create a shadow version, never champion/active state.
    The database function enforces RESEARCH_ELIGIBLE, active-pool cap and
    immutable snapshotting.
    """
    if not research_version.startswith("research-"):
        raise ValueError("Only research candidates may be enrolled into shadow.")
    if not actor.strip():
        raise ValueError("Explicit actor is required for governance audit.")
    conn = await open_connection(dsn)
    try:
        version = await conn.fetchval(
            "select veto.enroll_research_candidate($1,$2)", research_version, actor.strip()
        )
        if not str(version).startswith("shadow-"):
            raise RuntimeError("Enrollment did not return a shadow version.")
        return str(version)
    finally:
        await conn.close()
