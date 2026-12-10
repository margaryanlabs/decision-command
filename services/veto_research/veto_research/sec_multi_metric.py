"""Aligned annual SEC metric arithmetic; no earnings-quality rating or valuation."""
from decimal import Decimal, localcontext, ROUND_HALF_EVEN
from datetime import date
from .sec_annual_periods import comparable_annual_periods
from .sec_signed_change import signed_annual_change

REVENUE_TAGS = frozenset({"Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax"})
NET = "NetIncomeLoss"
CASH = "NetCashProvidedByUsedInOperatingActivities"
OPERATING = "OperatingIncomeLoss"


def metric_tags(revenue_tag, tags):
    if not isinstance(revenue_tag, str) or revenue_tag not in REVENUE_TAGS:
        raise ValueError("unsupported financial metric set")
    if not isinstance(tags, (dict, list, tuple, set, frozenset)) or not all(isinstance(tag, str) for tag in tags):
        raise ValueError("unsupported financial metric set")
    required = {revenue_tag, NET, CASH}
    if set(tags) not in (required, required | {OPERATING}) or len(tags) != len(set(tags)):
        raise ValueError("unsupported financial metric set")
    return (revenue_tag, NET, CASH) + ((OPERATING,) if OPERATING in tags else ())


def _identity(row):
    fields = ("start", "end", "filed", "accn", "form", "available_at_ms")
    if not isinstance(row, dict) or not all(k in row for k in fields):
        raise ValueError("invalid annual filing vintage")
    return tuple(row[k] for k in fields)


def analyze_aligned_annual_facts(facts, revenue_tag, cutoff):
    """Trusted source-selected pairs only; exact filing identity in each period."""
    if not isinstance(facts, dict):
        raise ValueError("unsupported financial metric set")
    tags = metric_tags(revenue_tag, facts)
    for tag in tags:
        pair = facts[tag]
        if not isinstance(pair, (list, tuple)) or len(pair) != 2 or not all(isinstance(row, dict) for row in pair):
            raise ValueError("invalid annual fact pair")
    if type(cutoff) is not int or cutoff <= 0:
        raise ValueError("invalid common cutoff")
    prior, current = facts[revenue_tag]
    if not comparable_annual_periods(prior, current):
        raise ValueError("noncomparable annual periods")
    identities = [_identity(prior), _identity(current)]
    changes = {}
    for tag in tags:
        a, b = facts[tag]
        if [_identity(a), _identity(b)] != identities:
            raise ValueError("mismatched annual filing vintage")
        for row in (a, b):
            t = row["available_at_ms"]
            if type(t) is not int or not 0 < t <= cutoff:
                raise ValueError("fact unavailable at common cutoff")
            # UTC midnight is only a lower bound, not proof of dissemination.
            filed_floor = (date.fromisoformat(row["filed"]) - date(1970, 1, 1)).days * 86400000
            if t < filed_floor:
                raise ValueError("fact availability precedes filing date")
        # Reuse the existing integer, filing-form and accession checks even for
        # revenue, whose numerical domain is separately constrained below.
        change = signed_annual_change(tag if tag != revenue_tag else NET, a, b)
        if tag == revenue_tag:
            if min(a["val"], b["val"]) < 0:
                raise ValueError("negative revenue not supported")
            change["concept"] = tag
        changes[tag] = change
    def fixed(x):
        return str(x.quantize(Decimal("0.0001"), rounding=ROUND_HALF_EVEN))
    with localcontext() as ctx:
        ctx.prec = 60
        ratios = {}
        for name, tag in (("net_margin_pct", NET), ("operating_cash_flow_to_revenue_pct", CASH),
                          ("operating_margin_pct", OPERATING)):
            if tag not in changes:
                continue
            values = []
            for i in (0, 1):
                revenue = facts[revenue_tag][i]["val"]
                values.append(Decimal(facts[tag][i]["val"]) * 100 / revenue if revenue else None)
            a, b = values
            ratios[name] = {"prior_pct": fixed(a) if a is not None else None,
                            "current_pct": fixed(b) if b is not None else None,
                            "change_pp": fixed(b-a) if a is not None and b is not None else None}
    return {"revenue_concept": revenue_tag, "prior_period_end": prior["end"],
            "current_period_end": current["end"], "changes": changes, "ratios": ratios,
            "operating_income_included": OPERATING in changes,
            "earnings_quality_rating": None, "valuation": None, "causal_attribution": False}
