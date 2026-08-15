from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

Component = Literal["ENTRY", "SIZE", "STOP", "TARGET", "REGIME_FILTER", "VENUE", "UNKNOWN"]


@dataclass(frozen=True)
class ComponentEpisode:
    actual_return_bps: Decimal
    no_trade_return_bps: Decimal
    half_size_return_bps: Decimal | None = None
    tighter_stop_return_bps: Decimal | None = None
    wider_target_return_bps: Decimal | None = None
    alternate_venue_return_bps: Decimal | None = None
    regime_filtered_return_bps: Decimal | None = None


@dataclass(frozen=True)
class ComponentAttribution:
    component: Component
    sample_size: int
    improvement_bps: Decimal
    improvement_rate: Decimal
    confidence: Decimal
    reason: str


def _candidate_gain(ep: ComponentEpisode, component: Component) -> Decimal | None:
    alternative: Decimal | None
    if component == "ENTRY":
        alternative = ep.no_trade_return_bps
    elif component == "SIZE":
        alternative = ep.half_size_return_bps
    elif component == "STOP":
        alternative = ep.tighter_stop_return_bps
    elif component == "TARGET":
        alternative = ep.wider_target_return_bps
    elif component == "VENUE":
        alternative = ep.alternate_venue_return_bps
    elif component == "REGIME_FILTER":
        alternative = ep.regime_filtered_return_bps
    else:
        alternative = None
    if alternative is None:
        return None
    return alternative - ep.actual_return_bps


def attribute_policy_decay(
    episodes: Sequence[ComponentEpisode],
    *,
    min_sample: int = 50,
    min_improvement_rate: Decimal = Decimal("0.55"),
    min_mean_gain_bps: Decimal = Decimal("0.5"),
    ambiguity_confidence_gap: Decimal = Decimal("0.08"),
    generic_entry_gain_gap: Decimal = Decimal("0.25"),
) -> ComponentAttribution:
    if len(episodes) < min_sample:
        return ComponentAttribution("UNKNOWN", len(episodes), Decimal("0"), Decimal("0"), Decimal("0"), "insufficient component-level evidence")

    candidates: list[ComponentAttribution] = []
    for component in ("ENTRY", "SIZE", "STOP", "TARGET", "REGIME_FILTER", "VENUE"):
        gains = [g for ep in episodes if (g := _candidate_gain(ep, component)) is not None]
        if len(gains) < min_sample:
            continue
        mean_gain = sum(gains, Decimal("0")) / Decimal(len(gains))
        wins = sum(1 for g in gains if g > 0)
        rate = Decimal(wins) / Decimal(len(gains))
        sample_conf = min(Decimal("1"), Decimal(len(gains)) / Decimal(max(min_sample * 4, 1)))
        gain_conf = min(Decimal("1"), max(Decimal("0"), mean_gain / Decimal("5")))
        consistency = min(Decimal("1"), max(Decimal("0"), (rate - Decimal("0.5")) / Decimal("0.25")))
        confidence = sample_conf * Decimal("0.35") + gain_conf * Decimal("0.35") + consistency * Decimal("0.30")
        if mean_gain >= min_mean_gain_bps and rate >= min_improvement_rate:
            candidates.append(ComponentAttribution(component, len(gains), mean_gain, rate, confidence, f"{component} counterfactual consistently improves decayed policy"))

    if not candidates:
        return ComponentAttribution("UNKNOWN", len(episodes), Decimal("0"), Decimal("0"), Decimal("0"), "no single component explains decay with sufficient consistency")

    entry = next((c for c in candidates if c.component == "ENTRY"), None)
    specific = [c for c in candidates if c.component != "ENTRY"]
    ranked = specific if specific else candidates
    ranked.sort(key=lambda x: (x.confidence, x.improvement_bps, x.improvement_rate), reverse=True)
    best = ranked[0]

    if len(ranked) > 1 and abs(best.confidence - ranked[1].confidence) < ambiguity_confidence_gap:
        return ComponentAttribution("UNKNOWN", best.sample_size, best.improvement_bps, best.improvement_rate, best.confidence, "multiple specific components are too close; refuse single-cause attribution")

    # ENTRY/no-trade is a generic fallback explanation. Prefer a specific mutation only
    # when it is meaningfully distinguishable from simply not entering. If a specific
    # intervention produces essentially the same counterfactual improvement as
    # NO_TRADE, the causal story is ambiguous and VETO refuses to mutate the policy.
    if specific and entry is not None and abs(entry.improvement_bps - best.improvement_bps) <= generic_entry_gain_gap:
        return ComponentAttribution("UNKNOWN", best.sample_size, best.improvement_bps, best.improvement_rate, min(best.confidence, entry.confidence), "specific mutation is indistinguishable from generic no-trade counterfactual")

    return best
