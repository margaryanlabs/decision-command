from __future__ import annotations

from dataclasses import dataclass
from statistics import mean
from typing import Iterable


INTELLIGENCE_MEMORY_VERSION = "intelligence-memory-v1"


@dataclass(frozen=True, slots=True)
class IntelligenceOutcome:
    assessment_id: str
    source: str
    classification: str
    materiality: float
    lead_time_seconds: float | None = None
    changed_decision: bool = False

    def __post_init__(self) -> None:
        if not 0.0 <= self.materiality <= 1.0:
            raise ValueError("materiality must be in [0, 1]")
        if self.lead_time_seconds is not None and self.lead_time_seconds < 0:
            raise ValueError("lead_time_seconds cannot be negative")


@dataclass(frozen=True, slots=True)
class SourceIntelligencePerformance:
    source: str
    n: int
    useful_rate: float | None
    false_alarm_rate: float | None
    decision_change_rate: float | None
    prevented_loss_rate: float | None
    missed_opportunity_rate: float | None
    mean_materiality: float | None
    mean_lead_time_seconds: float | None
    reliability_score: float | None


USEFUL = {"USEFUL_EARLY_SIGNAL", "CONFIRMED_LATE", "DECISION_CHANGING", "PREVENTED_LOSS"}
FALSE = {"FALSE_ALARM"}


def summarize_source_performance(
    outcomes: Iterable[IntelligenceOutcome],
    *,
    minimum_sample: int = 20,
) -> tuple[SourceIntelligencePerformance, ...]:
    grouped: dict[str, list[IntelligenceOutcome]] = {}
    for row in outcomes:
        grouped.setdefault(row.source, []).append(row)

    results: list[SourceIntelligencePerformance] = []
    for source, rows in sorted(grouped.items()):
        n = len(rows)
        if n < minimum_sample:
            results.append(SourceIntelligencePerformance(source, n, None, None, None, None, None, None, None, None))
            continue

        useful = sum(1 for row in rows if row.classification in USEFUL)
        false_alarm = sum(1 for row in rows if row.classification in FALSE)
        decision_changed = sum(1 for row in rows if row.changed_decision or row.classification == "DECISION_CHANGING")
        prevented = sum(1 for row in rows if row.classification == "PREVENTED_LOSS")
        missed = sum(1 for row in rows if row.classification == "MISSED_OPPORTUNITY")
        lead_times = [row.lead_time_seconds for row in rows if row.lead_time_seconds is not None]

        useful_rate = useful / n
        false_rate = false_alarm / n
        decision_rate = decision_changed / n
        prevented_rate = prevented / n
        missed_rate = missed / n
        materiality = mean(row.materiality for row in rows)

        # Smoothed, bounded score. It rewards material useful leads and
        # penalizes false alarms/missed opportunity. It is not a vendor SLA or
        # causal-alpha claim.
        reliability = (
            0.45 * useful_rate
            + 0.20 * decision_rate
            + 0.15 * prevented_rate
            + 0.20 * materiality
            - 0.30 * false_rate
            - 0.20 * missed_rate
        )
        reliability = max(0.0, min(1.0, reliability))

        results.append(
            SourceIntelligencePerformance(
                source=source,
                n=n,
                useful_rate=round(useful_rate, 4),
                false_alarm_rate=round(false_rate, 4),
                decision_change_rate=round(decision_rate, 4),
                prevented_loss_rate=round(prevented_rate, 4),
                missed_opportunity_rate=round(missed_rate, 4),
                mean_materiality=round(materiality, 4),
                mean_lead_time_seconds=None if not lead_times else round(mean(lead_times), 2),
                reliability_score=round(reliability, 4),
            )
        )
    return tuple(results)
