"""Reference EUR/USD arithmetic over the existing verified ECB observation."""
from decimal import Decimal, InvalidOperation
from fractions import Fraction
import re
from typing import NamedTuple

_VERB = r"convert|переведи(?:те)?|конвертируй(?:те)?"
_COMMAND = re.compile(rf"^(?:{_VERB})\b", re.IGNORECASE)
_CURRENCY = r"(?:u\.?s\.?\s+dollars?|доллар(?:а|ов|ах|ы|е)?\s+сша|euros?|евро|[a-z]{3})"
_REFERENCE_CURRENCY = re.compile(r"\b(?:EUR|USD|u\.?s\.?\s+dollars?|доллар(?:а|ов|ах|ы|е)?\s+сша|euros?|евро)\b", re.IGNORECASE)
_REQUEST = re.compile(
    rf"(?:(?P<verb>{_VERB}|how much is|what is|сколько(?: будет)?)\s+)?(?P<amount>.+?)\s+(?P<source>{_CURRENCY})"
    rf"\s+(?:to|into|in|в)\s+(?P<target>{_CURRENCY})\b",
    re.IGNORECASE,
)
_AMOUNT = re.compile(r"[+-]?(?:[0-9]{1,12}|[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3}){1,3})(?:[.,][0-9]{1,2})?")
_GROUPING = str.maketrans("", "", " \u00a0\u202f")
_PAIR = {"EUR", "USD"}
# Bounded recognition of common unsupported currency pairs, not a market data catalogue.
_OTHER_CURRENCY_CODES = frozenset("AED AMD AUD BRL CAD CHF CNY CZK DKK GEL GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON RUB SAR SEK SGD THB TRY TWD UAH VND ZAR BTC ETH SOL".split())


def _currency_code(value):
    token = value.casefold()
    if token in {"euro", "euros", "евро"}:
        return "EUR"
    if re.fullmatch(r"u\.?s\.?\s+dollars?|доллар(?:а|ов|ах|ы|е)?\s+сша", token):
        return "USD"
    return value.upper()


class ConversionRequest(NamedTuple):
    amount: Decimal | None = None
    source: str | None = None
    target: str | None = None
    reason: str | None = None


def request(question):
    text = question.strip().rstrip(".!?").strip()
    match = _REQUEST.match(text)
    if not match:
        if _COMMAND.match(text) and _REFERENCE_CURRENCY.search(text):
            return ConversionRequest(reason="INVALID_REQUEST")
        return None
    raw_amount = match["amount"]
    source, target = _currency_code(match["source"]), _currency_code(match["target"])
    if not re.match(r"[+-]?[0-9]", raw_amount) and not (match["verb"] and {source, target} & _PAIR):
        return None
    if not {source, target} & _PAIR and not {source, target} <= _OTHER_CURRENCY_CODES:
        return None
    if match.end() != len(text):
        return ConversionRequest(reason="INVALID_REQUEST")
    if {source, target} != _PAIR:
        return ConversionRequest(reason="UNSUPPORTED_PAIR")
    if not _AMOUNT.fullmatch(raw_amount):
        return ConversionRequest(reason="INVALID_AMOUNT")
    amount = Decimal(raw_amount.translate(_GROUPING).replace(",", "."))
    return ConversionRequest(amount if amount else Decimal("0"), source, target)


def project(macro, conversion):
    if macro.get("context_basis") != "REQUEST_SNAPSHOT":
        return macro
    rate_evidence = macro["facts"]["ecb_fx"]
    if (not isinstance(conversion, ConversionRequest) or conversion.reason is not None
            or (conversion.source, conversion.target) not in (("EUR", "USD"), ("USD", "EUR"))
            or not isinstance(conversion.amount, Decimal) or not conversion.amount.is_finite()
            or not -2 <= conversion.amount.as_tuple().exponent <= 0
            or not Decimal("-999999999999.99") <= conversion.amount <= Decimal("999999999999.99")):
        raise ValueError("invalid conversion request")
    raw_rate = rate_evidence["values"]["usd_per_eur"]
    if (not isinstance(raw_rate, str) or len(raw_rate) > 64
            or not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?(?:[Ee][+-]?[0-9]+)?", raw_rate)):
        raise ValueError("invalid ECB reference rate")
    try:
        rate = Decimal(raw_rate)
    except InvalidOperation as exc:
        raise ValueError("invalid ECB reference rate") from exc
    if not rate.is_finite() or not Decimal("0.000001") <= rate <= Decimal("1000000"):
        raise ValueError("ECB reference rate out of range")
    amount = Fraction(conversion.amount)
    quote = Fraction(rate)
    multiply = conversion.source == "EUR"
    result = amount * quote if multiply else amount / quote
    # Fraction rounds exact half-cent ties to even without intermediate rounding.
    minor = round(result * 100)
    rounded = Decimal(f"{minor}e-2")
    return {**macro, "fx_conversion": {
        "version": "ecb-reference-fx-conversion-v1",
        "source_currency": conversion.source,
        "target_currency": conversion.target,
        "input_amount": f"{conversion.amount:.2f}",
        "converted_amount": f"{rounded:.2f}",
        "rate_usd_per_eur": format(rate, "f"),
        "operation": "MULTIPLY_BY_RATE" if multiply else "DIVIDE_BY_RATE",
        "rounding": "HALF_EVEN_TO_CENTS",
        "observation_period": rate_evidence["observation_period"],
        "evidence_id": rate_evidence["evidence_id"],
    }}


def render(payload, conversion, ru):
    if conversion.reason == "UNSUPPORTED_PAIR":
        return ("Пересчёт по справочному курсу ЕЦБ доступен для EUR и USD в обоих направлениях." if ru else
                "ECB reference conversion supports EUR and USD in either direction.")
    if conversion.reason:
        return ("Укажите сумму и обе валюты, например «Переведи 1 250,50 EUR в USD». "
                "Для групп разрядов используйте пробелы, для дробной части — до двух цифр." if ru else
                "Specify an amount and both currencies, for example “Convert 1 250.50 EUR to USD”. "
                "Use spaces to group digits and up to two decimal places.")
    result = payload.get("fx_conversion")
    if result is None:
        return ("Подтверждённый справочный курс EUR/USD ЕЦБ для пересчёта недоступен." if ru else
                "A verified ECB EUR/USD reference rate is unavailable for this conversion.")
    source = f"{result['input_amount']} {result['source_currency']}"
    target = f"{result['converted_amount']} {result['target_currency']}"
    rate = f"1 EUR = {result['rate_usd_per_eur']} USD"
    if ru:
        source, target, rate = (value.replace(".", ",") for value in (source, target, rate))
    date = result["observation_period"]
    citation = f"[{result['evidence_id']}]"
    if ru:
        return (f"{source} ≈ {target} по справочному курсу ЕЦБ за {date} ({rate}). "
                f"Справочная сумма округлена до центов. {citation}")
    return (f"{source} ≈ {target} at the ECB reference rate for {date} ({rate}). "
            f"The reference amount is rounded to cents. {citation}")
