"""Source coverage disclosure for a reconciled Deep Research macro section."""


def macro_coverage_line(payload, sources, labels, ru):
    """Count verified core sources, not sections or independent evidence."""
    # This is a projection of upstream-verified evidence, not a new verifier.
    facts, missing = {}, {}
    if isinstance(payload, dict) and payload.get("state") == "OBSERVED":
        facts, missing = payload.get("facts", {}), payload.get("missing", {})
    admitted = set()
    if isinstance(facts, dict) and isinstance(missing, dict):
        admitted = {source for source in sources if source not in missing
                    and isinstance(facts.get(source), dict) and facts[source]}
    covered = len(admitted)
    absent = [labels[source][0 if ru else 1] for source in sources if source not in admitted]
    prefix = (f"Покрытие основных макроисточников: {covered}/{len(sources)}." if ru else
              f"Core macro source coverage: {covered}/{len(sources)}.")
    if not absent:
        return prefix
    return prefix + (" Нет подтверждённых данных: " if ru else " No verified data: ") + ", ".join(absent) + "."
