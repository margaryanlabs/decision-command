"""Realized volatility and companion returns from one verified spot observation."""
from datetime import UTC, datetime
import re
from typing import NamedTuple

from . import regime
from .market import close_return_pct
from .market_brief import SYMBOLS, STEP

_ASSETS = {alias: symbol for symbol in SYMBOLS for alias in (symbol.casefold(), symbol[:-4].casefold())}
_ASSET = r"[a-z][a-z0-9./-]{0,19}"
_EN_METHOD = "realized|historical|annualized|implied"
_RU_METHOD = "реализованн(?:ая|ую)|историческ(?:ая|ую)|годов(?:ая|ую)|подразумеваем(?:ая|ую)"
_VOLATILITY = rf"(?:(?:{_EN_METHOD}|{_RU_METHOD})\s+)?(?:volatility|волатильность)"
_RETURN = r"(?:returns?|доходность)"
_JOINT = re.compile(
    rf"\b(?:{_RETURN}\s+(?:and|и)\s+(?P<last>{_VOLATILITY})"
    rf"|(?P<first>{_VOLATILITY})\s+(?:and|и)\s+{_RETURN})\b",
    re.IGNORECASE,
)
_LEVEL = re.compile(
    r"(?:(?P<prompt>show(?: me)?|what (?:is|was|were)|покажи(?:те)?|какая|какими были)\s+)?(?:the\s+)?"
    rf"(?:(?P<method>{_EN_METHOD}|{_RU_METHOD})\s+)?(?:volatility|волатильность)\b"
    rf"(?:\s+(?:(?:of|for)\s+)?(?P<asset>{_ASSET}))?"
    r"(?:\s+(?:over|for|за)\s+(?:(?:the last|last|последние)\s+)?"
    r"(?P<hours>[0-9]{1,4})\s*(?:h|hours?|ч|час(?:а|ов)?))?",
    re.IGNORECASE,
)
_CHANGE = re.compile(
    rf"how (?:has|have|did) (?:the )?(?:(?!(?:{_EN_METHOD})\b)(?P<asset_before>{_ASSET}) )?"
    rf"(?:(?P<method_en>{_EN_METHOD}) )?volatility change(?:d)?"
    rf"|(?:как изменил(?:ась|ись) (?:(?P<method_ru>{_RU_METHOD}) )?волатильность"
    rf"|изменение волатильности|volatility change)"
    rf"(?:\s+(?:for\s+)?(?P<asset>{_ASSET}))?",
    re.IGNORECASE,
)


class Request(NamedTuple):
    compare: bool = False
    reason: str | None = None
    with_return: bool = False


def request(question, selected_symbol):
    text = question.strip().rstrip(".!?").strip()
    joint = _JOINT.search(text)
    with_return = joint is not None
    if joint:
        volatility = joint["first"] or joint["last"]
        text = text[:joint.start()] + volatility + text[joint.end():]
    change = _CHANGE.fullmatch(text)
    match = change or _LEVEL.fullmatch(text)
    if not match:
        if joint and (_LEVEL.match(text) or _CHANGE.match(text)):
            return Request(reason="UNRECOGNIZED_SCOPE", with_return=True)
        return None
    fields = match.groupdict()
    method = fields.get("method") or fields.get("method_en") or fields.get("method_ru")
    hours = fields.get("hours")
    asset = fields.get("asset") or fields.get("asset_before")
    if (fields.get("prompt") or "").casefold() == "what is" and not any((method, hours, asset, joint)):
        return None
    if method and method.casefold() in {"annualized", "implied", "годовая", "годовую",
                                        "подразумеваемая", "подразумеваемую"}:
        return Request(reason="UNSUPPORTED_METHOD", with_return=with_return)
    if hours and int(hours) != 24:
        return Request(reason="UNSUPPORTED_WINDOW", with_return=with_return)
    if asset and asset.casefold() in {"regime", "режим"} and not joint:
        return None
    if asset and selected_symbol is not None and _ASSETS.get(asset.casefold()) != selected_symbol:
        return Request(reason="INSTRUMENT_MISMATCH", with_return=with_return)
    return Request(compare=change is not None, with_return=with_return)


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
    payload = {
        **{key: market[key] for key in ("state", "context", "evidence_id", "artifact_id", "observed_ms",
                                        "available_ms", "decision")},
        "volatility": receipt,
    }
    if requested.with_return:
        checked = market["calculation_evidence"]
        current_return = next(window for window in checked["windows"] if window["metric"] == "return_24h_pct")
        returns = {
            "version": "spot-window-return-v1",
            "method": "SIMPLE_CLOSE_TO_CLOSE_PERCENT",
            "unit": "PERCENT",
            "raw_sha256": checked["raw_sha256"],
            "as_of_ms": cutoff,
            "recent": current_return,
        }
        if requested.compare:
            previous_start_close, previous_end_close = bars[-49][5], current_return["start_close"]
            earlier_return = close_return_pct(previous_start_close, previous_end_close)
            returns["previous"] = {
                "metric": current_return["metric"],
                "hours": current_return["hours"],
                "start_ms": end-48*STEP,
                "end_ms": current_return["start_ms"],
                "start_close": previous_start_close,
                "end_close": previous_end_close,
                "return_pct": earlier_return,
            }
            returns["change_pp"] = current_return["return_pct"]-earlier_return
        payload["returns"] = returns
    return payload


def render(data, symbol, requested, ru):
    if requested.reason == "INSTRUMENT_MISMATCH":
        return (f"Выбран {symbol}. Выберите запрошенный инструмент из BTC, ETH и SOL." if ru else
                f"{symbol} is selected. Select the requested instrument from BTC, ETH and SOL.")
    if requested.reason:
        if requested.with_return:
            return ("Укажите один инструмент из BTC, ETH и SOL и окно 24 часа. Доступны доходность по закрытиям "
                    "и реализованная волатильность." if ru else
                    "Specify one instrument from BTC, ETH and SOL and a 24-hour window. Close-to-close returns "
                    "and realized volatility are available.")
        return ("Доступна реализованная волатильность за 24 часа на основе часовых закрытий Binance.US Spot." if ru else
                "Realized volatility is available for a 24-hour window using hourly Binance.US Spot closes.")
    if "volatility" not in data:
        if requested.with_return:
            return ("Актуальные подтверждённые свечи для расчёта доходности и волатильности недоступны." if ru else
                    "Current verified candles for the return and volatility calculations are unavailable.")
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
    message += method
    if requested.with_return:
        returns = data["returns"]
        current_return = returns["recent"]["return_pct"]
        message += (f" Доходность по закрытиям за те же 24 ч: {current_return:+.6g}%." if ru else
                    f" Close-to-close return for the same 24h: {current_return:+.6g}%.")
        if "previous" in returns:
            earlier, change = returns["previous"]["return_pct"], returns["change_pp"]
            message += (f" Доходность за предыдущие 24 ч: {earlier:+.6g}%. Изменение доходности {change:+.6g} п.п." if ru else
                        f" Return for the previous 24h: {earlier:+.6g}%. Return change {change:+.6g} pp.")
    return message+f" [{data['evidence_id']}]"
