"""E3.9 predeclared descriptive uncertainty and multiplicity controls.

No independence assumptions are silently made: Wilson intervals below
are valid for independent Bernoulli observations only. Market time series
typically violate that assumption; output is explicitly NOT a scientific
significance claim. No alpha or trading authority.
"""
import math
from statistics import NormalDist


class StatisticalGateError(ValueError):
    pass


def wilson_interval(successes, trials, *, confidence=.95):
    """Two-sided Wilson binomial interval under IID Bernoulli assumption."""
    if (type(successes) is not int or type(trials) is not int or
            trials <= 0 or not 0 <= successes <= trials):
        raise StatisticalGateError("invalid event counts")
    if (not isinstance(confidence, (int, float)) or
            isinstance(confidence, bool) or not math.isfinite(confidence) or
            not 0 < confidence < 1):
        raise StatisticalGateError("confidence must be in (0,1)")
    z = NormalDist().inv_cdf((1 + confidence) / 2)
    p = successes / trials
    denominator = 1 + z * z / trials
    center = (p + z * z / (2 * trials)) / denominator
    half = z * math.sqrt(p * (1 - p) / trials + z * z / (4 * trials * trials)) / denominator
    return {"lower": max(0.0, center - half), "upper": min(1.0, center + half),
            "confidence": confidence, "assumption": "IID_BERNOULLI_NOT_VERIFIED"}


def holm_bonferroni(p_values, *, alpha=.05):
    """Familywise-error-controlled Holm decisions for PREDECLARED valid p-values.

    This function cannot determine whether the supplied p-values are valid
    under temporal dependence or data snooping.
    """
    if not isinstance(p_values, (list, tuple)) or not p_values:
        raise StatisticalGateError("p_values must be a nonempty sequence")
    if (not isinstance(alpha, (int, float)) or isinstance(alpha, bool) or
            not math.isfinite(alpha) or not 0 < alpha < 1):
        raise StatisticalGateError("invalid alpha")
    if any(not isinstance(p, (int, float)) or isinstance(p, bool) or
           not math.isfinite(p) or not 0 <= p <= 1 for p in p_values):
        raise StatisticalGateError("invalid p-value")
    ordered = sorted(enumerate(p_values), key=lambda x: x[1])
    decisions = [False] * len(p_values)
    blocked = False
    for rank, (index, p) in enumerate(ordered):
        if blocked or p > alpha / (len(p_values) - rank):
            blocked = True
        else:
            decisions[index] = True
    return {"reject": decisions, "method": "HOLM_BONFERRONI",
            "p_values_validity": "NOT_ESTABLISHED",
            "independent_replication": False}


def descriptive_event_comparison(labeled, *, imbalance_cutoff, confidence=.95):
    """Group counts and IID-only intervals; no inferential approval."""
    if (not isinstance(imbalance_cutoff, (int, float)) or
            isinstance(imbalance_cutoff, bool) or
            not math.isfinite(imbalance_cutoff) or
            not 0 <= imbalance_cutoff <= 1):
        raise StatisticalGateError("invalid cutoff")
    if not isinstance(labeled, list) or not labeled:
        raise StatisticalGateError("empty labeled data")
    groups = [[], []]
    for row in labeled:
        if not isinstance(row, dict):
            raise StatisticalGateError("invalid row")
        imbalance, event = row.get("imbalance"), row.get("event")
        if (not isinstance(imbalance, (int, float)) or
                not math.isfinite(imbalance) or not -1 <= imbalance <= 1 or
                type(event) is not int or event not in (0, 1)):
            raise StatisticalGateError("invalid observation")
        groups[int(abs(imbalance) >= imbalance_cutoff)].append(event)
    if not groups[0] or not groups[1]:
        raise StatisticalGateError("both groups required")
    result = {}
    for name, values in (("low", groups[0]), ("high", groups[1])):
        count, n = sum(values), len(values)
        result[name] = {"events": count, "n": n, "rate": count / n,
                        "wilson_iid_only": wilson_interval(count, n, confidence=confidence)}
    return {"groups": result, "risk_difference": result["high"]["rate"] - result["low"]["rate"],
            "status": "EXPLORATORY_DESCRIPTIVE_ONLY",
            "dependence_adjusted": False, "multiple_testing_validated": False,
            "scientific_discovery": False}
