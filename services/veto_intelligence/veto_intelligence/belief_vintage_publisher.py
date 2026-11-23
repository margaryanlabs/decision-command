"""Opt-in FUTURE-ONLY ClickHouse research publisher; not imported by live bot.

Research data becomes available at actual publication, NEVER at provider event
time or a guessed historical publication time. Only genuine source-lineaged
feature snapshots may enter these uncalibrated research tables.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from math import isfinite
from typing import Callable, Sequence

import httpx
from .feature_store import FeatureSnapshot
from .market_belief import FeatureAxis
from .regime import RegimeSnapshot
from .belief_capture_journal import ResearchCapture, journal_row, make_research_capture

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


@dataclass(frozen=True)
class VintagePublication:
    instrument_id: str
    horizon: str
    as_of: datetime
    feature_rows: int
    regime_row_written: bool
    status: str
    production_decision_authority: bool = False


class BeliefVintagePublisher:
    """Only use in a separately launched, explicitly enabled observer."""

    def __init__(
        self, *, endpoint: str, database: str, username: str, password: str,
        started_at: datetime, enabled: bool = False,
        maximum_lag_seconds: float = 30.0,
        clock: Callable[[], datetime] | None = None,
        legacy_nonatomic_writes_enabled: bool = False,
    ):
        if not endpoint.startswith(("https://", "http://")):
            raise ValueError("explicit ClickHouse endpoint required")
        if not database or not database.replace("_", "").isalnum():
            raise ValueError("invalid ClickHouse database")
        _aware(started_at)
        if not isfinite(maximum_lag_seconds) or maximum_lag_seconds <= 0:
            raise ValueError("positive publication-lag limit required")
        self.endpoint, self.database = endpoint, database
        self.username, self.password = username, password
        self.started_at, self.enabled = started_at, enabled
        self.maximum_lag_seconds = maximum_lag_seconds
        self.legacy_nonatomic_writes_enabled = legacy_nonatomic_writes_enabled
        self.clock = clock or (lambda: datetime.now(timezone.utc))

    async def publish(
        self, *, features: FeatureSnapshot, regime: RegimeSnapshot,
        horizon: str, episode_id: str, source_feature_reference: str,
        axes: Sequence[FeatureAxis],
    ) -> VintagePublication:
        if not self.enabled:
            raise RuntimeError("research publication must be explicitly enabled")
        if not self.legacy_nonatomic_writes_enabled:
            raise RuntimeError("legacy two-table research capture disabled; use atomic capture journal")
        now = self.clock()
        _aware(now)
        if now < self.started_at:
            raise ValueError("clock precedes collector start")
        if not features.instrument_id.strip() or not horizon.strip() or not episode_id.strip():
            raise ValueError("exact instrument/horizon/episode required")
        # Reject unverifiable/reused source IDs: the identifier must encode
        # the exact original regime observation timestamp and instrument.
        if not source_feature_reference.startswith(features.instrument_id + ":"):
            raise ValueError("source feature reference must bind instrument")
        if regime.observed_at.isoformat() not in source_feature_reference:
            raise ValueError("source feature reference must bind regime timestamp")
        if not source_feature_reference.strip() or not regime.primary.strip() or not regime.model_version.strip():
            raise ValueError("original regime and source-feature identity required")
        if not axes or len({axis.name for axis in axes}) != len(axes):
            raise ValueError("unique research feature axes required")
        if any(not axis.name.strip() or not axis.domain.strip() for axis in axes):
            raise ValueError("feature axis and domain required")
        for stamp in (features.observed_at, regime.observed_at):
            _aware(stamp)
            if stamp < self.started_at or stamp > now:
                raise ValueError("historical backfill or future event is forbidden")
            if (now - stamp).total_seconds() > self.maximum_lag_seconds:
                raise ValueError("cannot publish stale snapshots as fresh evidence")
        if abs((features.observed_at - regime.observed_at).total_seconds()) > 5:
            raise ValueError("feature and regime snapshots are not time-aligned")
        rows = []
        for axis in axes:
            item = features.features.get(axis.name)
            if item is None:
                continue
            _aware(item.observed_at)
            if item.observed_at < self.started_at or item.observed_at > now:
                raise ValueError("feature vintage predates collector or lies in future")
            if (now - item.observed_at).total_seconds() > self.maximum_lag_seconds:
                continue
            if not item.lineage_refs or any(not ref.strip() for ref in item.lineage_refs):
                continue
            if not item.calculation_version.strip():
                continue
            if not isfinite(item.quality) or not 0 <= item.quality <= 100:
                raise ValueError("invalid original feature quality")
            if item.value is not None and (
                isinstance(item.value, bool) or
                not isinstance(item.value, (int, float)) or not isfinite(item.value)
            ):
                continue
            rows.append({
                "instrument_id": features.instrument_id, "horizon": horizon,
                "episode_id": episode_id, "feature_name": axis.name,
                "domain": axis.domain, "feature_value": item.value,
                "observed_at": _ts(item.observed_at), "available_at": _ts(now),
                "lineage_reference": json.dumps(sorted(item.lineage_refs)),
                "calculation_version": item.calculation_version,
                "quality_index": item.quality / 100.0,
            })
        if not rows:
            return VintagePublication(features.instrument_id, horizon, now, 0, False,
                                      "NO_FRESH_VERIFIABLE_SOURCE_FEATURES")
        label = {
            "instrument_id": features.instrument_id, "horizon": horizon,
            "episode_id": episode_id, "primary_regime": regime.primary,
            "observed_at": _ts(now), "available_at": _ts(now),
            "model_version": regime.model_version,
            "feature_snapshot_reference": source_feature_reference,
        }
        async with httpx.AsyncClient(auth=(self.username, self.password), timeout=15) as client:
            await _insert(client, self.endpoint, self.database, "research_feature_vintages", rows)
            # On partial failure the missing label prevents the incomplete
            # feature-only slice from becoming a training observation.
            await _insert(client, self.endpoint, self.database, "research_regime_vintages", [label])
        return VintagePublication(features.instrument_id, horizon, now, len(rows), True,
                                  "FUTURE_ONLY_OBSERVED_UNVALIDATED")


def prepare_atomic_capture(
    publisher: BeliefVintagePublisher,
    *,
    features: FeatureSnapshot,
    regime: RegimeSnapshot,
    horizon: str,
    episode_id: str,
    source_feature_reference: str,
    axes: Sequence[FeatureAxis],
) -> ResearchCapture:
    """Freeze an immutable, single-insert research capture before any I/O.

    The caller must persist this frozen object in a separate outbox before
    attempting any retry; rebuilding with a later clock would be treated
    as conflicting research history. No real trading authority is granted.
    """
    if not publisher.enabled:
        raise RuntimeError("research publication must be explicitly enabled")
    if not features.instrument_id.strip():
        raise ValueError("original instrument required")
    if not regime.primary.strip() or not regime.model_version.strip():
        raise ValueError("original regime label and model version required")
    if not axes or len({axis.name for axis in axes}) != len(axes):
        raise ValueError("unique research feature axes required")
    if any(not axis.name.strip() or not axis.domain.strip() for axis in axes):
        raise ValueError("feature axis and domain required")
    _aware(features.observed_at)
    _aware(regime.observed_at)
    if abs((features.observed_at - regime.observed_at).total_seconds()) > 5:
        raise ValueError("regime and feature event times not aligned")
    captured_at = publisher.clock()
    _aware(captured_at)
    values = []
    for axis in axes:
        item = features.features.get(axis.name)
        if item is None:
            continue
        if not item.lineage_refs or any(not ref.strip() for ref in item.lineage_refs):
            continue
        if not item.calculation_version.strip():
            continue
        if item.value is not None and (
            isinstance(item.value, bool) or
            not isinstance(item.value, (int, float)) or
            not isfinite(item.value)
        ):
            continue
        if not isfinite(item.quality) or not 0 <= item.quality <= 100:
            raise ValueError("original quality must be within [0,100]")
        values.append({
            "name": axis.name, "domain": axis.domain,
            "calculation_version": item.calculation_version,
            "lineage_references": list(item.lineage_refs),
            "observed_at": item.observed_at, "value": item.value,
            "quality_index": item.quality / 100.0,
        })
    return make_research_capture(
        instrument_id=features.instrument_id, horizon=horizon,
        episode_id=episode_id, regime=regime.primary,
        regime_model_version=regime.model_version,
        source_feature_reference=source_feature_reference,
        event_observed_at=regime.observed_at,
        collector_started_at=publisher.started_at,
        captured_at=captured_at, features=values,
        max_lag_seconds=publisher.maximum_lag_seconds,
    )


async def publish_frozen_atomic_capture(
    publisher: BeliefVintagePublisher, capture: ResearchCapture
) -> VintagePublication:
    """One ClickHouse write; re-use exactly the SAME frozen capture for retries."""
    if not publisher.enabled:
        raise RuntimeError("research publication must be explicitly enabled")
    _aware(capture.available_at)
    if capture.available_at < publisher.started_at:
        raise ValueError("capture predates the publisher's observer start")
    now = publisher.clock()
    _aware(now)
    if capture.available_at > now:
        raise ValueError("cannot publish an observation from the future")
    archived = journal_row(capture)
    async with httpx.AsyncClient(auth=(publisher.username, publisher.password), timeout=15) as client:
        await _insert(client, publisher.endpoint, publisher.database, "research_belief_capture_journal", [archived])
    return VintagePublication(
        capture.instrument_id, capture.horizon, capture.available_at,
        capture.feature_count, True, "ATOMIC_RESEARCH_JOURNAL_UNVALIDATED",
    )


async def _insert(client: httpx.AsyncClient, endpoint: str, database: str,
                  table: str, rows: list[dict]) -> None:
    if table not in {"research_feature_vintages", "research_regime_vintages", "research_belief_capture_journal"}:
        raise ValueError("production tables cannot be written by research publisher")
    response = await client.post(
        endpoint, params={"database": database, "query": f"INSERT INTO {table} FORMAT JSONEachRow"},
        content="\n".join(json.dumps(row, allow_nan=False, separators=(",", ":"))
                          for row in rows).encode(),
        headers={"Content-Type": "application/x-ndjson"},
    )
    response.raise_for_status()


def _ts(value: datetime) -> str:
    _aware(value)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]


def _aware(value: datetime) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("research timestamps must be timezone-aware")
