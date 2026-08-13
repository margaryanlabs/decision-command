from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import AsyncIterator, Protocol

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


@dataclass(slots=True, frozen=True)
class ReplayDecisionInput:
    decision_at: datetime
    feature_cutoff: datetime
    observation_max_timestamp: datetime
    model_version: str
    feature_versions: tuple[str, ...]

    def assert_no_lookahead(self) -> None:
        if self.feature_cutoff > self.decision_at:
            raise ValueError("Feature cutoff occurs after the historical decision")
        if self.observation_max_timestamp > self.feature_cutoff:
            raise ValueError("Historical feature set contains post-cutoff observations")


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
