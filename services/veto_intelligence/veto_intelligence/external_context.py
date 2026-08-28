from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from math import exp
from statistics import median
from typing import Literal

Category = Literal[
    "macro",
    "dollar",
    "real_yield",
    "financial_conditions",
    "positioning",
    "flow",
    "scheduled_event",
    "geopolitical_event",
]

DIRECTIONAL_CATEGORIES: tuple[Category, ...] = (
    "macro",
    "dollar",
    "real_yield",
    "financial_conditions",
    "positioning",
    "flow",
)
EVENT_CATEGORIES: tuple[Category, ...] = ("scheduled_event", "geopolitical_event")


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _age_seconds(ts: datetime, now: datetime) -> float:
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return max(0.0, (now - ts).total_seconds())


def freshness_weight(age_seconds: float, half_life_seconds: float) -> float:
    if half_life_seconds <= 0:
        return 0.0
    return exp(-0.6931471805599453 * age_seconds / half_life_seconds)


@dataclass(slots=True, frozen=True)
class ContextObservation:
    category: Category
    value: float
    observed_at: datetime
    source: str
    confidence: float = 1.0
    reliability: float = 1.0
    half_life_seconds: float = 3600.0
    # Optional primary/upstream origin. Two publishers/providers carrying the
    # same upstream fact must share this value so they cannot create fake
    # corroboration merely by arriving through separate channels.
    source_lineage: str | None = None


@dataclass(slots=True)
class ExternalContextSnapshot:
    macro_impulse_z: float | None = None
    dollar_impulse_z: float | None = None
    real_yield_impulse_z: float | None = None
    financial_conditions_z: float | None = None
    institutional_positioning_z: float | None = None
    flow_impulse_z: float | None = None
    scheduled_event_risk: float | None = None
    geopolitical_event_risk: float | None = None
    event_confidence: float | None = None
    evidence_coverage: float = 0.0
    source_count: int = 0
    stale_categories: list[str] = field(default_factory=list)
    missing_categories: list[str] = field(default_factory=list)
    sources: list[str] = field(default_factory=list)


def _lineage_key(obs: ContextObservation) -> str:
    return (obs.source_lineage or obs.source).strip().lower()


def _collapse_lineages(
    rows: list[tuple[ContextObservation, float]],
) -> list[tuple[ContextObservation, float]]:
    """Keep one effective observation per upstream lineage.

    We retain the strongest confidence/reliability/freshness observation from a
    lineage. Repetition remains observable at the collector layer but cannot
    increase aggregation weight or event confidence.
    """
    best: dict[str, tuple[ContextObservation, float, float]] = {}
    for obs, fresh in rows:
        strength = clamp(obs.confidence, 0.0, 1.0) * clamp(obs.reliability, 0.0, 1.0) * fresh
        key = _lineage_key(obs)
        current = best.get(key)
        if current is None or strength > current[2]:
            best[key] = (obs, fresh, strength)
    return [(obs, fresh) for obs, fresh, _ in best.values()]


def _robust_directional_value(rows: list[tuple[ContextObservation, float]]) -> float | None:
    rows = _collapse_lineages(rows)
    if not rows:
        return None
    # Median resists a single manipulated or broken upstream source. Reliability,
    # confidence and freshness shrink observations toward neutral before aggregation.
    shrunk = [
        clamp(obs.value, -6.0, 6.0)
        * clamp(obs.confidence, 0.0, 1.0)
        * clamp(obs.reliability, 0.0, 1.0)
        * fresh
        for obs, fresh in rows
    ]
    return round(median(shrunk), 4)


def _event_value(rows: list[tuple[ContextObservation, float]]) -> tuple[float | None, float | None]:
    rows = _collapse_lineages(rows)
    if not rows:
        return None, None
    ranked = sorted(
        (
            clamp(obs.value, 0.0, 1.0)
            * clamp(obs.reliability, 0.0, 1.0)
            * fresh,
            clamp(obs.confidence, 0.0, 1.0)
            * clamp(obs.reliability, 0.0, 1.0)
            * fresh,
        )
        for obs, fresh in rows
    )
    # For event risk, ignoring a severe corroborated event is more dangerous than
    # following the median. Take the strongest credible severity, but confidence is
    # only high when more than one independent upstream lineage supports the window.
    severity = ranked[-1][0]
    confidences = [c for _, c in ranked if c > 0]
    confidence = max(confidences, default=0.0)
    if len(confidences) >= 2:
        confidence = clamp(confidence + 0.10, 0.0, 1.0)
    else:
        confidence *= 0.72
    return round(severity, 4), round(confidence, 4)


def aggregate_external_context(
    observations: list[ContextObservation],
    *,
    now: datetime | None = None,
    max_age_multiplier: float = 3.0,
) -> ExternalContextSnapshot:
    now = now or datetime.now(timezone.utc)
    grouped: dict[Category, list[tuple[ContextObservation, float]]] = {
        category: [] for category in (*DIRECTIONAL_CATEGORIES, *EVENT_CATEGORIES)
    }
    stale: set[str] = set()
    lineages: set[str] = set()

    for obs in observations:
        age = _age_seconds(obs.observed_at, now)
        if age > obs.half_life_seconds * max_age_multiplier:
            stale.add(obs.category)
            continue
        fresh = freshness_weight(age, obs.half_life_seconds)
        if fresh < 0.125:
            stale.add(obs.category)
            continue
        grouped[obs.category].append((obs, fresh))
        lineages.add(_lineage_key(obs))

    directional = {
        category: _robust_directional_value(grouped[category])
        for category in DIRECTIONAL_CATEGORIES
    }
    scheduled, scheduled_conf = _event_value(grouped["scheduled_event"])
    geo, geo_conf = _event_value(grouped["geopolitical_event"])
    event_conf_values = [x for x in (scheduled_conf, geo_conf) if x is not None]
    event_conf = None if not event_conf_values else round(max(event_conf_values), 4)

    present = {
        **{category: directional[category] is not None for category in DIRECTIONAL_CATEGORIES},
        "scheduled_event": scheduled is not None,
        "geopolitical_event": geo is not None,
    }
    weights: dict[str, float] = {
        "macro": 0.17,
        "dollar": 0.11,
        "real_yield": 0.11,
        "financial_conditions": 0.11,
        "positioning": 0.15,
        "flow": 0.15,
        "scheduled_event": 0.10,
        "geopolitical_event": 0.10,
    }
    coverage = 100.0 * sum(weights[k] for k, ok in present.items() if ok)
    missing = [k for k, ok in present.items() if not ok]

    return ExternalContextSnapshot(
        macro_impulse_z=directional["macro"],
        dollar_impulse_z=directional["dollar"],
        real_yield_impulse_z=directional["real_yield"],
        financial_conditions_z=directional["financial_conditions"],
        institutional_positioning_z=directional["positioning"],
        flow_impulse_z=directional["flow"],
        scheduled_event_risk=scheduled,
        geopolitical_event_risk=geo,
        event_confidence=event_conf,
        evidence_coverage=round(coverage, 1),
        source_count=len(lineages),
        stale_categories=sorted(stale),
        missing_categories=missing,
        sources=sorted(lineages),
    )
