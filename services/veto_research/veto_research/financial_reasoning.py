"""Deterministic synthesis of internally verified observations, not a predictor."""
import math
import re

from .candle_projection import validate as validate_candles
from .market import canonical, close_return_pct

STEP = 3600000


def identity(x):
    return isinstance(x, str) and re.fullmatch(r"[a-f0-9]{64}", x) is not None


def direction(x):
    if type(x) not in (int, float):
        raise ValueError("invalid return")
    try:
        finite = math.isfinite(x)
    except OverflowError:
        finite = False
    if not finite:
        raise ValueError("invalid return")
    return "UP" if x > 0 else "DOWN" if x < 0 else "FLAT"


def optional_micro_facts(micro):
    if not isinstance(micro, dict):
        return {}
    facts = micro.get("facts")
    return facts if isinstance(facts, dict) else {}


def close_return_evidence(brief, candles):
    """Reconcile the return inputs with a server-replayed candle projection."""
    evidence, facts = brief["evidence"], brief["facts"]
    observed_ms, receipt_id = evidence["observation_time_ms"], evidence["id"]
    raw_sha256 = evidence["raw_sha256"]
    if not identity(raw_sha256):
        raise ValueError("invalid source digest")
    chart = validate_candles(candles, {
        "evidence_id": receipt_id, "observed_ms": observed_ms, "facts": facts,
    })
    if len(chart["bars"]) < 25:
        raise ValueError("insufficient close-to-close history")
    closes = {row[0] + STEP: row[4] for row in chart["bars"]}
    four_hour_end_ms = observed_ms // (4 * STEP) * (4 * STEP)
    if facts["last_complete_4h_end_ms"] != four_hour_end_ms:
        raise ValueError("invalid four-hour close boundary")
    windows = []
    for hours, end_ms, metric in (
        (1, observed_ms, "return_1h_pct"),
        (4, four_hour_end_ms, "last_complete_4h_return_pct"),
        (24, observed_ms, "return_24h_pct"),
    ):
        start_ms = end_ms - hours * STEP
        start_close, end_close = closes[start_ms], closes[end_ms]
        value = close_return_pct(start_close, end_close)
        stated = facts[metric]
        if type(stated) not in (int, float) or not math.isfinite(value) or value != stated:
            raise ValueError("return does not match closed candles")
        windows.append({
            "metric": metric, "hours": hours, "start_ms": start_ms, "end_ms": end_ms,
            "start_close": start_close, "end_close": end_close, "return_pct": value,
        })
    return {
        "version": "close-to-close-return-v1", "evidence_id": receipt_id,
        "raw_sha256": raw_sha256, "price_unit": brief["context"]["quote"],
        "formula": "100 * (end_close / start_close - 1)", "windows": windows,
    }


def validate_market_return_evidence(payload):
    """Check the public projection against its declared calculation and candles."""
    receipt = payload["calculation_evidence"]
    if not isinstance(receipt, dict):
        raise ValueError("invalid market calculation evidence")
    brief = {
        "context": payload["context"], "facts": payload["facts"],
        "evidence": {
            "id": payload["evidence_id"], "observation_time_ms": payload["observed_ms"],
            "raw_sha256": receipt.get("raw_sha256"),
        },
    }
    rebuilt = close_return_evidence(brief, payload["candles"])
    if canonical(receipt) != canonical(rebuilt):
        raise ValueError("market calculation evidence mismatch")


def synthesize(brief, as_of_ms):
    """Caller supplies replay-verified or freshly calculated base and contexts."""
    e, f, c = (brief[k] for k in ("evidence", "facts", "context"))
    observed, ingested, eid = e["observation_time_ms"], e["ingestion_time_ms"], e["id"]
    symbol = c["instrument"]
    if (brief["decision"] != "WAIT" or brief["version"] != "market-brief-v1"
            or brief["mode"] != "RULE_BASED" or not identity(eid)
            or symbol not in ("BTCUSDT", "ETHUSDT", "SOLUSDT")
            or c != {"instrument":symbol,"venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}
            or any(e.get(k) != v for k,v in c.items()) or e["quality"] != "VALIDATED_CLOSED_CONTIGUOUS"
            or any(type(t) is not int for t in (observed,ingested,as_of_ms))
            or not 10**12 <= observed <= ingested <= as_of_ms < observed+2*STEP or observed%STEP):
        raise ValueError("invalid or stale base evidence")
    d1,d4,d24 = (direction(f[k]) for k in ("return_1h_pct","last_complete_4h_return_pct","return_24h_pct"))
    if brief["timeframe_alignment"] != ("ALIGNED" if d4==d24 else "CONFLICT") or brief["hypothesis"]["direction"] != d24 or brief["hypothesis"]["status"] != "UNPROVEN":
        raise ValueError("inconsistent direction")
    facts = {"direction_1h":d1,"direction_4h":d4,"direction_24h":d24}
    conflicts = []
    if d4!=d24:
        conflicts.append("FOUR_HOUR_VS_DAILY")
    if d1!=d24:
        conflicts.append("HOURLY_VS_DAILY")
    r=brief.get("market_regime")
    if isinstance(r,dict) and r.get("version")=="closed-bar-regime-v1" and r.get("evidence_id")==eid and r.get("observed_ms")==observed and r.get("decision")=="WAIT" and r.get("grants_execution_authority") is False:
        trend=r.get("trend")
        if trend in ("TREND_UP","TREND_DOWN","RANGE_LIKE","MIXED","FLAT"):
            facts["regime"]=trend
            if (trend=="TREND_UP" and d24=="DOWN") or (trend=="TREND_DOWN" and d24=="UP"):
                conflicts.append("REGIME_VS_DAILY")
    context=[]
    # These sources have different observation clocks/markets and cannot vote on direction.
    micro=brief.get("microstructure_context")
    if isinstance(micro,dict) and micro.get("version")=="microstructure-context-v1" and micro.get("symbol")==symbol and micro.get("decision")=="WAIT" and micro.get("grants_execution_authority") is False and micro.get("used_for_hypothesis") is False:
        for source,venue,market in (("depth","binance_us","spot"),("open_interest","binance","usdm_perpetual"),("funding","binance","usdm_perpetual")):
            row=optional_micro_facts(micro).get(source)
            if isinstance(row,dict) and row.get("scope")=={"instrument":symbol,"venue":venue,"market":market,"quote":"USDT"} and row.get("source")==source and row.get("decision")=="WAIT" and row.get("grants_execution_authority") is False and identity(row.get("evidence_id")):
                captured,until=row.get("captured_ms"),row.get("valid_until_ms")
                if type(captured) is int and type(until) is int and captured<=as_of_ms<=until:
                    context.append({"source":source,"evidence_id":row["evidence_id"],"captured_ms":captured,"valid_until_ms":until})
    conclusion = "DIRECTION_CONFLICT" if conflicts else "NO_DIRECTION" if d24=="FLAT" else "DIRECTIONAL_OBSERVATION_ONLY"
    return {"version":"financial-reasoning-v1","scope":c,"evidence_id":eid,"observed_ms":observed,"as_of_ms":as_of_ms,
            "facts":facts,"contradictions":conflicts,"context_only":context,"independent_directional_sources":1,
            "alternative_scenarios":["UP_FIRST","DOWN_FIRST","NO_EXIT"],"conclusion":conclusion,
            "missing":["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"],
            "evidence_sufficiency":"DESCRIPTIVE_ONLY","probability":None,"expected_value":None,
            "decision":"WAIT","grants_execution_authority":False}


def explain_uncertainty(result, ru=False):
    """Explain verified descriptive disagreement, not a calibrated prediction."""
    f = result["facts"]
    d1, d4, d24 = (f[k] for k in ("direction_1h", "direction_4h", "direction_24h"))
    if any(d not in ("UP", "DOWN", "FLAT") for d in (d1, d4, d24)):
        raise ValueError("invalid reasoning directions")
    pairs = []
    if d4 != d24:
        pairs.append(("FOUR_HOUR_VS_DAILY", "4h", d4, d24))
    if d1 != d24:
        pairs.append(("HOURLY_VS_DAILY", "1h", d1, d24))
    trend = f.get("regime")
    if (trend == "TREND_UP" and d24 == "DOWN") or (trend == "TREND_DOWN" and d24 == "UP"):
        pairs.append(("REGIME_VS_DAILY", "Regime", trend.removeprefix("TREND_"), d24))
    expected = "DIRECTION_CONFLICT" if pairs else "NO_DIRECTION" if d24 == "FLAT" else "DIRECTIONAL_OBSERVATION_ONLY"
    if result["contradictions"] != [p[0] for p in pairs] or result["conclusion"] != expected:
        raise ValueError("inconsistent reasoning conflicts")
    lines = []
    for _, label, left, right in pairs:
        opposing = {left, right} == {"UP", "DOWN"}
        kind = ("Противоположные направления" if opposing else "Различие направления и нейтрального состояния") if ru else ("Opposing directions" if opposing else "Directional versus neutral observation")
        lines.append(f"{kind}: {label} {left} / 24h {right}.")
    if not pairs:
        lines.append("Расхождение по проверенным правилам не выявлено; это не подтверждение прогноза." if ru else
                     "No disagreement under the checked rules; this does not confirm a forecast.")
    lines.append("Неопределённость не откалибрована: нет проверенного преимущества, вероятности, оценки издержек, риск-мандата и причинного доказательства." if ru else
                 "Uncertainty is uncalibrated: validated edge, probability, execution costs, risk mandate and causal evidence are missing.")
    lines.append("Для пересмотра нужны новые закрытые наблюдения и проверка условий сценария; согласие таймфреймов не доказывает преимущество." if ru else
                 "Reassessment requires new closed observations and scenario-condition verification; timeframe agreement does not establish an edge.")
    return lines
