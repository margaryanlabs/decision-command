from __future__ import annotations

import asyncio
import json

import asyncpg

from .model_passport import build_model_passport


async def _table_exists(conn: asyncpg.Connection, name: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", name))


async def recompute_model_passport(pool: asyncpg.Pool, *, model_version: str) -> dict:
    async with pool.acquire() as conn:
        quality = None
        if await _table_exists(conn, "veto.decision_quality_scorecards"):
            quality = await conn.fetchrow(
                """select status,overall_score,verified_decisions,regimes_observed,component_scores
                   from veto.decision_quality_scorecards
                   where model_version=$1 order by computed_at desc limit 1""",
                model_version,
            )

        component_scores: dict[str, float | None] = {}
        quality_status = "INSUFFICIENT"
        quality_score = None
        verified = 0
        regimes = 0
        if quality:
            quality_status = str(quality["status"])
            quality_score = None if quality["overall_score"] is None else float(quality["overall_score"])
            verified = int(quality["verified_decisions"] or 0)
            regimes = int(quality["regimes_observed"] or 0)
            raw = quality["component_scores"] or {}
            if isinstance(raw, str):
                raw = json.loads(raw)
            component_scores = {str(k): (None if v is None else float(v)) for k, v in raw.items()}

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

        governance: dict = {}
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
            quality_status=quality_status,
            quality_score=quality_score,
            verified_decisions=verified,
            component_scores=component_scores,
            regimes_observed=regimes,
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
            json.dumps(component_scores),
            json.dumps(governance, default=str),
            passport.methodology_version,
        )
        return {
            "model_version": passport.model_version,
            "trust_state": passport.trust_state,
            "proof_status": passport.proof_status,
            "score": passport.decision_quality_score,
            "verified_decisions": passport.verified_decisions,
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
