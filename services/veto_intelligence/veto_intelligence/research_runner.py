from __future__ import annotations

import asyncio
import json

from .connection import open_connection
from .model_specs import CHAMPION
from .research_factory import InteractionEvidence, conservative_p_value, generate_candidates


async def recompute_research_candidates(dsn: str, *, max_candidates: int = 3) -> dict:
    conn=await open_connection(dsn)
    try:
        rows=await conn.fetch(
            """
            select feature_a,feature_b,direction,horizon,n,spread_bps
            from veto.feature_interaction_summaries
            where model_version=$1 and n>=120 and spread_bps is not null
            order by n desc, abs(spread_bps) desc
            limit 40
            """, CHAMPION.version,
        )
        evidence=[InteractionEvidence(
            feature_a=r["feature_a"],feature_b=r["feature_b"],direction=r["direction"],horizon=r["horizon"],
            n=int(r["n"] or 0),spread_bps=float(r["spread_bps"] or 0),
            p_value=conservative_p_value(float(r["spread_bps"] or 0),int(r["n"] or 0)),
        ) for r in rows]
        candidates=generate_candidates(CHAMPION,evidence,max_candidates=max_candidates)
        async with conn.transaction():
            for c in candidates:
                reasons=json.dumps(list(c.reasons))
                await conn.execute(
                    """insert into veto.research_candidates(version,parent_version,thesis,params,source_features,evidence_n,gross_edge_bps,net_edge_bps,q_value,status,reasons,updated_at)
                    values($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11::jsonb,now())
                    on conflict(version) do update set thesis=excluded.thesis,params=excluded.params,source_features=excluded.source_features,
                    evidence_n=excluded.evidence_n,gross_edge_bps=excluded.gross_edge_bps,net_edge_bps=excluded.net_edge_bps,q_value=excluded.q_value,
                    status=excluded.status,reasons=excluded.reasons,updated_at=now()""",
                    c.version,c.parent_version,c.thesis,json.dumps(c.params),list(c.source_features),c.evidence_n,c.gross_edge_bps,c.net_edge_bps,c.q_value,c.status,reasons,
                )
                await conn.execute(
                    """insert into public.veto_research_candidate_projection(version,parent_version,thesis,source_features,evidence_n,gross_edge_bps,net_edge_bps,q_value,status,reasons,updated_at)
                    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,now())
                    on conflict(version) do update set parent_version=excluded.parent_version,thesis=excluded.thesis,source_features=excluded.source_features,
                    evidence_n=excluded.evidence_n,gross_edge_bps=excluded.gross_edge_bps,net_edge_bps=excluded.net_edge_bps,q_value=excluded.q_value,status=excluded.status,reasons=excluded.reasons,updated_at=now()""",
                    c.version,c.parent_version,c.thesis,list(c.source_features),c.evidence_n,c.gross_edge_bps,c.net_edge_bps,c.q_value,c.status,reasons,
                )
        return {"parent_version":CHAMPION.version,"candidates":[{"version":c.version,"status":c.status,"net_edge_bps":c.net_edge_bps,"q_value":c.q_value} for c in candidates]}
    finally:
        await conn.close()


async def research_factory_loop(dsn: str, *, interval_seconds: int = 900):
    while True:
        try:
            await recompute_research_candidates(dsn)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"research-factory error: {exc}")
        await asyncio.sleep(interval_seconds)
