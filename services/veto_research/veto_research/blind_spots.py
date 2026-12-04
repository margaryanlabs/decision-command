"""Coverage of reconciled native reasoning, not an independent evidence check."""


def explain_blind_spots(reasoning, ru=False):
    """Disclose omitted dimensions; absence is not evidence of absence of risk."""
    labels = {
        "regime": ("режим рынка", "market regime"),
        "depth": ("стакан заявок", "order book"),
        "open_interest": ("открытый интерес", "open interest"),
        "funding": ("ставка финансирования", "funding rate"),
        "cross_market": ("синхронное сравнение активов", "synchronized cross-asset comparison"),
    }
    context = {row.get("source") for row in reasoning.get("context_only", [])}
    missing = []
    if "regime" not in reasoning["facts"]:
        missing.append("regime")
    missing.extend(source for source in ("depth", "open_interest", "funding") if source not in context)
    if not reasoning.get("supplemental_context"):
        missing.append("cross_market")
    if not missing:
        return ("Все перечисленные дополнительные факторы представлены; их наличие не доказывает полноту исследования." if ru else
                "All listed supplemental dimensions are represented; their presence does not establish research completeness.")
    names = ", ".join(labels[source][0 if ru else 1] for source in missing)
    return (("Не оценено в этом рассуждении: " if ru else "Not evaluated in this reasoning: ") + names +
            (". Это не означает отсутствия соответствующих рисков." if ru else ". This does not mean the corresponding risks are absent."))
