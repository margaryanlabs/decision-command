"""Explain admitted SEC annual growth receipts without inventing drivers.

Caller must have already replayed and admitted the official source receipt.
This projection checks its numerical/period consistency, not source authenticity.
"""
from decimal import Decimal, localcontext, ROUND_HALF_EVEN
import re
from .sec_annual_periods import comparable_annual_periods

LABELS = {
    "Revenues": ("Выручка", "Revenue"),
    "RevenueFromContractWithCustomerExcludingAssessedTax": (
        "Выручка по договорам с покупателями без начисленных налогов",
        "Revenue from customer contracts excluding assessed tax"),
    "NetIncomeLoss": ("Чистая прибыль / убыток", "Net income / loss"),
    "OperatingIncomeLoss": ("Операционная прибыль / убыток", "Operating income / loss"),
    "NetCashProvidedByUsedInOperatingActivities": (
        "Операционный денежный поток", "Operating cash flow"),
}


def explain_annual_growth(receipt, ru):
    values = receipt["values"]
    concept, cik = values["concept"], values["cik"]
    prior, current = receipt["inputs"]
    if (receipt["source"] != "sec_edgar" or receipt["metric"] != "SEC_ANNUAL_GROWTH"
            or concept not in LABELS or type(cik) is not int or not 1 <= cik <= 9999999999
            or not comparable_annual_periods(prior, current)
            or receipt["observation_period"] != current["end"]):
        raise ValueError("invalid annual financial context")
    for fact in (prior, current):
        if (type(fact["val"]) is not int or abs(fact["val"]) >= 10**22
                or fact["form"] not in ("10-K", "10-K/A")
                or not isinstance(fact["accn"], str)
                or not re.fullmatch(r"\d{10}-\d{2}-\d{6}", fact["accn"])):
            raise ValueError("invalid annual financial fact")
    a, b = prior["val"], current["val"]
    if a <= 0 or b < 0 or values["prior_usd"] != str(a) or values["current_usd"] != str(b):
        raise ValueError("unsupported annual growth baseline or mismatched values")
    # Same rounding policy as the existing projection for admitted receipts.
    with localcontext() as ctx:
        ctx.prec = 50
        pct = ((Decimal(b) / Decimal(a) - 1) * 100).quantize(
            Decimal("0.0001"), rounding=ROUND_HALF_EVEN)
    stated = values["annual_change_pct"]
    if not isinstance(stated, str) or not re.fullmatch(r"-?\d{1,25}\.\d{4}", stated) or Decimal(stated) != pct:
        raise ValueError("annual growth calculation mismatch")
    delta = b - a
    label = LABELS[concept][0 if ru else 1]
    if ru:
        return [
            f"{label} · CIK {cik:010d} · {prior['end']}: {a:,} USD → {current['end']}: {b:,} USD."
            .replace(",", " "),
            f"Абсолютное изменение: {delta:+,} USD; годовое изменение: {pct:+f}%.".replace(",", " "),
            f"Отчётность: {prior['form']} {prior['filed']} ({prior['accn']}); "
            f"{current['form']} {current['filed']} ({current['accn']}).",
            "Изменение одного показателя не устанавливает его причины, качество прибыли или оценку компании. "
            "Историческая версия источника независимо не подтверждена.",
        ]
    return [
        f"{label} · CIK {cik:010d} · {prior['end']}: {a:,} USD → {current['end']}: {b:,} USD.",
        f"Absolute change: {delta:+,} USD; annual change: {pct:+f}%.",
        f"Filings: {prior['form']} {prior['filed']} ({prior['accn']}); "
        f"{current['form']} {current['filed']} ({current['accn']}).",
        "A change in one metric does not establish its drivers, earnings quality or company valuation. "
        "The historical source vintage is not independently verified.",
    ]
