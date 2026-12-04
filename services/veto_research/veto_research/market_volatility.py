"""Focused research answers over the existing verified spot volatility calculation."""
from datetime import UTC, datetime
import re
from typing import NamedTuple

from . import regime
from .market_brief import SYMBOLS, STEP

_ASSETS = {alias: symbol for symbol in SYMBOLS for alias in (symbol.casefold(), symbol[:-4].casefold())}
_ASSET = r"[a-z][a-z0-9./-]{0,19}"
_LEVEL = re.compile(
    r"(?:(?P<prompt>show(?: me)?|what (?:is|was)|покажи(?:те)?|какая)\s+)?(?:the\s+)?"
    r"(?:(?P<method>realized|historical|annualized|implied|реализованная|историческая|"
    r"годовая|подразумеваемая)\s+)?(?:volatility|волатильность)"
    rf"(?:\s+(?:(?:of|for)\s+)?(?P<asset>{_ASSET}))?"
    r"(?:\s+(?:over|for|за)\s+(?:(?:the last|last|последние)\s+)?"
    r"(?P<hours>[0-9]{1,4})\s*(?:h|hours?|ч|час(?:а|ов)?))?",
    re.IGNORECASE,
)
_CHANGE = re.compile(
    rf"how (?:has|did) (?:the )?(?:(?!realized\b)(?P<asset_before>{_ASSET}) )?(?:realized )?volatility change(?:d)?"
    rf"|(?:как изменилась (?:реализованная )?волатильность|изменение волатильности|volatility change)"
    rf"(?:\s+(?:for\s+)?(?P<asset>{_ASSET}))?",
    re.IGNORECASE,
)


class Request(NamedTuple):
    compare: bool = False
    reason: str | None = None


def request(question, selected_symbol):
    text = question.strip().rstrip(".!?").strip()
    change = _CHANGE.fullmatch(text)
    match = change or _LEVEL.fullmatch(text)
    if not match:
        return None
    fields = match.groupdict()
    method = fields.get("method")
    hours = fields.get("hours")
    asset = fields.get("asset") or fields.get("asset_before")
    if (fields.get("prompt") or "").casefold() == "what is" and not any((method, hours, asset)):
        return None
    if method and method.casefold() in {"annualized", "implied", "годовая", "подразумеваемая"}:
        return Request(reason="UNSUPPORTED_METHOD")
    if hours and int(hours) != 24:
        return Request(reason="UNSUPPORTED_WINDOW")
    if asset and asset.casefold() in {"regime", "режим"}:
        return None
    if asset and selected_symbol is not None and _ASSETS.get(asset.casefold()) != selected_symbol:
        return Request(reason="INSTRUMENT_MISMATCH")
    return Request(compare=change is not None)


def project(market, requested, cutoff):
    if market["state"] != "OBSERVED" or "calculation_evidence" not in market:
        return {"state": "UNAVAILABLE"}
    bars = [(start, start+STEP, *values) for start, *values in market["candles"]["bars"]]
    values = regime.evaluate(bars, market["evidence_id"])
    end = market["observed_ms"]
    recent = values["current_hourly_vol_pct"]
    if values["observed_ms"] != end or recent != market["facts"]["realized_hourly_log_volatility_24h_pct"]:
        raise ValueError("volatility does not match closed candles")
    recent_window = {"start_ms": end-24*STEP, "end_ms": end, "samples": 24, "volatility_pct": recent}
    receipt = {
        "version": "spot-volatility-v1",
        "method": "SAMPLE_STDEV_HOURLY_LOG_RETURNS",
        "unit": "PERCENT",
        "annualized": False,
        "as_of_ms": cutoff,
        "raw_sha256": market["calculation_evidence"]["raw_sha256"],
        "recent": recent_window,
    }
    if requested.compare:
        previous = values["previous_hourly_vol_pct"]
        receipt["previous"] = {
            "start_ms": end-48*STEP, "end_ms": end-24*STEP, "samples": 24, "volatility_pct": previous,
        }
        receipt["change_pp"] = recent-previous
    return {
        **{key: market[key] for key in ("state", "context", "evidence_id", "artifact_id", "observed_ms",
                                        "available_ms", "decision")},
        "volatility": receipt,
    }


def render(data, symbol, requested, ru):
    if requested.reason == "INSTRUMENT_MISMATCH":
        return (f"Выбран {symbol}. Выберите запрошенный инструмент из BTC, ETH и SOL." if ru else
                f"{symbol} is selected. Select the requested instrument from BTC, ETH and SOL.")
    if requested.reason:
        return ("Доступна реализованная волатильность за 24 часа на основе часовых закрытий Binance.US Spot." if ru else
                "Realized volatility is available for a 24-hour window using hourly Binance.US Spot closes.")
    if "volatility" not in data:
        return ("Актуальные подтверждённые часовые свечи для расчёта волатильности недоступны." if ru else
                "Current verified hourly candles for the volatility calculation are unavailable.")
    result = data["volatility"]
    recent = result["recent"]
    end = datetime.fromtimestamp(recent["end_ms"]/1000, UTC).strftime("%Y-%m-%d %H:%M UTC")
    current = recent["volatility_pct"]
    message = (
        f"{symbol} · Binance.US Spot · Реализованная волатильность за 24 ч до {end}: {current:.6g}%."
        if ru else
        f"{symbol} · Binance.US Spot · Realized volatility over the 24h through {end}: {current:.6g}%."
    )
    if "previous" in result:
        previous, change = result["previous"]["volatility_pct"], result["change_pp"]
        message += (f" Предыдущие 24 ч: {previous:.6g}%. Изменение {change:+.6g} п.п." if ru else
                    f" Previous 24h: {previous:.6g}%. Change {change:+.6g} pp.")
    method = (" Выборочное стандартное отклонение 24 часовых лог-доходностей, без годового пересчёта." if ru else
              " Sample standard deviation of 24 hourly log returns, without annualization.")
    return message+method+f" [{data['evidence_id']}]"
