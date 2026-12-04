"""Source coverage disclosure for a reconciled Deep Research macro section."""


def macro_coverage_line(payload, sources, labels, ru):
    """Count verified core sources, not sections or independent evidence."""
    facts = payload.get("facts", {}) if payload.get("state") == "OBSERVED" else {}
    covered = sum(source in facts for source in sources)
    absent = [labels[source][0 if ru else 1] for source in sources if source not in facts]
    prefix = (f"Покрытие основных макроисточников: {covered}/{len(sources)}." if ru else
              f"Core macro source coverage: {covered}/{len(sources)}.")
    if not absent:
        return prefix
    return prefix + (" Нет подтверждённых данных: " if ru else " No verified data: ") + ", ".join(absent) + "."
