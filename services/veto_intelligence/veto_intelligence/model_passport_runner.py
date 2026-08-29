from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from typing import Any, Mapping

import asyncpg

from .model_passport import build_model_passport


@dataclass(frozen=True, slots=True)
class DecisionQualityPassportEvidence:
    sample_status: str
    overall_score: float | None
    n_closed_loop: int
    regimes_observed: int
    component_scores: dict[str, float | None]


def _json_object(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, dict) else {}
    return {}


def _optional_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def decision_quality_passport_evidence(
    row: Mapping[str, Any] | None,
) -> DecisionQualityPassportEvidence:
    """Translate the V118 scorecard schema into the Model Passport contract.

    V118 deliberately stores scalar component scores plus `sample_status`,
    `n_closed_loop`, and a `raw_metrics` JSON object. Model Passport must consume
    that exact contract instead of referring to legacy/non-existent column names.
    """
    if row is None:
        return DecisionQualityPassportEvidence("INSUFFICIENT", None, 0, 0, {})

    raw_metrics = _json_object(row.get("raw_metrics"))
    raw_regime_count = raw_metrics.get("regime_count")
    try:
        regimes_observed = max(0, int(raw_regime_count or 0))
    except (TypeError, ValueError):
        regimes_observed = 0

    try:
        n_closed_loop = max(0, int(row.get("n_closed_loop") or 0))
    except (TypeError, ValueError):
        n_closed_loop = 0

    sample_status = str(row.get("sample_status") or "INSUFFICIENT").upper()
    if sample_status not in {"INSUFFICIENT", "OBSERVED"}:
        sample_status = "INSUFFICIENT"

    component_scores = {
        "calibration": _optional_float(row.get("calibration_score")),
        "coverage": _optional_float(row.get("coverage_score")),
        "net_edge": _optional_float(row.get("net_edge_score")),
        "veto_quality": _optional_float(row.get("veto_quality_score")),
        "execution": _optional_float(row.get("execution_score")),
        "regime_robustness": _optional_float(row.get("regime_robustness_score")),
    }

    return DecisionQualityPassportEvidence(
        sample_status=sample_status,
        overall_score=_optional_float(row.get("overall_score")),
        n_closed_loop=n_closed_loop,
        regimes_observed=regimes_observed,
        component_scores=component_scores,
    )


async def _table_exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_model_passport(pool: asyncpg.Pool, *, model_version: str) -> dict:
    async with pool.acquire() as conn:
        quality_row = None
        if await _table_exists(conn, "veto.decision_quality_scorecards"):
            quality_row = await conn.fetchrow(
                """select sample_status,overall_score,n_closed_loop,
                          calibration_score,coverage_score,net_edge_score,
                          veto_quality_score,execution_score,regime_robustness_score,
                          raw_metrics
                     from veto.decision_quality_scorecards
                    where model_version=$1 and scope_key='GLOBAL'
                    order by computed_at desc limit 1""",
                model_version,
            )
        quality = decision_quality_passport_evidence(
            dict(quality_row) if quality_row is not None else None
        )

        dependencies: list[str] = []
        if await _table_exists(conn, "veto.providers"):
            rows = await conn.fetch("select provider_id from veto.providers order by provider_id")
            dependencies.extend(str(row["provider_id"]) for row in rows)
        if await _table_exists(conn, "veto.execution_outcomes"):
            dependencies.append("execution_outcomes")
        if await _table_exists(conn, "veto.decision_outcomes"):
            dependencies.append("decision_outcomes")
        if await _table_exists(conn, "veto.intelligence_assessments"):
            dependencies.append("financial_intelligence_officer")

        challengers: list[str] = []
        if await _table_exists(conn, "veto.model_versions"):
            rows = await conn.fetch(
                """select version from veto.model_versions
                   where version<>$1 and lower(coalesce(status,'')) in ('shadow','candidate','challenger')
                   order by version""",
                model_version,
            )
            challengers = [str(row["version"]) for row in rows]

        governance: dict[str, Any] = {}
        if await _table_exists(conn, "public.veto_model_governance_latest"):
            row = await conn.fetchrow(
                "select * from public.veto_model_governance_latest where model_version=$1",
                model_version,
            )
            if row:
                governance = dict(row)
                for key, value in list(governance.items()):
                    if hasattr(value, "isoformat"):
                        governance[key] = value.isoformat()

        passport = build_model_passport(
            model_version=model_version,
            quality_status=quality.sample_status,
            quality_score=quality.overall_score,
            verified_decisions=quality.n_closed_loop,
            component_scores=quality.component_scores,
            regimes_observed=quality.regimes_observed,
            data_dependencies=tuple(dependencies),
            shadow_challengers=tuple(challengers),
        )

        await conn.execute(
            """insert into veto.model_passports(
                   model_version,trust_state,proof_status,decision_quality_score,
                   verified_decisions,evidence_coverage_score,regimes_observed,
                   known_weaknesses,data_dependencies,shadow_challengers,
                   component_scores,governance_snapshot,methodology_version)
               values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13)""",
            passport.model_version,
            passport.trust_state,
            passport.proof_status,
            passport.decision_quality_score,
            passport.verified_decisions,
            passport.evidence_coverage_score,
            passport.regimes_observed,
            json.dumps(passport.known_weaknesses),
            json.dumps(passport.data_dependencies),
            json.dumps(passport.shadow_challengers),
            json.dumps(quality.component_scores),
            json.dumps(governance, default=str),
            passport.methodology_version,
        )
        return {
            "model_version": passport.model_version,
            "trust_state": passport.trust_state,
            "proof_status": passport.proof_status,
            "score": passport.decision_quality_score,
            "verified_decisions": passport.verified_decisions,
            "regimes_observed": passport.regimes_observed,
            "weaknesses": passport.known_weaknesses,
        }


async def model_passport_loop(pool: asyncpg.Pool, *, model_version: str, interval_seconds: int = 1800) -> None:
    while True:
        try:
            await recompute_model_passport(pool, model_version=model_version)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"model-passport error: {exc}")
        await asyncio.sleep(interval_seconds)
