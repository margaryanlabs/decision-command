from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from typing import Iterable


EVENT_RISK_VERSION = "event-risk-v1"


class EventSeverity(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


@dataclass(slots=True, frozen=True)
class MarketEvent:
    event_id: str
    title: str
    scheduled_at: datetime
    affected_assets: tuple[str, ...]
    category: str
    severity: EventSeverity
    source: str
    source_reference: str
    confidence: float
    verified_at: datetime
    known_at: datetime


@dataclass(slots=True, frozen=True)
class EventRiskAssessment:
    severity: EventSeverity
    nearest_event_id: str | None
    minutes_until: float | None
    affected: bool
    wait_required: bool
    evidence: tuple[str, ...]
    source_references: tuple[str, ...]
    calculation_version: str = EVENT_RISK_VERSION


def assess_event_risk(
    events: Iterable[MarketEvent],
    *,
    asset: str,
    decision_at: datetime,
    high_impact_buffer_minutes: float = 60.0,
) -> EventRiskAssessment:
    visible = [
        event
        for event in events
        if event.known_at <= decision_at
        and event.scheduled_at >= decision_at
        and (asset in event.affected_assets or "ALL" in event.affected_assets)
    ]
    if not visible:
        return EventRiskAssessment(EventSeverity.LOW, None, None, False, False, (), ())
    nearest = min(visible, key=lambda row: row.scheduled_at)
    minutes = (nearest.scheduled_at - decision_at).total_seconds() / 60.0
    rank = {
        EventSeverity.LOW: 0,
        EventSeverity.MEDIUM: 1,
        EventSeverity.HIGH: 2,
        EventSeverity.CRITICAL: 3,
    }
    window = [
        row
        for row in visible
        if (row.scheduled_at - decision_at).total_seconds() / 60.0
        <= high_impact_buffer_minutes
    ]
    highest = max(window or [nearest], key=lambda row: rank[row.severity])
    wait = (
        highest.severity in {EventSeverity.HIGH, EventSeverity.CRITICAL}
        and (highest.scheduled_at - decision_at).total_seconds() / 60.0
        <= high_impact_buffer_minutes
        and highest.confidence >= 0.7
    )
    evidence = tuple(
        f"{row.title}: {((row.scheduled_at - decision_at).total_seconds() / 60.0):.0f}m, {row.severity.value}"
        for row in sorted(window or [nearest], key=lambda item: item.scheduled_at)[:5]
    )
    return EventRiskAssessment(
        highest.severity,
        nearest.event_id,
        round(minutes, 2),
        True,
        wait,
        evidence,
        tuple(sorted({row.source_reference for row in window or [nearest]})),
    )
