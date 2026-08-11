from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

MAX_HEARTBEAT_AGE_SECONDS=45
MAX_SAFETY_AGE_SECONDS=15


def _json(url:str,headers:dict[str,str]|None=None,timeout:float=5.0):
    request=urllib.request.Request(url,headers=headers or {})
    with urllib.request.urlopen(request,timeout=timeout) as response:
        return response.status,json.loads(response.read().decode("utf-8"))


def _age_seconds(value:str|None)->float|None:
    if not value:return None
    parsed=datetime.fromisoformat(value.replace("Z","+00:00"))
    return max(0.0,(datetime.now(timezone.utc)-parsed.astimezone(timezone.utc)).total_seconds())


def evaluate(runtime_health:dict,runtime_ready:dict,heartbeat_rows:list[dict],safety_rows:list[dict])->list[tuple[str,bool,str]]:
    heartbeat=heartbeat_rows[0] if heartbeat_rows else None
    heartbeat_age=_age_seconds(heartbeat.get("heartbeat_at") if heartbeat else None)
    safety_age=min((_age_seconds(row.get("event_ts")) or float("inf") for row in safety_rows),default=float("inf"))
    return[
        ("process_liveness",runtime_health.get("status")=="ok",str(runtime_health)),
        ("worker_readiness",runtime_ready.get("status")=="ready",str(runtime_ready)),
        ("heartbeat_present",heartbeat is not None,"none" if heartbeat is None else heartbeat.get("worker_id","unknown")),
        ("heartbeat_fresh",heartbeat_age is not None and heartbeat_age<=MAX_HEARTBEAT_AGE_SECONDS,"none" if heartbeat_age is None else f"{heartbeat_age:.1f}s"),
        ("runtime_healthy",heartbeat is not None and heartbeat.get("status")=="HEALTHY","none" if heartbeat is None else str(heartbeat.get("status"))),
        ("market_safety_present",bool(safety_rows),f"{len(safety_rows)} rows"),
        ("market_safety_fresh",safety_age<=MAX_SAFETY_AGE_SECONDS,"none" if safety_age==float("inf") else f"{safety_age:.1f}s"),
    ]


def main()->int:
    runtime_url=(os.getenv("VETO_RUNTIME_URL") or "").rstrip("/")
    supabase_url=(os.getenv("VETO_SUPABASE_URL") or "").rstrip("/")
    supabase_key=os.getenv("VETO_SUPABASE_PUBLISHABLE_KEY") or ""
    if not runtime_url or not supabase_url or not supabase_key:
        print("Missing VETO_RUNTIME_URL, VETO_SUPABASE_URL or VETO_SUPABASE_PUBLISHABLE_KEY",file=sys.stderr);return 2
    headers={"apikey":supabase_key,"Authorization":f"Bearer {supabase_key}"}
    try:
        _,health=_json(f"{runtime_url}/healthz")
        _,ready=_json(f"{runtime_url}/readyz")
        _,heartbeats=_json(f"{supabase_url}/rest/v1/veto_runtime_health_latest?select=*&order=heartbeat_at.desc&limit=1",headers)
        _,safety=_json(f"{supabase_url}/rest/v1/veto_market_safety_latest?select=symbol,event_ts,safety_score,verdict,model_version&order=event_ts.desc&limit=20",headers)
        _,incidents=_json(f"{supabase_url}/rest/v1/veto_runtime_incidents_latest?select=id,occurred_at,severity,event_type&order=occurred_at.desc&limit=10",headers)
    except (urllib.error.URLError,TimeoutError,json.JSONDecodeError) as exc:
        print(f"SMOKE FAIL transport: {exc}",file=sys.stderr);return 1
    checks=evaluate(health,ready,heartbeats,safety)
    failed=False
    for name,ok,detail in checks:
        print(f"{'PASS' if ok else 'FAIL'} {name}: {detail}")
        failed=failed or not ok
    print(f"INFO recent_runtime_incidents: {len(incidents)}")
    if heartbeats:
        print(f"INFO research_champion: {heartbeats[0].get('research_champion_version')}")
        print(f"INFO active_dynamic_shadows: {heartbeats[0].get('active_dynamic_shadows')}")
    return 1 if failed else 0


if __name__=="__main__":raise SystemExit(main())
