"""Context inventory of replay-verified inputs, never independent directional votes."""
from datetime import date, datetime, UTC
import math
import os
from .financial_reasoning import identity

MACRO = {"bls_cpi": (7, 62), "ecb_fx": (2, 7), "treasury_yields": (2, 7), "sec_edgar": (30, 550)}
DAY = 86400000
STEP = 3600000


def inventory(brief, result):
    now, observed = result["as_of_ms"], result["observed_ms"]
    anchor = result["scope"]["instrument"]
    rows = []
    macro = brief.get("global_context")
    if isinstance(macro, dict) and macro.get("version") == "global-context-v1" and macro.get("causal_attribution") is False and macro.get("as_of_ms") == brief["evidence"]["ingestion_time_ms"] and isinstance(macro.get("facts"), dict):
        for name, (capture_days, period_days) in MACRO.items():
            if name == "sec_edgar" and os.getenv("VETO_SEC_SOURCE_APPROVED") != "true":
                continue
            row = macro["facts"].get(name)
            if not isinstance(row, dict) or row.get("source") != name or row.get("quality") != "VALIDATED_SOURCE_SCHEMA" or not identity(row.get("evidence_id")):
                continue
            captured, period = row.get("captured_ms"), row.get("observation_period")
            if type(captured) is not int or captured != row.get("available_at_ms") or not 0 <= macro["as_of_ms"]-captured <= now-captured <= capture_days*DAY or not isinstance(period, str):
                continue
            try:
                day = date.fromisoformat(period+"-01" if len(period)==7 else period)
                age = (datetime.fromtimestamp(now/1000, UTC).date()-day).days
            except (ValueError, OverflowError, OSError):
                continue
            if 0 <= age <= period_days:
                rows.append({"kind":"MACRO","source":name,"evidence_id":row["evidence_id"],"period":period,"available_ms":captured})
    cross = brief.get("cross_market_context")
    if isinstance(cross, dict) and cross.get("version") == "cross-market-v1" and cross.get("anchor") == anchor and cross.get("observed_ms") == observed and cross.get("venue") == "binance_us" and cross.get("market_type") == "spot" and cross.get("quote") == "USDT" and cross.get("timeframe") == "1h" and cross.get("decision") == "WAIT" and cross.get("causal_attribution") is False and cross.get("used_for_hypothesis") is False and cross.get("grants_execution_authority") is False:
        cutoff, pairs = cross.get("as_of_ms"), cross.get("pairs")
        if type(cutoff) is int and observed <= cutoff <= now and isinstance(pairs, list) and len(pairs) <= 2:
            seen = set()
            for pair in pairs:
                if not isinstance(pair, dict):
                    continue
                peer, lid, rid = pair.get("right"), pair.get("left_evidence_id"), pair.get("right_evidence_id")
                la, ra = pair.get("left_available_ms"), pair.get("right_available_ms")
                if pair.get("left") != anchor or peer not in ("BTCUSDT", "ETHUSDT", "SOLUSDT") or peer == anchor or peer in seen or not identity(lid) or not identity(rid) or lid == rid or any(type(t) is not int or not observed <= t <= cutoff for t in (la, ra)):
                    continue
                windows = pair.get("windows")
                if not isinstance(windows, list) or len(windows) != 2:
                    continue
                w = next((v for v in windows if isinstance(v, dict) and v.get("hours") == 24), None)
                if w is None or w.get("samples") != 24 or w.get("start_ms") != observed-24*STEP or w.get("end_ms") != observed:
                    continue
                corr, rel = w.get("correlation"), w.get("relative_return_pp")
                if (corr is not None and (type(corr) not in (float,int) or not math.isfinite(corr) or abs(corr)>1)) or type(rel) not in (float,int) or not math.isfinite(rel):
                    continue
                seen.add(peer)
                rows.append({"kind":"CROSS_MARKET","source":peer,"evidence_id":rid,"anchor_evidence_id":lid,"available_ms":max(la,ra),"correlation_24h":corr,"relative_return_pp_24h":rel})
    return rows


def admit_cross_market(context, reasoning, anchor_available_ms):
    """Admit only synchronized context bound to the exact verified anchor receipt."""
    if (not isinstance(context, dict) or context.get("as_of_ms") != reasoning["as_of_ms"]
            or context.get("anchor") != reasoning["scope"]["instrument"]
            or context.get("observed_ms") != reasoning["observed_ms"]
            or not identity(reasoning["evidence_id"])
            or type(anchor_available_ms) is not int
            or not reasoning["observed_ms"] <= anchor_available_ms <= reasoning["as_of_ms"]):
        return []
    pairs = context.get("pairs")
    if not isinstance(pairs, list) or not 1 <= len(pairs) <= 2:
        return []
    if any(not isinstance(p,dict) or p.get("left_evidence_id") != reasoning["evidence_id"]
           or p.get("left_available_ms") != anchor_available_ms for p in pairs):
        return []
    # Reuse the existing scope/time/window validation. Do not promote correlations
    # or relative returns to independent votes on the anchor's direction.
    rows = inventory({"cross_market_context":context}, reasoning)
    return rows if len(rows) == len(pairs) else []


def render_cross_market(reasoning, ru=False):
    rows = reasoning["supplemental_context"]
    if not isinstance(rows,list) or len(rows)>2:
        raise ValueError("invalid cross-market inventory")
    if not rows:
        return ["Синхронные межрыночные доказательства недоступны." if ru else
                "Synchronized cross-market evidence unavailable."]
    lines = []
    seen = set()
    for row in rows:
        peer, eid, anchor = row["source"],row["evidence_id"],row["anchor_evidence_id"]
        corr, relative = row["correlation_24h"],row["relative_return_pp_24h"]
        if (row["kind"] != "CROSS_MARKET" or peer not in ("BTCUSDT","ETHUSDT","SOLUSDT")
                or peer == reasoning["scope"]["instrument"] or peer in seen
                or not identity(eid) or anchor != reasoning["evidence_id"] or eid == anchor
                or type(row["available_ms"]) is not int
                or not reasoning["observed_ms"] <= row["available_ms"] <= reasoning["as_of_ms"]
                or (corr is not None and (type(corr) not in (float,int) or not math.isfinite(corr) or abs(corr)>1))
                or type(relative) not in (float,int) or not math.isfinite(relative)):
            raise ValueError("invalid cross-market render evidence")
        seen.add(peer)
        correlation = ("не определена" if ru else "undefined") if corr is None else f"{corr:+.3f}"
        label = ("корреляция 24 часовых доходностей" if ru else "24 hourly-return correlation")
        delta = ("разница доходности за 24ч, базовый актив минус сравниваемый" if ru else "24h return difference, anchor minus peer")
        lines.append(f"{peer} · Binance.US Spot · {label}: {correlation}; {delta}: {relative:+.3f} {'п.п.' if ru else 'pp'} [{anchor}] [{eid}].")
    lines.append("Описательная связь, не причинность, прогноз или независимое подтверждение направления." if ru else
                 "Descriptive relationship, not causality, a forecast, or independent directional confirmation.")
    return lines
