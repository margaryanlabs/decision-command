"""Coverage of reconciled native reasoning, not an independent evidence check."""

import re


def _identity(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) is not None


def _stamp(value):
    return type(value) is int and 10**12 <= value <= 4102444800000


def _rows(value):
    return value if isinstance(value, list) else []


def explain_blind_spots(reasoning, ru=False):
    """Disclose omitted dimensions; absence is not evidence of absence of risk."""
    labels = {
        "regime": ("режим рынка", "market regime"),
        "depth": ("стакан заявок", "order book"),
        "open_interest": ("открытый интерес", "open interest"),
        "funding": ("ставка финансирования", "funding rate"),
        "cross_market": ("синхронное сравнение активов", "synchronized cross-asset comparison"),
    }
    reasoning = reasoning if isinstance(reasoning, dict) else {}
    now = reasoning.get("as_of_ms")
    facts = reasoning.get("facts")
    scope = reasoning.get("scope")
    anchor = scope.get("instrument") if isinstance(scope, dict) else None
    eid = reasoning.get("evidence_id")
    observed = reasoning.get("observed_ms")
    context = set()
    for row in _rows(reasoning.get("context_only")):
        if (isinstance(row, dict) and row.get("source") in ("depth", "open_interest", "funding")
                and _identity(row.get("evidence_id")) and all(_stamp(t) for t in
                    (row.get("captured_ms"), now, row.get("valid_until_ms")))
                and row["captured_ms"] <= now <= row["valid_until_ms"]):
            context.add(row["source"])
    cross = any(isinstance(row, dict) and row.get("kind") == "CROSS_MARKET"
                and anchor in ("BTCUSDT", "ETHUSDT", "SOLUSDT")
                and row.get("source") in ("BTCUSDT", "ETHUSDT", "SOLUSDT") and row["source"] != anchor
                and _identity(eid) and row.get("anchor_evidence_id") == eid
                and _identity(row.get("evidence_id")) and row["evidence_id"] != eid
                and all(_stamp(t) for t in (observed, row.get("available_ms"), now))
                and observed <= row["available_ms"] <= now
                for row in _rows(reasoning.get("supplemental_context")))
    missing = []
    if not isinstance(facts, dict) or facts.get("regime") not in ("TREND_UP", "TREND_DOWN", "RANGE_LIKE", "MIXED", "FLAT"):
        missing.append("regime")
    missing.extend(source for source in ("depth", "open_interest", "funding") if source not in context)
    if not cross:
        missing.append("cross_market")
    if not missing:
        return ("Все перечисленные дополнительные факторы представлены; их наличие не доказывает полноту исследования." if ru else
                "All listed supplemental dimensions are represented; their presence does not establish research completeness.")
    names = ", ".join(labels[source][0 if ru else 1] for source in missing)
    return (("Не оценено в этом рассуждении: " if ru else "Not evaluated in this reasoning: ") + names +
            (". Это не означает отсутствия соответствующих рисков." if ru else ". This does not mean the corresponding risks are absent."))
