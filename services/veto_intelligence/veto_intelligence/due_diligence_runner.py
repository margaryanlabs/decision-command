from __future__ import annotations

import asyncio
import json
import os
from typing import Any

import asyncpg

from .due_diligence_pack import EvidenceSection, build_due_diligence_pack
from .institutional_pilot_runner import recompute_pilot_snapshots


async def _exists(conn: asyncpg.Connection, relation: str) -> bool:
    return bool(await conn.fetchval("select to_regclass($1)", relation))


def _jsonable(value: Any) -> Any:
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, dict):
        return {str(k): _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(v) for v in value]
    return value


async def recompute_due_diligence_pack(pool: asyncpg.Pool, *, model_version: str) -> dict:
    sections: list[EvidenceSection] = []
    async with pool.acquire() as conn:
        passport = None
        if await _exists(conn, "veto.model_passports"):
            passport = await conn.fetchrow(
                """select * from veto.model_passports
                   where model_version=$1 order by generated_at desc limit 1""",
                model_version,
            )
        if passport:
            p = _jsonable(dict(passport))
            sections.append(EvidenceSection(
                "model_passport", "VERIFIED",
                f"Model passport trust state: {p.get('trust_state','UNKNOWN')}", p,
            ))
        else:
            sections.append(EvidenceSection("model_passport", "MISSING", "No model passport has been generated.", {}))

        score = None
        if await _exists(conn, "veto.decision_quality_scorecards"):
            score = await conn.fetchrow(
                """select * from veto.decision_quality_scorecards
                   where model_version=$1 order by computed_at desc limit 1""",
                model_version,
            )
        if score:
            q = _jsonable(dict(score))
            status = "VERIFIED" if q.get("sample_status") == "OBSERVED" else "PARTIAL"
            sections.append(EvidenceSection(
                "decision_quality", status,
                f"Decision quality sample status: {q.get('sample_status','UNKNOWN')}; closed-loop decisions: {q.get('n_closed_loop',0)}.", q,
            ))
        else:
            sections.append(EvidenceSection("decision_quality", "MISSING", "No decision quality scorecard available.", {}))

        proof_rows = []
        if await _exists(conn, "veto.backtest_runs"):
            proof_rows = await conn.fetch(
                """select model_version,start_ts,end_ts,metrics,config,status
                   from veto.backtest_runs
                   where model_version=$1
                     and coalesce(config->>'type','')='proof_of_edge_v2'
                   order by end_ts desc limit 5""",
                model_version,
            )
        if proof_rows:
            payload = [_jsonable(dict(r)) for r in proof_rows]
            sections.append(EvidenceSection(
                "proof_of_edge", "VERIFIED", f"{len(payload)} recent proof-of-edge runs available.", {"runs": payload},
            ))
        else:
            sections.append(EvidenceSection("proof_of_edge", "MISSING", "No proof-of-edge v2 run found for this model.", {}))

        regimes = []
        if await _exists(conn, "veto.regime_calibration_summaries"):
            regimes = await conn.fetch(
                """select regime,action,direction,horizon,n,hit_rate,wilson_low,mean_edge_bps,p10_edge_bps,status
                   from veto.regime_calibration_summaries
                   where model_version=$1 order by regime,action,direction,horizon""",
                model_version,
            )
        observed_regimes = sorted({str(r["regime"]) for r in regimes if int(r["n"] or 0) > 0})
        if regimes:
            status = "VERIFIED" if len(observed_regimes) >= 3 else "PARTIAL"
            sections.append(EvidenceSection(
                "regime_robustness", status,
                f"Observed calibrated regimes: {', '.join(observed_regimes) or 'none'}.",
                {"regimes": observed_regimes, "summaries": [_jsonable(dict(r)) for r in regimes]},
            ))
        else:
            sections.append(EvidenceSection("regime_robustness", "MISSING", "No regime calibration evidence available.", {}))

        execution = None
        if await _exists(conn, "veto.execution_venue_performance"):
            execution = await conn.fetchrow(
                """select count(*)::int as segments,
                          coalesce(sum(n),0)::int as observations,
                          avg(mean_prediction_error_bps)::float as mean_prediction_error_bps,
                          avg(mean_fill_ratio)::float as mean_fill_ratio,
                          avg(mean_adverse_selection_bps)::float as mean_adverse_selection_bps
                   from veto.execution_venue_performance where sample_status='OBSERVED'"""
            )
        if execution and int(execution["observations"] or 0) > 0:
            e = _jsonable(dict(execution))
            status = "VERIFIED" if int(e.get("observations") or 0) >= 100 else "PARTIAL"
            sections.append(EvidenceSection(
                "execution_quality", status,
                f"Execution learning observations: {e.get('observations',0)} across {e.get('segments',0)} segments.", e,
            ))
        else:
            sections.append(EvidenceSection("execution_quality", "MISSING", "No observed execution-quality sample available.", {}))

        providers = []
        if await _exists(conn, "veto.providers"):
            providers = await conn.fetch(
                """select provider_id,health_status,last_observed_at,updated_at
                   from veto.providers order by provider_id"""
            )
        evidence_count = 0
        if await _exists(conn, "veto.intelligence_evidence"):
            evidence_count = int(await conn.fetchval("select count(*) from veto.intelligence_evidence") or 0)
        if providers:
            sections.append(EvidenceSection(
                "data_lineage", "VERIFIED" if evidence_count > 0 else "PARTIAL",
                f"Registered providers: {len(providers)}; source-aware FIO evidence rows: {evidence_count}.",
                {"providers": [_jsonable(dict(r)) for r in providers], "fio_evidence_rows": evidence_count},
            ))
        else:
            sections.append(EvidenceSection("data_lineage", "MISSING", "Provider registry/data-lineage evidence unavailable.", {}))

        changes = []
        if await _exists(conn, "veto.model_versions"):
            changes = await conn.fetch(
                """select * from veto.model_versions
                   where version=$1 or version like $2
                   order by version desc limit 20""",
                model_version,
                model_version + "%",
            )
        if changes:
            sections.append(EvidenceSection(
                "change_history", "PARTIAL",
                "Model registry change history is available; repository commit history remains external to this database pack.",
                {"model_versions": [_jsonable(dict(r)) for r in changes]},
            ))
        else:
            sections.append(EvidenceSection("change_history", "MISSING", "No model-registry change history available.", {}))

        challengers = []
        if await _exists(conn, "veto.model_versions"):
            challengers = await conn.fetch(
                """select version,status from veto.model_versions
                   where version<>$1 and lower(coalesce(status,'')) in ('shadow','candidate','challenger')
                   order by version""",
                model_version,
            )
        shadow_reviews = 0
        if await _exists(conn, "veto.execution_shadow_reviews"):
            shadow_reviews = int(await conn.fetchval("select count(*) from veto.execution_shadow_reviews") or 0)
        if challengers or shadow_reviews:
            sections.append(EvidenceSection(
                "shadow_governance", "VERIFIED" if challengers else "PARTIAL",
                f"Registered challengers: {len(challengers)}; execution shadow reviews: {shadow_reviews}.",
                {"challengers": [_jsonable(dict(r)) for r in challengers], "execution_shadow_reviews": shadow_reviews},
            ))
        else:
            sections.append(EvidenceSection("shadow_governance", "MISSING", "No shadow-governance evidence available.", {}))

        pack = build_due_diligence_pack(model_version, sections)
        await conn.execute(
            """insert into veto.due_diligence_packs(
                   model_version,generated_at,readiness,completeness_pct,sections,critical_gaps,methodology_version)
               values($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)""",
            pack.model_version,
            pack.generated_at,
            pack.readiness,
            pack.completeness_pct,
            json.dumps([
                {"key": s.key, "status": s.status, "summary": s.summary, "evidence": _jsonable(s.evidence)}
                for s in pack.sections
            ], default=str),
            json.dumps(list(pack.critical_gaps)),
            pack.methodology_version,
        )
        return {
            "model_version": pack.model_version,
            "readiness": pack.readiness,
            "completeness_pct": pack.completeness_pct,
            "critical_gaps": pack.critical_gaps,
        }


async def due_diligence_loop(pool: asyncpg.Pool, *, model_version: str, interval_seconds: int = 1800) -> None:
    pilot_enabled = (os.getenv("VETO_INSTITUTIONAL_PILOT_ENABLED") or "").strip().lower() in {"1","true","yes","on"}
    while True:
        try:
            await recompute_due_diligence_pack(pool, model_version=model_version)
            if pilot_enabled:
                await recompute_pilot_snapshots(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"due-diligence-pack error: {exc}")
        await asyncio.sleep(interval_seconds)
