from __future__ import annotations

import json

from .connection import open_connection
from .model_specs import CHAMPION, MODEL_SPECS, TacticalSpec


def _spec(version:str,params:dict)->TacticalSpec:
    return TacticalSpec(
        version=version,
        safety_weight=float(params["safety_weight"]),
        flow_weight=float(params["flow_weight"]),
        continuation_weight=float(params["continuation_weight"]),
        bias_ofi=float(params["bias_ofi"]),
        bias_micro=float(params["bias_micro"]),
        bias_depth=float(params["bias_depth"]),
        bias_liquidation=float(params["bias_liquidation"]),
        regime_adjustments=params.get("regime_adjustments") or {},
    )

async def load_research_champion(dsn:str)->TacticalSpec:
    conn=await open_connection(dsn)
    try:
        version=await conn.fetchval("select champion_version from veto.research_champion_state where singleton=true")
        if not version:
            return CHAMPION
        if version in MODEL_SPECS:
            return MODEL_SPECS[version]
        row=await conn.fetchrow("select params_snapshot from veto.shadow_enrollments where shadow_version=$1 order by approved_at desc limit 1",version)
        if not row:
            raise RuntimeError(f"Designated research champion {version} has no immutable params snapshot")
        params=row["params_snapshot"] or {}
        if isinstance(params,str): params=json.loads(params)
        return _spec(version,params)
    finally:
        await conn.close()
