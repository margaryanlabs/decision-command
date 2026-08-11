from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True)
class PromotionDecision:
    status: str
    review_required: bool
    reasons: list[str]


def evaluate_promotion(groups: list[dict]) -> PromotionDecision:
    """Model-level promotion policy.

    This never activates a model. It only determines whether the current shadow
    evidence is mature enough for a manual promotion review.
    """
    directional = [g for g in groups if g.get("direction") in {"long", "short"}]
    eligible = [g for g in directional if g.get("eligible_for_review")]
    reasons: list[str] = []

    if not directional:
        return PromotionDecision("INSUFFICIENT", False, ["No directional calibration groups are available."])

    long_ok = any(g.get("direction") == "long" and g.get("eligible_for_review") for g in directional)
    short_ok = any(g.get("direction") == "short" and g.get("eligible_for_review") for g in directional)
    horizons = {g.get("horizon") for g in eligible}

    if len(eligible) < 2:
        reasons.append("Fewer than two directional groups are ELIGIBLE.")
    if not (long_ok or short_ok):
        reasons.append("No directional side has an ELIGIBLE calibration group.")
    if len(horizons) < 2:
        reasons.append("Evidence is not stable across at least two forward horizons.")

    fragile = [g for g in eligible if (g.get("wilson_low") or 0) < .55 or (g.get("mean_edge_bps") or 0) <= 0]
    if fragile:
        reasons.append("At least one eligible group remains statistically fragile.")

    total_n = sum(int(g.get("n") or 0) for g in eligible)
    if total_n < 250:
        reasons.append("Combined eligible sample is below 250 observations.")

    if reasons:
        return PromotionDecision("HOLD_SHADOW", False, reasons)

    return PromotionDecision(
        "REVIEW_READY",
        True,
        ["Shadow evidence passed model-level review gates. Manual review is still required before activation."],
    )
