from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from statistics import median
from typing import Iterable

from .canonical import NormalizedObservation


QUALITY_ENGINE_VERSION = "data-quality-monitor-v1"


@dataclass(slots=True, frozen=True)
class DataQualityIncident:
    provider: str
    instrument_id: str
    observation_type: str
    incident_type: str
    severity: str
    detected_at: datetime
    detail: str
    calculation_version: str = QUALITY_ENGINE_VERSION


@dataclass(slots=True)
class FeedQualityState:
    provider: str
    instrument_id: str
    observation_type: str
    last_provider_timestamp: datetime | None = None
    last_ingestion_timestamp: datetime | None = None
    observations: int = 0
    duplicates: int = 0
    sequence_gaps: int = 0
    out_of_order: int = 0
    normalization_errors: int = 0
    disconnects: int = 0
    latency_ms: deque[float] = field(default_factory=lambda: deque(maxlen=300))
    status: str = "UNKNOWN"

    @property
    def p95_latency_ms(self) -> float | None:
        if not self.latency_ms:
            return None
        ordered = sorted(self.latency_ms)
        return ordered[min(len(ordered) - 1, int(len(ordered) * 0.95))]


@dataclass(slots=True, frozen=True)
class DataQualitySnapshot:
    status: str
    score: float
    confidence_multiplier: float
    provider_count: int
    stale_providers: tuple[str, ...]
    disconnected_providers: tuple[str, ...]
    incidents: tuple[DataQualityIncident, ...]
    observed_at: datetime
    calculation_version: str = QUALITY_ENGINE_VERSION


class DataQualityMonitor:
    def __init__(
        self,
        *,
        stale_after_seconds: float = 10.0,
        invalid_after_seconds: float = 60.0,
        maximum_latency_ms: float = 3_000.0,
    ) -> None:
        self.stale_after_seconds = stale_after_seconds
        self.invalid_after_seconds = invalid_after_seconds
        self.maximum_latency_ms = maximum_latency_ms
        self.states: dict[tuple[str, str, str], FeedQualityState] = {}
        self.incidents: deque[DataQualityIncident] = deque(maxlen=2_000)

    def observe(self, row: NormalizedObservation) -> FeedQualityState:
        key = (row.provider, row.instrument.canonical_id, row.observation_type)
        state = self.states.setdefault(
            key,
            FeedQualityState(row.provider, row.instrument.canonical_id, row.observation_type),
        )
        state.observations += 1
        state.last_provider_timestamp = max(
            state.last_provider_timestamp or row.provider_timestamp,
            row.provider_timestamp,
        )
        state.last_ingestion_timestamp = row.ingestion_timestamp
        state.latency_ms.append(row.latency_ms)
        mapping = {
            "DUPLICATE_EVENT": "duplicates",
            "SEQUENCE_GAP": "sequence_gaps",
            "OUT_OF_ORDER": "out_of_order",
            "NON_CANONICAL_VALUE": "normalization_errors",
        }
        for flag in row.quality_flags:
            attribute = mapping.get(flag)
            if attribute:
                setattr(state, attribute, getattr(state, attribute) + 1)
                severity = "CRITICAL" if flag in {"SEQUENCE_GAP", "NON_CANONICAL_VALUE"} else "WARN"
                self.incidents.append(
                    DataQualityIncident(
                        row.provider,
                        row.instrument.canonical_id,
                        row.observation_type,
                        flag,
                        severity,
                        row.ingestion_timestamp,
                        f"Normalizer emitted {flag} for {row.fingerprint[:12]}",
                    )
                )
        state.status = "DEGRADED" if row.quality_flags else "GOOD"
        return state

    def disconnected(
        self,
        provider: str,
        *,
        instrument_id: str = "*",
        observation_type: str = "*",
        detail: str = "provider disconnected",
        detected_at: datetime | None = None,
    ) -> None:
        detected_at = detected_at or datetime.now(timezone.utc)
        key = (provider, instrument_id, observation_type)
        state = self.states.setdefault(
            key, FeedQualityState(provider, instrument_id, observation_type)
        )
        state.disconnects += 1
        state.status = "INVALID"
        self.incidents.append(
            DataQualityIncident(
                provider,
                instrument_id,
                observation_type,
                "PROVIDER_DISCONNECT",
                "CRITICAL",
                detected_at,
                detail,
            )
        )

    def cross_provider_disagreement(
        self,
        observations: Iterable[NormalizedObservation],
        *,
        field: str,
        maximum_deviation_bps: float = 30.0,
    ) -> tuple[str, ...]:
        rows = [
            (row, float(row.values[field]))
            for row in observations
            if isinstance(row.values.get(field), (int, float)) and float(row.values[field]) > 0
        ]
        if len(rows) < 3:
            return ()
        reference = median(value for _, value in rows)
        bad: list[str] = []
        for row, value in rows:
            deviation = abs(value - reference) / reference * 10_000
            if deviation <= maximum_deviation_bps:
                continue
            bad.append(row.provider)
            self.incidents.append(
                DataQualityIncident(
                    row.provider,
                    row.instrument.canonical_id,
                    row.observation_type,
                    "CROSS_PROVIDER_DISAGREEMENT",
                    "WARN",
                    row.ingestion_timestamp,
                    f"{field} differs from robust provider median by {deviation:.1f} bps",
                )
            )
        return tuple(sorted(set(bad)))

    def snapshot(
        self,
        *,
        instrument_id: str,
        observation_type: str,
        now: datetime | None = None,
    ) -> DataQualitySnapshot:
        now = now or datetime.now(timezone.utc)
        rows = [
            state
            for (_, instrument, kind), state in self.states.items()
            if instrument in {instrument_id, "*"} and kind in {observation_type, "*"}
        ]
        stale: list[str] = []
        disconnected: list[str] = []
        component_scores: list[float] = []
        for state in rows:
            if state.status == "INVALID" and state.last_ingestion_timestamp is None:
                disconnected.append(state.provider)
                component_scores.append(0.0)
                continue
            if state.last_ingestion_timestamp is None:
                component_scores.append(0.0)
                continue
            age = max(0.0, (now - state.last_ingestion_timestamp).total_seconds())
            if age >= self.invalid_after_seconds:
                disconnected.append(state.provider)
                component_scores.append(0.0)
            elif age >= self.stale_after_seconds:
                stale.append(state.provider)
                component_scores.append(35.0)
            else:
                p95 = state.p95_latency_ms or 0.0
                latency_score = max(0.0, 100.0 - p95 / self.maximum_latency_ms * 50.0)
                error_rate = (
                    state.sequence_gaps
                    + state.out_of_order
                    + state.normalization_errors
                    + 0.25 * state.duplicates
                ) / max(1, state.observations)
                component_scores.append(max(0.0, latency_score - error_rate * 100.0))
        score = sum(component_scores) / len(component_scores) if component_scores else 0.0
        status = (
            "INVALID"
            if not rows or disconnected or score < 45
            else "DEGRADED"
            if stale or score < 72
            else "GOOD"
        )
        multiplier = 0.0 if status == "INVALID" else min(1.0, score / 100.0)
        recent = tuple(
            incident
            for incident in self.incidents
            if incident.instrument_id in {instrument_id, "*"}
            and incident.observation_type in {observation_type, "*"}
        )[-20:]
        return DataQualitySnapshot(
            status,
            round(score, 2),
            round(multiplier, 4),
            len(rows),
            tuple(sorted(set(stale))),
            tuple(sorted(set(disconnected))),
            recent,
            now,
        )
