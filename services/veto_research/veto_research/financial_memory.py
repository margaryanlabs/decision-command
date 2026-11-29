"""Prospective research hypothesis lifecycle carried in immutable Market Brief artifacts.

Not historical replay, trading advice, calibration, training, or user memory.
Only sequential observed hourly closes count; gaps invalidate path certainty.
"""
from __future__ import annotations

import math
import re

from .market import canonical, digest

VERSION = "financial-memory-v1"
STEP = 3_600_000
HORIZON = 24 * STEP
MAX_ACTIVE = 24
TERMINAL = ("CONFIRMED_CONDITION", "INVALIDATED_CONDITION", "EXPIRED_UNRESOLVED",
            "INCONCLUSIVE_GAP", "NO_DIRECTION")


def _hash(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-f0-9]{64}", value):
        raise ValueError("invalid evidence identity")
    return value


def _positive(value):
    if isinstance(value, bool) or not isinstance(value, (int,float)) or not math.isfinite(value) or value <= 0:
        raise ValueError("invalid price")
    return value


def _stamp(value, aligned=False):
    if type(value) is not int or value < 10**12 or (aligned and value % STEP):
        raise ValueError("invalid observation time")
    return value


def _receipt(brief):
    evidence = brief["evidence"]
    identity = _hash(evidence["id"])
    if digest(canonical({k:v for k,v in evidence.items() if k != "id"})) != identity:
        raise ValueError("evidence identity mismatch")
    observed = _stamp(evidence["observation_time_ms"], True)
    ingested = _stamp(evidence["ingestion_time_ms"])
    if (brief["kind"] != "VETO_MARKET_BRIEF" or brief["version"] != "market-brief-v1"
            or brief["mode"] != "RULE_BASED" or brief["decision"] != "WAIT"
            or evidence["quality"] != "VALIDATED_CLOSED_CONTIGUOUS"
            or any(evidence[k] != v for k,v in brief["context"].items())
            or not observed <= ingested < observed+2*STEP):
        raise ValueError("incompatible observation")
    return identity, observed, ingested, _positive(brief["facts"]["close"])


def _rule(value, operator):
    if not isinstance(value,dict) or set(value) != {"metric","operator","threshold"}:
        raise ValueError("invalid hypothesis rule")
    if value["metric"] != "closed_price" or value["operator"] != operator:
        raise ValueError("invalid hypothesis rule")
    return _positive(value["threshold"])


def _scenario_id(scenario):
    return digest(canonical({k:v for k,v in scenario.items() if k != "id"}))


def _scenario(brief):
    identity, observed, ingested, close = _receipt(brief)
    h = brief["hypothesis"]
    direction = h["direction"]
    if (h["kind"] != "DIRECTIONAL_CONTINUATION" or h["status"] != "UNPROVEN"
            or direction not in ("UP","DOWN","FLAT") or h["expires_ms"] != observed+HORIZON):
        raise ValueError("invalid hypothesis")
    if direction == "FLAT":
        if h["confirmation"] is not None or h["invalidation"] is not None:
            raise ValueError("flat hypothesis has rules")
        confirm, invalidate = None, None
    else:
        up = direction == "UP"
        confirm = _rule(h["confirmation"], ">" if up else "<")
        invalidate = _rule(h["invalidation"], "<" if up else ">")
        if not (invalidate <= close <= confirm if up else confirm <= close <= invalidate):
            raise ValueError("incoherent thresholds")
    scenario = {"origin_evidence_id":identity,"origin_ms":observed,"known_at_ms":ingested,
                "expires_ms":h["expires_ms"],"direction":direction,"origin_close":close,
                "confirmation":confirm,"invalidation":invalidate}
    return {**scenario,"id":_scenario_id(scenario)}


def _outcome(scenario, status, identity, observed, close):
    change=100*(close/scenario["origin_close"]-1)
    if not math.isfinite(change):
        raise ValueError("non-finite outcome return")
    return {"hypothesis_id":scenario["id"],"origin_evidence_id":scenario["origin_evidence_id"],
            "origin_ms":scenario["origin_ms"],"expires_ms":scenario["expires_ms"],
            "direction":scenario["direction"],"status":status,
            "evaluation_evidence_id":identity,"evaluated_ms":observed,
            "observed_close":close,"return_pct":change}


def validate_checkpoint(brief):
    memory=brief.get("financial_memory")
    if memory is None:
        return
    from .memory_checkpoint import validate
    fresh=_scenario(brief)
    flat=(_outcome(fresh,"NO_DIRECTION",fresh["origin_evidence_id"],fresh["origin_ms"],fresh["origin_close"])
          if fresh["direction"]=="FLAT" else None)
    validate(memory,fresh=fresh,flat_outcome=flat,context=brief["context"],
             terminal=TERMINAL,step=STEP,max_active=MAX_ACTIVE)


def advance(current, previous, *, previous_available_ms=None):
    """Carry all unresolved scenarios forward. Only the first observed condition wins."""
    identity, observed, ingested, close = _receipt(current)
    fresh = _scenario(current)
    active, resolved = [], []
    coverage_start = observed
    gap_hours = 0
    prior_memory = None
    if previous is not None:
        old_id, old, old_ingested, _ = _receipt(previous)
        if previous["context"] != current["context"] or old >= observed:
            raise ValueError("memory context or chronology mismatch")
        if previous_available_ms is not None:
            _stamp(previous_available_ms)
            if not old_ingested <= previous_available_ms <= ingested:
                raise ValueError("prior completion outside observation chronology")
        prior_memory = previous.get("financial_memory")
        gap_hours = (observed-old)//STEP-1
        if prior_memory is not None:
            validate_checkpoint(previous)
            if (prior_memory["version"] != VERSION or prior_memory["current_evidence_id"] != old_id
                    or prior_memory["observation_ms"] != old or prior_memory["context"] != current["context"]):
                raise ValueError("memory lineage mismatch")
            coverage_start = _stamp(prior_memory["coverage_start_ms"], True)
            candidates = prior_memory["active"]
            if not isinstance(candidates,list) or len(candidates)>MAX_ACTIVE or coverage_start>old:
                raise ValueError("invalid active memory")
            seen = set()
            for s in candidates:
                if s["id"] != _scenario_id(s) or s["id"] in seen:
                    raise ValueError("invalid or duplicate hypothesis identity")
                seen.add(s["id"])
                _hash(s["origin_evidence_id"])
                origin = _stamp(s["origin_ms"],True)
                known = _stamp(s["known_at_ms"])
                if not coverage_start<=origin<=old or not origin<=known<origin+2*STEP:
                    raise ValueError("invalid hypothesis chronology")
                if s["expires_ms"] != origin+HORIZON or s["expires_ms"]<=old:
                    raise ValueError("expired active hypothesis")
                direction=s["direction"]
                if direction not in ("UP","DOWN"):
                    raise ValueError("invalid active direction")
                up=direction=="UP"
                origin_close=_positive(s["origin_close"])
                confirmation=_positive(s["confirmation"])
                invalidation=_positive(s["invalidation"])
                if not (invalidation<=origin_close<=confirmation if up else confirmation<=origin_close<=invalidation):
                    raise ValueError("invalid active thresholds")
                # Missing hourly close or a close that precedes hypothesis publication
                # means first-hit ordering is unobservable. Do not infer an outcome.
                if (gap_hours or observed<=known or observed>s["expires_ms"]
                        or (previous_available_ms is not None and observed<=previous_available_ms)):
                    status="INCONCLUSIVE_GAP"
                elif (close>confirmation if up else close<confirmation):
                    status="CONFIRMED_CONDITION"
                elif (close<invalidation if up else close>invalidation):
                    status="INVALIDATED_CONDITION"
                elif observed==s["expires_ms"]:
                    status="EXPIRED_UNRESOLVED"
                else:
                    active.append(s)
                    continue
                resolved.append(_outcome(s,status,identity,observed,close))
    if fresh["direction"]=="FLAT":
        resolved.append(_outcome(fresh,"NO_DIRECTION",identity,observed,close))
    else:
        active.append(fresh)
    if len(active)>MAX_ACTIVE:
        raise ValueError("active memory exceeds fixed horizon")
    # No cumulative success claim; each receipt contains only terminal events
    # emitted on this observation, so downstream aggregation can deduplicate.
    return {"version":VERSION,"context":current["context"],"current_evidence_id":identity,
            "observation_ms":observed,"coverage_start_ms":coverage_start,
            "previous_memory_evidence_id":previous["evidence"]["id"] if prior_memory is not None else None,
            "missing_hourly_observations":gap_hours,"previous_completion_ms":previous_available_ms,
            "active":active,"resolved_now":resolved,
            "counts_now":{status:sum(r["status"]==status for r in resolved) for status in TERMINAL},
            "limitations":["hourly close only, not intrabar path or executable price",
                           "condition confirmation is not proof of predictive skill",
                           "no retrospective hypotheses before memory activation"]}
