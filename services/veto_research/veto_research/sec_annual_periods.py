"""Conservative annual-period comparability, not accounting attestation."""
from datetime import date, timedelta
import re


def _day(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("invalid annual period date")
    return date.fromisoformat(value)


def eligible_annual_period(start, end, filed):
    """Require a plausible annual duration and no pre-period-end filing."""
    start, end, filed = map(_day, (start, end, filed))
    return 330 <= (end - start).days <= 399 and filed >= end


def comparable_annual_periods(prior, current):
    """Only consecutive non-overlapping annual periods; reject gaps/changes.

    This permits adjacent 52/53-week fiscal years. It does not certify identical
    accounting policies, reporting scope, restatements or exact dissemination.
    """
    try:
        if not all(eligible_annual_period(row["start"], row["end"], row["filed"])
                   for row in (prior, current)):
            return False
        a, b = _day(prior["end"]), _day(current["end"])
        return (b.year == a.year + 1 and 330 <= (b - a).days <= 399
                and _day(current["start"]) == a + timedelta(days=1))
    except (KeyError, TypeError, ValueError, OverflowError):
        return False
