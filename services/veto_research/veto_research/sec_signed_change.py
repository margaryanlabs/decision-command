"""Signed annual financial changes. No growth percentage across a loss or zero base."""
from decimal import Decimal, localcontext, ROUND_HALF_EVEN
import re
from .sec_annual_periods import comparable_annual_periods

SIGNED_CONCEPTS = frozenset({"NetIncomeLoss", "OperatingIncomeLoss",
                             "NetCashProvidedByUsedInOperatingActivities"})


def signed_annual_change(concept, prior, current):
    """Compute from two already source-selected annual facts, not user estimates."""
    if (not isinstance(concept, str) or concept not in SIGNED_CONCEPTS
            or not isinstance(prior, dict) or not isinstance(current, dict)
            or not comparable_annual_periods(prior, current)):
        raise ValueError("unsupported concept or noncomparable periods")
    for row in (prior, current):
        if (type(row.get("val")) is not int or abs(row["val"]) >= 10**22
                or row.get("form") not in ("10-K", "10-K/A")
                or not isinstance(row.get("accn"), str)
                or not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", row["accn"])):
            raise ValueError("invalid annual financial fact")
    a, b = prior["val"], current["val"]
    delta = b - a
    sign = lambda n: "POSITIVE" if n > 0 else "NEGATIVE" if n < 0 else "ZERO"
    before, after = sign(a), sign(b)
    pct = None
    reason = "ZERO_BASELINE" if a == 0 else "NEGATIVE_BASELINE" if a < 0 else "NEGATIVE_CURRENT" if b < 0 else "COMPUTED"
    if reason == "COMPUTED":
        with localcontext() as ctx:
            ctx.prec = 50
            pct = str(((Decimal(b) / Decimal(a) - 1) * 100).quantize(
                Decimal("0.0001"), rounding=ROUND_HALF_EVEN))
    return {"concept": concept, "prior_usd": str(a), "current_usd": str(b),
            "absolute_change_usd": str(delta), "prior_state": before, "current_state": after,
            "transition": before + "_TO_" + after,
            "direction": "INCREASED" if delta > 0 else "DECREASED" if delta < 0 else "UNCHANGED",
            "annual_change_pct": pct, "percentage_status": reason}
