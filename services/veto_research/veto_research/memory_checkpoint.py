"""Structural integrity of a DB-pinned financial-memory checkpoint.

This does not replay older observations or independently authenticate a database.
"""
from __future__ import annotations

import hashlib
import json
import math
import re


def _require(ok):
    if not ok:
        raise ValueError("invalid financial memory checkpoint")


def _hash(x):
    return isinstance(x,str) and re.fullmatch(r"[a-f0-9]{64}",x) is not None


def _hour(x,step):
    return type(x) is int and x>=10**12 and x%step==0


def _finite(x):
    return type(x) in (int,float) and math.isfinite(x)


def validate(memory,*,fresh,flat_outcome,context,terminal,step,max_active):
    """Require unique origins, exact fresh scenario and honest terminal counts."""
    _require(isinstance(memory,dict))
    observed=fresh["origin_ms"]
    identity=fresh["origin_evidence_id"]
    coverage=memory.get("coverage_start_ms")
    _require(memory.get("version")=="financial-memory-v1" and memory.get("context")==context
             and memory.get("current_evidence_id")==identity and memory.get("observation_ms")==observed
             and _hour(coverage,step) and coverage<=observed)
    gaps=memory.get("missing_hourly_observations")
    prior=memory.get("previous_memory_evidence_id")
    completion=memory.get("previous_completion_ms")
    _require(type(gaps) is int and gaps>=0 and (prior is None or _hash(prior))
             and (completion is None or type(completion) is int and 10**12<=completion<=fresh["known_at_ms"]))
    if prior is None:
        _require(coverage==observed)
    else:
        _require(prior!=identity and coverage<observed and gaps<(observed-coverage)//step)
    disrupted=bool(gaps) or (completion is not None and completion>=observed)
    active,resolved=memory.get("active"),memory.get("resolved_now")
    _require(isinstance(active,list) and isinstance(resolved,list)
             and len(active)<=max_active and len(active)+len(resolved)<=max_active+1)
    seen_hours,seen_ids,seen_evidence=set(),set(),set()
    counts={status:0 for status in terminal}
    current=[]
    for rows,is_active in ((active,True),(resolved,False)):
        for row in rows:
            _require(isinstance(row,dict))
            origin=row.get("origin_ms")
            scenario_id=row.get("id" if is_active else "hypothesis_id")
            origin_evidence=row.get("origin_evidence_id")
            _require(_hour(origin,step) and coverage<=origin<=observed and _hash(scenario_id)
                     and _hash(origin_evidence) and origin_evidence not in seen_evidence
                     and origin not in seen_hours and scenario_id not in seen_ids
                     and row.get("expires_ms")==origin+max_active*step)
            seen_hours.add(origin)
            seen_ids.add(scenario_id)
            seen_evidence.add(origin_evidence)
            if origin<observed:
                _require(prior is not None and origin_evidence!=identity
                         and origin<=observed-(gaps+1)*step)
            if origin==observed:
                current.append((is_active,row))
            if is_active:
                _require(row.get("direction") in ("UP","DOWN") and row["expires_ms"]>observed
                         and all(_finite(row.get(k)) and row[k]>0 for k in ("origin_close","confirmation","invalidation")))
                known=row.get("known_at_ms")
                _require(type(known) is int and origin<=known<origin+2*step)
                up=row["direction"]=="UP"
                _require(row["invalidation"]<=row["origin_close"]<=row["confirmation"] if up else
                         row["confirmation"]<=row["origin_close"]<=row["invalidation"])
                payload={k:v for k,v in row.items() if k!="id"}
                _require(scenario_id==hashlib.sha256(json.dumps(payload,sort_keys=True,ensure_ascii=False,
                         separators=(",",":"),allow_nan=False).encode()).hexdigest())
                if origin<observed:
                    _require(not disrupted and known<observed)
            else:
                status=row.get("status")
                _require(isinstance(status,str) and status in counts and row.get("evaluation_evidence_id")==identity
                         and row.get("evaluated_ms")==observed and row.get("observed_close")==fresh["origin_close"]
                         and _finite(row.get("return_pct")) and row.get("direction") in ("UP","DOWN","FLAT"))
                _require((status=="NO_DIRECTION")==(row.get("direction")=="FLAT"))
                if origin<observed:
                    _require(status!="NO_DIRECTION")
                    if disrupted:
                        _require(status=="INCONCLUSIVE_GAP")
                    if status=="EXPIRED_UNRESOLVED":
                        _require(observed==row["expires_ms"])
                    elif status in ("CONFIRMED_CONDITION","INVALIDATED_CONDITION"):
                        _require(observed<=row["expires_ms"])
                counts[status]+=1
    _require(len(current)==1)
    _require(current[0]==((False,flat_outcome) if flat_outcome is not None else (True,fresh)))
    declared=memory.get("counts_now")
    _require(isinstance(declared,dict) and set(declared)==set(counts)
             and all(type(declared[k]) is int and declared[k]==v for k,v in counts.items()))
