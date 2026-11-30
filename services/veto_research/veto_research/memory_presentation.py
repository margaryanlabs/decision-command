"""Bounded UI projection of an already validated DB-pinned checkpoint.

This is not independent replay of every historic origin or a complete archive.
"""
def project(memory, identity, observed):
    if (memory["current_evidence_id"] != identity or memory["observation_ms"] != observed
            or len(memory["active"]) + len(memory["resolved_now"]) > 25):
        raise ValueError("invalid checkpoint identity or size")
    active = [{k: row[k] for k in ("id","origin_evidence_id","origin_ms","known_at_ms",
        "expires_ms","direction","origin_close","confirmation","invalidation")} for row in memory["active"]]
    resolved = [{k: row[k] for k in ("hypothesis_id","origin_evidence_id","origin_ms","expires_ms",
        "direction","status","evaluation_evidence_id","evaluated_ms","observed_close","return_pct")}
        for row in memory["resolved_now"]]
    return {"version":"memory-checkpoint-view-v1","scope":"CHECKPOINT_ONLY",
            "evidence_id":identity,"observed_ms":observed,
            "previous_evidence_id":memory["previous_memory_evidence_id"],
            "active":sorted(active,key=lambda row:row["origin_ms"],reverse=True),
            "resolved":sorted(resolved,key=lambda row:row["origin_ms"],reverse=True),
            "historical_origins_independently_replayed":False}


def explain_outcomes(checkpoint, counts, ru=False):
    """Explain checkpoint outcomes without claiming independent historic replay."""
    from .financial_memory import TERMINAL
    if (checkpoint["scope"] != "CHECKPOINT_ONLY"
            or checkpoint["historical_origins_independently_replayed"] is not False
            or set(counts) != set(TERMINAL)):
        raise ValueError("invalid outcome scope")
    rows = checkpoint["resolved"]
    if not isinstance(rows, list) or len(rows) > 25:
        raise ValueError("invalid outcome rows")
    labels = {
        "CONFIRMED_CONDITION": ("Условие выполнено, навык прогнозирования не доказан", "Condition met; predictive skill not proven"),
        "INVALIDATED_CONDITION": ("Гипотеза отменена по условию", "Hypothesis invalidated by its condition"),
        "EXPIRED_UNRESOLVED": ("Срок истёк без подтверждения", "Expired without confirmation"),
        "INCONCLUSIVE_GAP": ("Исход неизвестен из-за разрыва наблюдений или поздней публикации", "Outcome unknown due to observation gap or late publication"),
        "NO_DIRECTION": ("Направленная гипотеза отсутствовала", "No directional hypothesis"),
    }
    actual = {key: 0 for key in TERMINAL}
    seen = set()
    for row in rows:
        status = row["status"]
        if (status not in actual or row["hypothesis_id"] in seen
                or row["evaluation_evidence_id"] != checkpoint["evidence_id"]
                or row["evaluated_ms"] != checkpoint["observed_ms"]):
            raise ValueError("invalid checkpoint outcome")
        seen.add(row["hypothesis_id"])
        actual[status] += 1
    if any(type(counts[k]) is not int or counts[k] != actual[k] for k in actual):
        raise ValueError("outcome counts mismatch")
    idx = 0 if ru else 1
    lines = ["Итоги только текущего сохранённого наблюдения; исторические основания отдельно не пересчитаны." if ru else
             "Outcomes from this stored checkpoint only; historical origins were not independently replayed."]
    if not rows:
        lines.append("В этом наблюдении завершённых гипотез нет." if ru else "No hypotheses resolved in this observation.")
    for status in TERMINAL:
        if actual[status]:
            lines.append(f"{labels[status][idx]}: {actual[status]}.")
    ordered = sorted(rows, key=lambda row: (row["status"] != "INVALIDATED_CONDITION", -row["origin_ms"]))
    for row in ordered[:5]:
        lines.append(f"{labels[row['status']][idx]} · {row['direction']} · {row['observed_close']:.8g} USDT · "
                     f"{'основание' if ru else 'origin'} [{row['origin_evidence_id']}] · "
                     f"{'проверка' if ru else 'evaluation'} [{row['evaluation_evidence_id']}].")
    if len(rows) > 5:
        lines.append("Показано 5 исходов; все учтены в сводке." if ru else "Five outcomes shown; all are included in the counts.")
    return lines
