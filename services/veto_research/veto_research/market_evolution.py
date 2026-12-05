"""Compare consecutive verified observations from the same spot archive."""
from datetime import UTC, datetime
import math

from .financial_reasoning import STEP, identity

VERSION = "market-observation-comparison-v1"
UNAVAILABLE = {
    "HISTORICAL_CURRENT": ("Последний архивный снимок устарел.", "The latest archived snapshot is stale."),
    "MISSING_BASELINE": ("Предыдущее часовое закрытие недоступно.", "The previous hourly close is unavailable."),
    "UNVERIFIED_BASELINE": ("Предыдущее закрытие не прошло проверку.", "The previous hourly close could not be verified."),
}


def configured(session, actor, market, objects):
    from . import contextual_agent as agent

    def unavailable(reason):
        return {"version": VERSION, "state": "UNAVAILABLE", "reason": reason}

    if market["state"] != "OBSERVED":
        return unavailable("HISTORICAL_CURRENT")
    observed_ms = market["observed_ms"]
    symbol = market["context"]["instrument"]
    baseline_cutoff = observed_ms - 1
    try:
        with session(actor) as conn:
            row = agent.observation_index(conn, symbol, baseline_cutoff, observed_ms=observed_ms - STEP)
        if row is None:
            return unavailable("MISSING_BASELINE")
        verified = agent.verify_observation(row, symbol, baseline_cutoff, objects)
        brief = verified["brief"]
        prior = {
            "evidence_id": brief["evidence"]["id"], "artifact_id": verified["artifact_id"],
            "observed_ms": brief["evidence"]["observation_time_ms"], "available_ms": verified["available_ms"],
            "close": brief["facts"]["close"], "alignment": brief["timeframe_alignment"],
        }
        if prior["observed_ms"] != observed_ms - STEP or prior["evidence_id"] == market["evidence_id"]:
            return unavailable("UNVERIFIED_BASELINE")
    except Exception:
        return unavailable("UNVERIFIED_BASELINE")

    window = market["calculation_evidence"]["windows"][0]
    matches = prior["close"] == window["start_close"]
    return {
        "version": VERSION, "state": "COMPARED" if matches else "BASELINE_CONFLICT",
        "previous": prior, "baseline_at_current_capture": window["start_close"],
        "close_change_pct": window["return_pct"] if matches else None,
    }


def describe(market, ru=False):
    comparison = market["observation_comparison"]
    state = comparison["state"]
    if comparison["version"] != VERSION:
        raise ValueError("invalid observation comparison version")
    if state == "UNAVAILABLE":
        return UNAVAILABLE[comparison["reason"]][0 if ru else 1]

    prior = comparison["previous"]
    end = market["observed_ms"]
    window = market["calculation_evidence"]["windows"][0]
    baseline, close = window["start_close"], prior["close"]
    matches = close == baseline
    alignment = {"ALIGNED": ("согласованы", "aligned"), "CONFLICT": ("расходятся", "in conflict")}
    if (market["state"] != "OBSERVED"
            or not identity(prior["evidence_id"]) or prior["evidence_id"] == market["evidence_id"]
            or not identity(prior["artifact_id"])
            or type(prior["observed_ms"]) is not int or prior["observed_ms"] != end - STEP
            or type(prior["available_ms"]) is not int or not prior["observed_ms"] <= prior["available_ms"] < end
            or window["hours"] != 1 or window["start_ms"] != prior["observed_ms"] or window["end_ms"] != end
            or type(close) not in (int, float) or not math.isfinite(close) or close <= 0
            or comparison["baseline_at_current_capture"] != baseline
            or prior["alignment"] not in alignment or market["alignment"] not in alignment
            or state != ("COMPARED" if matches else "BASELINE_CONFLICT")
            or comparison["close_change_pct"] != (window["return_pct"] if matches else None)):
        raise ValueError("invalid observation comparison")

    at = datetime.fromtimestamp(prior["observed_ms"] / 1000, UTC).strftime("%Y-%m-%d %H:%M UTC")
    citations = f" [{prior['evidence_id']}] [{market['evidence_id']}]"
    if not matches:
        return (
            f"Архивы расходятся по закрытию {at}. Ранее {close:.8g} USDT, в новом снимке {baseline:.8g} USDT. "
            "Изменение цены между снимками не подтверждено." if ru else
            f"The archives disagree on the {at} close. The earlier archive gives {close:.8g} USDT and "
            f"the newer one gives {baseline:.8g} USDT. The price change between snapshots is unverified."
        ) + citations

    price, change = window["end_close"], window["return_pct"]
    index = 0 if ru else 1
    before, after = alignment[prior["alignment"]][index], alignment[market["alignment"]][index]
    return (
        f"С закрытия {at} цена изменилась с {close:.8g} до {price:.8g} USDT ({change:+.2f}%). "
        f"На прошлом закрытии направления 4ч и 24ч {before}, на текущем {after}." if ru else
        f"Since the {at} close, price moved from {close:.8g} to {price:.8g} USDT ({change:+.2f}%). "
        f"The 4h and 24h directions were {before} at the earlier close and {after} at the latest close."
    ) + citations
