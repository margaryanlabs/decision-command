from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import StrEnum
from typing import Iterable


MACRO_SCHEMA_VERSION = "macro-asof-v1"


class ObservationFrequency(StrEnum):
    TICK = "tick"
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    EVENT = "event"


@dataclass(slots=True, frozen=True)
class MacroObservation:
    series_id: str
    value: float
    observed_for: datetime
    published_at: datetime
    ingested_at: datetime
    source: str
    frequency: ObservationFrequency
    revision: int = 0
    quality: float = 100.0
    source_reference: str = ""

    def available_at(self, decision_at: datetime) -> bool:
        return self.published_at <= decision_at and self.ingested_at <= decision_at


@dataclass(slots=True, frozen=True)
class MacroAsOfValue:
    series_id: str
    value: float
    observed_for: datetime
    published_at: datetime
    age_seconds: float
    source: str
    frequency: ObservationFrequency
    quality: float
    source_reference: str


@dataclass(slots=True, frozen=True)
class MacroSnapshot:
    decision_at: datetime
    values: dict[str, MacroAsOfValue]
    missing_series: tuple[str, ...]
    coverage: float
    schema_version: str = MACRO_SCHEMA_VERSION


def build_asof_snapshot(
    observations: Iterable[MacroObservation],
    *,
    decision_at: datetime,
    required_series: tuple[str, ...],
) -> MacroSnapshot:
    grouped: dict[str, list[MacroObservation]] = {}
    for row in observations:
        if row.series_id not in required_series or not row.available_at(decision_at):
            continue
        grouped.setdefault(row.series_id, []).append(row)
    values: dict[str, MacroAsOfValue] = {}
    for series_id, rows in grouped.items():
        # The latest release and then highest revision known at decision time wins.
        selected = max(rows, key=lambda row: (row.published_at, row.revision))
        age = max(0.0, (decision_at - selected.published_at).total_seconds())
        values[series_id] = MacroAsOfValue(
            series_id,
            selected.value,
            selected.observed_for,
            selected.published_at,
            age,
            selected.source,
            selected.frequency,
            selected.quality,
            selected.source_reference,
        )
    missing = tuple(series_id for series_id in required_series if series_id not in values)
    coverage = 100.0 * len(values) / max(1, len(required_series))
    return MacroSnapshot(decision_at, values, missing, round(coverage, 1))


def next_safe_refresh(
    frequency: ObservationFrequency, published_at: datetime
) -> datetime:
    """Return a cadence boundary without pretending low-frequency data is tick data."""
    delay = {
        ObservationFrequency.TICK: timedelta(seconds=1),
        ObservationFrequency.DAILY: timedelta(hours=6),
        ObservationFrequency.WEEKLY: timedelta(days=1),
        ObservationFrequency.MONTHLY: timedelta(days=3),
        ObservationFrequency.QUARTERLY: timedelta(days=7),
        ObservationFrequency.EVENT: timedelta(minutes=1),
    }[frequency]
    return published_at.astimezone(timezone.utc) + delay
