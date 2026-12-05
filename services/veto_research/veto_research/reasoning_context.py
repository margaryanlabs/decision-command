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
    rows.extend(_cross_inventory(brief.get("cross_market_context"), result))
    return rows


def _finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def _cross_inventory(cross, result, *, anchor_return_pct=None, anchor_raw_sha256=None):
    """Validate both synchronized windows; refuse conflicting batches as a unit."""
    now, observed, anchor = result["as_of_ms"], result["observed_ms"], result["scope"]["instrument"]
    symbols = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
    if (not isinstance(cross, dict) or anchor not in symbols
            or cross.get("version") != "cross-market-v1"
            or cross.get("anchor") != anchor or cross.get("observed_ms") != observed
            or cross.get("venue") != "binance_us" or cross.get("market_type") != "spot"
            or cross.get("quote") != "USDT" or cross.get("timeframe") != "1h"
            or cross.get("decision") != "WAIT" or cross.get("causal_attribution") is not False
            or cross.get("used_for_hypothesis") is not False
            or cross.get("grants_execution_authority") is not False):
        return []
    cutoff, pairs, missing = cross.get("as_of_ms"), cross.get("pairs"), cross.get("missing")
    if (any(type(t) is not int for t in (observed, cutoff, now))
            or observed % STEP or not observed <= cutoff <= now < observed + 2*STEP
            or not isinstance(pairs, list) or len(pairs) > 2 or not isinstance(missing, dict)):
        return []
    expected = "READY" if len(pairs) == 2 else "PARTIAL" if pairs else "UNAVAILABLE"
    if cross.get("status") != expected:
        return []
    seen, peer_ids, rows = set(), set(), []
    common = None
    common_returns = None
    for pair in pairs:
        if not isinstance(pair, dict):
            return []
        peer, lid, rid = pair.get("right"), pair.get("left_evidence_id"), pair.get("right_evidence_id")
        la, ra = pair.get("left_available_ms"), pair.get("right_available_ms")
        if (pair.get("left") != anchor or peer not in symbols or peer == anchor or peer in seen
                or not identity(lid) or not identity(rid) or lid == rid or rid in peer_ids
                or any(type(t) is not int or not observed <= t <= cutoff for t in (la, ra))
                or (common is not None and common != (lid, la))):
            return []
        common = (lid, la)
        windows = pair.get("windows")
        if not isinstance(windows, list) or len(windows) != 2:
            return []
        verified = {}
        for hours in (24, 48):
            matches = [w for w in windows if isinstance(w, dict) and w.get("hours") == hours]
            if len(matches) != 1:
                return []
            w = matches[0]
            left, right, rel, corr, agree = (w.get(k) for k in ("left_return_pct", "right_return_pct",
                "relative_return_pp", "correlation", "direction_agreement"))
            if (type(w.get("hours")) is not int or type(w.get("samples")) is not int
                    or w["samples"] != hours or w.get("start_ms") != observed-hours*STEP
                    or w.get("end_ms") != observed or not all(_finite(v) for v in (left,right,rel,agree))
                    or left <= -100 or right <= -100
                    or not math.isclose(rel, left-right, rel_tol=1e-9, abs_tol=1e-9)
                    or (corr is not None and (not _finite(corr) or abs(corr) > 1))
                    or not 0 <= agree <= 1 or abs(agree*hours-round(agree*hours)) > 1e-8):
                return []
            verified[hours] = w
        returns = tuple(verified[h]["left_return_pct"] for h in (24,48))
        if anchor_return_pct is not None and returns[0] != anchor_return_pct:
            return []
        if common_returns is not None and returns != common_returns:
            return []
        common_returns = returns
        facts = result.get("facts")
        if isinstance(facts, dict) and facts.get("direction_24h") in ("UP","DOWN","FLAT"):
            direction = "UP" if returns[0]>0 else "DOWN" if returns[0]<0 else "FLAT"
            if direction != facts["direction_24h"]:
                return []
        seen.add(peer)
        peer_ids.add(rid)
        w = verified[24]
        row = {"kind":"CROSS_MARKET","source":peer,"evidence_id":rid,"anchor_evidence_id":lid,
               "available_ms":max(la,ra),"correlation_24h":w["correlation"],
               "relative_return_pp_24h":w["relative_return_pp"]}
        raw = pair.get("raw_sha256")
        if raw is not None or anchor_raw_sha256 is not None:
            if (not isinstance(raw,dict) or not identity(raw.get("anchor")) or not identity(raw.get("peer"))
                    or (anchor_raw_sha256 is not None and raw["anchor"] != anchor_raw_sha256)):
                return []
            fields = ("hours","samples","start_ms","end_ms","left_return_pct","right_return_pct",
                      "relative_return_pp","correlation","direction_agreement")
            row["calculation_evidence"] = {
                "version":"cross-market-calculation-v1",
                "correlation_method":"PEARSON_HOURLY_LOG_RETURNS",
                "window_return_method":"SIMPLE_CLOSE_TO_CLOSE_PERCENT",
                "anchor_raw_sha256":raw["anchor"],"peer_raw_sha256":raw["peer"],
                "anchor_available_ms":la,"peer_available_ms":ra,
                "windows":[{key:window[key] for key in fields} for window in verified.values()],
            }
        rows.append(row)
    if set(missing) != set(symbols)-{anchor}-seen or any(v!="NO_SYNCHRONIZED_EVIDENCE" for v in missing.values()):
        return []
    return rows


def admit_cross_market(context, reasoning, anchor_available_ms, *, anchor_return_pct=None, anchor_raw_sha256=None):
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
    rows = _cross_inventory(context, reasoning, anchor_return_pct=anchor_return_pct,
                            anchor_raw_sha256=anchor_raw_sha256)
    return rows if len(rows) == len(pairs) else []


def project_pair_comparison(payload, request):
    """Select one window from the existing replay-verified comparison."""
    metric, peer, hours, _ = request
    reasoning = payload.get("reasoning", {})
    for row in reasoning.get("supplemental_context", []):
        if row["source"] != peer or "calculation_evidence" not in row:
            continue
        receipt = row["calculation_evidence"]
        window = next(w for w in receipt["windows"] if w["hours"] == hours)
        comparison = {
            "peer": peer,
            "peer_evidence_id": row["evidence_id"],
            "as_of_ms": reasoning["as_of_ms"],
            "causal_attribution": False,
        }
        if metric == "relative_performance":
            gap = window["relative_return_pp"]
            higher_return = None
            if gap != 0:
                higher_return = payload["context"]["instrument"] if gap > 0 else peer
            comparison.update(
                version="native-relative-performance-v1",
                state="TIED" if gap == 0 else "COMPARED",
                higher_return_instrument=higher_return,
                calculation_evidence={
                    **{key: value for key, value in receipt.items() if key not in ("correlation_method", "windows")},
                    "version": "relative-return-calculation-v1",
                    "windows": [
                        {key: value for key, value in window.items() if key not in ("correlation", "direction_agreement")}
                    ],
                },
            )
        else:
            comparison.update(
                version="native-correlation-v1",
                state="UNDEFINED_LOW_VARIANCE" if window["correlation"] is None else "COMPUTED",
                calculation_evidence={**receipt, "windows": [window]},
            )
        return {
            **{key: payload[key] for key in ("state", "context", "evidence_id", "artifact_id",
                                            "observed_ms", "available_ms", "decision", "risk_authority")},
            metric: comparison,
        }
    return {"state": "UNAVAILABLE"}


def render_pair_comparison(payload, anchor, request, ru):
    metric, peer, hours, reason = request
    if reason == "ANCHOR_MISMATCH":
        return (f"Выбран {anchor}. Выберите один из активов запрошенной пары." if ru else
                f"{anchor} is selected. Select one of the instruments in the requested pair.")
    if reason:
        return ("Укажите пару из BTC, ETH и SOL и период 24 или 48 часов." if ru else
                "Specify a pair from BTC, ETH and SOL and a 24- or 48-hour window.")
    if metric not in payload:
        return (f"{anchor} / {peer} · {hours} ч. Проверенные свечи с общим временем закрытия недоступны." if ru else
                f"{anchor} / {peer} · {hours}h. Verified candles with a common close time are unavailable.")
    comparison = payload[metric]
    [window] = comparison["calculation_evidence"]["windows"]
    citations = f"[{payload['evidence_id']}] [{comparison['peer_evidence_id']}]."
    if metric == "relative_performance":
        end = datetime.fromtimestamp(window["end_ms"]/1000, UTC).strftime("%Y-%m-%d %H:%M UTC")
        returns = f"{anchor} {window['left_return_pct']:+.3f}%, {peer} {window['right_return_pct']:+.3f}%"
        winner = comparison["higher_return_instrument"]
        gap = abs(window["relative_return_pp"])
        displayed_gap = f"{gap:.3f}" if gap >= 0.0005 else "<0.001"
        if winner is None:
            ranking = "Доходность одинакова, разница 0 п.п." if ru else "Returns were equal, a gap of 0 pp."
        else:
            ranking = (f"{winner} показал более высокую доходность с разницей {displayed_gap} п.п." if ru else
                       f"{winner} had the higher return, by {displayed_gap} percentage points.")
        period = f"Доходность по закрытиям за {hours} ч до {end}" if ru else f"{hours}h close-to-close returns through {end}"
        return f"Binance.US Spot · {period}. {returns}. {ranking} {citations}"
    value = window["correlation"]
    if value is None:
        statistic = ("не определена из-за слишком низкой дисперсии" if ru else
                     "undefined because return variance is too low")
    else:
        statistic = f"{value:+.3f}"
    detail = (f"Корреляция Пирсона по {hours} часовым лог-доходностям: {statistic}." if ru else
              f"Pearson correlation across {hours} hourly log returns: {statistic}.")
    return (f"{anchor} / {peer} · Binance.US Spot · {detail} "
            f"{citations} "
            + ("Причинная связь не установлена." if ru else "No causal attribution established."))


def render_cross_market(reasoning, ru=False):
    rows = reasoning["supplemental_context"]
    if not isinstance(rows,list) or len(rows)>2:
        raise ValueError("invalid cross-market inventory")
    if not rows:
        return ["Синхронные межрыночные доказательства недоступны." if ru else
                "Synchronized cross-market evidence unavailable."]
    lines = []
    seen, peer_ids = set(), set()
    for row in rows:
        peer, eid, anchor = row["source"],row["evidence_id"],row["anchor_evidence_id"]
        corr, relative = row["correlation_24h"],row["relative_return_pp_24h"]
        if (row["kind"] != "CROSS_MARKET" or peer not in ("BTCUSDT","ETHUSDT","SOLUSDT")
                or peer == reasoning["scope"]["instrument"] or peer in seen
                or not identity(eid) or anchor != reasoning["evidence_id"] or eid == anchor or eid in peer_ids
                or type(row["available_ms"]) is not int
                or not reasoning["observed_ms"] <= row["available_ms"] <= reasoning["as_of_ms"]
                or (corr is not None and (type(corr) not in (float,int) or not math.isfinite(corr) or abs(corr)>1))
                or type(relative) not in (float,int) or not math.isfinite(relative)):
            raise ValueError("invalid cross-market render evidence")
        seen.add(peer)
        peer_ids.add(eid)
        correlation = ("не определена" if ru else "undefined") if corr is None else f"{corr:+.3f}"
        label = ("корреляция 24 часовых доходностей" if ru else "24 hourly-return correlation")
        delta = ("разница доходности за 24ч, базовый актив минус сравниваемый" if ru else "24h return difference, anchor minus peer")
        lines.append(f"{peer} · Binance.US Spot · {label}: {correlation}; {delta}: {relative:+.3f} {'п.п.' if ru else 'pp'} [{anchor}] [{eid}].")
    lines.append("Описательная связь, не причинность, прогноз или независимое подтверждение направления." if ru else
                 "Descriptive relationship, not causality, a forecast, or independent directional confirmation.")
    return lines
