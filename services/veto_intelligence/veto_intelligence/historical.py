from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from re import fullmatch
from typing import AsyncIterator, Mapping, Protocol

from .canonical import NormalizedObservation


HISTORICAL_PIPELINE_VERSION = "historical-replay-v1"


class HistoricalProvider(Protocol):
    provider_id: str

    async def observations(
        self, instrument_id: str, start: datetime, end: datetime
    ) -> AsyncIterator[NormalizedObservation]: ...


@dataclass(slots=True, frozen=True)
class ReplayWindow:
    train_start: datetime
    train_end: datetime
    validation_start: datetime
    validation_end: datetime
    test_start: datetime
    test_end: datetime

    def validate(self) -> None:
        ordered = (
            self.train_start,
            self.train_end,
            self.validation_start,
            self.validation_end,
            self.test_start,
            self.test_end,
        )
        if any(left >= right for left, right in zip(ordered, ordered[1:])):
            raise ValueError("Train, validation and test windows must be strictly ordered and non-overlapping")


def _utc(timestamp: datetime, field: str) -> datetime:
    if timestamp.utcoffset() is None:
        raise ValueError(f"{field} must be timezone-aware")
    return timestamp.astimezone(timezone.utc)


@dataclass(slots=True, frozen=True)
class ReplayEvidence:
    """Clock provenance for one archived version of a realized source record.

    The source clock records publication of this revision. Acquisition records
    receipt by VETO, and admission records when the validated version became
    available for feature computation. Use None for publication when only an
    estimate is available. The archive must bind the clocks and content digest
    to the exact revision read by the feature computation.
    """

    source_id: str
    record_id: str
    revision: str
    content_sha256: str
    observed_at: datetime
    published_at: datetime | None
    acquired_at: datetime
    admitted_at: datetime

    def __post_init__(self) -> None:
        for field in ("source_id", "record_id", "revision"):
            if not getattr(self, field).strip():
                raise ValueError(f"Replay evidence {field} is required")
        if fullmatch(r"[0-9a-fA-F]{64}", self.content_sha256) is None:
            raise ValueError("Replay evidence content_sha256 must be a SHA-256 hex digest")

        for field in ("observed_at", "published_at", "acquired_at", "admitted_at"):
            timestamp = getattr(self, field)
            if field != "published_at" or timestamp is not None:
                object.__setattr__(self, field, _utc(timestamp, field))

        if not self.observed_at <= self.acquired_at <= self.admitted_at:
            raise ValueError("Replay evidence requires observation <= acquisition <= admission")
        if self.published_at is not None and not self.observed_at <= self.published_at <= self.acquired_at:
            raise ValueError("Replay evidence requires observation <= publication <= acquisition")

    @classmethod
    def from_native_market_archive(cls, receipt: Mapping[str, object]) -> ReplayEvidence:
        """Import clocks from a Native observation already verified against its archive."""
        if (
            receipt.get("schema") != "native-market-archive-clock-v1"
            or receipt.get("source_id") != "binance_us"
        ):
            raise ValueError("Unsupported Native market archive clock receipt")
        if "published_at_ms" not in receipt or receipt["published_at_ms"] is not None:
            raise ValueError("Native REST archive receipt requires unknown source publication time")

        record_id = receipt.get("record_id")
        content_sha256 = receipt.get("content_sha256")
        if not isinstance(record_id, str) or not isinstance(content_sha256, str):
            raise ValueError("Native archive record identity and SHA-256 digest are required")

        epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)

        def timestamp(field: str) -> datetime:
            value = receipt.get(field)
            if type(value) is not int or not 1_000_000_000_000 <= value <= 253_402_300_799_999:
                raise ValueError(f"Native archive {field} must be an integer millisecond timestamp")
            return epoch + timedelta(milliseconds=value)

        return cls(
            source_id="binance_us",
            record_id=record_id,
            revision=content_sha256,
            content_sha256=content_sha256,
            observed_at=timestamp("observed_at_ms"),
            published_at=None,
            acquired_at=timestamp("acquired_at_ms"),
            admitted_at=timestamp("admitted_at_ms"),
        )


@dataclass(slots=True, frozen=True)
class ReplayDecisionInput:
    decision_at: datetime
    feature_cutoff: datetime
    observation_max_timestamp: datetime
    model_version: str
    feature_versions: tuple[str, ...]
    evidence: tuple[ReplayEvidence, ...] = ()

    def assert_no_lookahead(self, *, require_verified_availability: bool = False) -> None:
        """Validate the cutoff and, for verified replay, require every source version's clocks.

        Pass all records used by the feature set as evidence. Observation-only
        callers can omit evidence, but such inputs fail the verified check.
        """
        if require_verified_availability and not self.evidence:
            raise ValueError("Verified replay requires source availability evidence")

        decision_at = self.decision_at
        feature_cutoff = self.feature_cutoff
        observation_max = self.observation_max_timestamp
        if self.evidence:
            decision_at = _utc(decision_at, "decision_at")
            feature_cutoff = _utc(feature_cutoff, "feature_cutoff")
            observation_max = _utc(observation_max, "observation_max_timestamp")

        if feature_cutoff > decision_at:
            raise ValueError("Feature cutoff occurs after the historical decision")
        if observation_max > feature_cutoff:
            raise ValueError("Historical feature set contains post-cutoff observations")

        if self.evidence and max(record.observed_at for record in self.evidence) != observation_max:
            raise ValueError("Replay evidence must match the declared maximum observation timestamp")
        for record in self.evidence:
            if record.admitted_at > feature_cutoff:
                raise ValueError("Replay evidence became available after the feature cutoff")
            if require_verified_availability and record.published_at is None:
                raise ValueError("Verified replay requires the source publication time for every record")


@dataclass(slots=True, frozen=True)
class ValidationAssumptions:
    fee_bps: float
    slippage_bps: float
    latency_ms: float
    market_impact_model: str
    survivorship_policy: str
    universe_as_of: datetime
    random_seed: int

    def validate(self) -> None:
        if min(self.fee_bps, self.slippage_bps, self.latency_ms) < 0:
            raise ValueError("Cost and latency assumptions cannot be negative")
        if not self.survivorship_policy:
            raise ValueError("Survivorship policy must be explicit")


def walk_forward_windows(
    timestamps: list[datetime],
    *,
    train_size: int,
    validation_size: int,
    test_size: int,
    step: int | None = None,
) -> list[ReplayWindow]:
    if min(train_size, validation_size, test_size) <= 0:
        raise ValueError("All window sizes must be positive")
    step = step or test_size
    windows: list[ReplayWindow] = []
    total = train_size + validation_size + test_size
    for start in range(0, len(timestamps) - total + 1, step):
        train_end = start + train_size - 1
        validation_start = train_end + 1
        validation_end = validation_start + validation_size - 1
        test_start = validation_end + 1
        test_end = test_start + test_size - 1
        window = ReplayWindow(
            timestamps[start],
            timestamps[train_end],
            timestamps[validation_start],
            timestamps[validation_end],
            timestamps[test_start],
            timestamps[test_end],
        )
        window.validate()
        windows.append(window)
    return windows
