"""Local role review of reconciled evidence, not independent agent votes."""


def review(evidence, macro_sources):
    sections = {row["tool"]: row["payload"] for row in evidence}
    roles = []
    for tool, role, required in (
        ("market", "MARKET_ANALYST", "calculation_evidence"),
        ("challenge", "CHALLENGER", "reasoning"),
        ("macro", "MACRO_ANALYST", "facts"),
        ("memory", "MEMORY_REVIEWER", "checkpoint"),
    ):
        payload = sections.get(tool, {})
        if payload.get("state") != "OBSERVED":
            status = "HISTORICAL_ONLY" if payload.get("state") == "HISTORICAL_STALE" else "UNAVAILABLE"
        elif not isinstance(payload.get(required), dict) or not payload[required]:
            status = "LIMITED"
        elif tool == "macro" and not all(source in payload[required] for source in macro_sources):
            status = "LIMITED"
        else:
            status = "AVAILABLE"
        roles.append({"role": role, "status": status})
    return {"roles": roles, "independent_agents": False, "external_calls": 0,
            "decision": "WAIT", "grants_execution_authority": False}


def render(evidence, macro_sources, ru=False):
    result = review(evidence, macro_sources)
    labels = {"MARKET_ANALYST": ("рынок", "market"), "CHALLENGER": ("критик", "challenger"),
              "MACRO_ANALYST": ("макро", "macro"), "MEMORY_REVIEWER": ("память", "memory")}
    statuses = {"AVAILABLE": ("доступно", "available"), "LIMITED": ("ограничено", "limited"),
                "HISTORICAL_ONLY": ("только история", "historical only"), "UNAVAILABLE": ("недоступно", "unavailable")}
    i = 0 if ru else 1
    summary = "; ".join(labels[r["role"]][i] + ": " + statuses[r["status"]][i] for r in result["roles"])
    return (("Локальная проверка аналитических ролей: " if ru else "Local analytical role review: ") + summary +
            (". Общие доказательства, не независимые голоса моделей." if ru else
             ". Shared evidence, not independent model votes."))
