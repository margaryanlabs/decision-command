from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from .regime_model_governance import MarketRegime


class RegimeObservationState(StrEnum):
    CONFIRMED = "CONFIRMED"
    TRANSITION = "TRANSITION"
    UNKNOWN = "UNKNOWN"


@dataclass(frozen=True)
class RegimeObservation:
    candidate: MarketRegime | None
    confidence: Decimal
    timestamp_s: int


@dataclass(frozen=True)
class RegimeHysteresisConfig:
    confirmation_count: int = 3
    minimum_confidence: Decimal = Decimal("0.70")
    high_confidence_override: Decimal = Decimal("0.92")
    cooldown_seconds: int = 300
    maximum_gap_seconds: int = 120

    def __post_init__(self) -> None:
        if self.confirmation_count < 2:
            raise ValueError("confirmation_count must be >= 2")
        if not Decimal("0") < self.minimum_confidence <= Decimal("1"):
            raise ValueError("minimum_confidence must be within (0,1]")
        if not self.minimum_confidence <= self.high_confidence_override <= Decimal("1"):
            raise ValueError("high_confidence_override must be >= minimum_confidence and <= 1")
        if self.cooldown_seconds < 0 or self.maximum_gap_seconds <= 0:
            raise ValueError("invalid timing thresholds")


@dataclass(frozen=True)
class RegimeHysteresisResult:
    active_regime: MarketRegime | None
    state: RegimeObservationState
    candidate_regime: MarketRegime | None
    confirmation_progress: int
    reason_codes: tuple[str, ...]


class RegimeHysteresis:
    def __init__(self, *, active_regime: MarketRegime | None = None, config: RegimeHysteresisConfig | None = None) -> None:
        self.active_regime = active_regime
        self.config = config or RegimeHysteresisConfig()
        self._candidate: MarketRegime | None = None
        self._candidate_count = 0
        self._last_observation_s: int | None = None
        self._last_transition_s: int | None = None

    def observe(self, observation: RegimeObservation) -> RegimeHysteresisResult:
        if not Decimal("0") <= observation.confidence <= Decimal("1"):
            raise ValueError("confidence must be within 0..1")
        if self._last_observation_s is not None and observation.timestamp_s < self._last_observation_s:
            raise ValueError("regime observations must be monotonic")

        reasons: list[str] = []
        if self._last_observation_s is not None and observation.timestamp_s - self._last_observation_s > self.config.maximum_gap_seconds:
            self._candidate = None
            self._candidate_count = 0
            reasons.append("OBSERVATION_GAP_RESET")
        self._last_observation_s = observation.timestamp_s

        if observation.candidate is None:
            self._candidate = None
            self._candidate_count = 0
            return RegimeHysteresisResult(self.active_regime, RegimeObservationState.UNKNOWN, None, 0, tuple(reasons + ["NO_CANDIDATE_REGIME"]))

        if observation.confidence < self.config.minimum_confidence:
            self._candidate = None
            self._candidate_count = 0
            return RegimeHysteresisResult(self.active_regime, RegimeObservationState.UNKNOWN, observation.candidate, 0, tuple(reasons + ["CONFIDENCE_BELOW_THRESHOLD"]))

        if observation.candidate == self.active_regime:
            self._candidate = None
            self._candidate_count = 0
            return RegimeHysteresisResult(self.active_regime, RegimeObservationState.CONFIRMED, observation.candidate, 0, tuple(reasons + ["ACTIVE_REGIME_RECONFIRMED"]))

        if self._last_transition_s is not None and observation.timestamp_s - self._last_transition_s < self.config.cooldown_seconds and observation.confidence < self.config.high_confidence_override:
            return RegimeHysteresisResult(self.active_regime, RegimeObservationState.TRANSITION, observation.candidate, self._candidate_count, tuple(reasons + ["TRANSITION_COOLDOWN_ACTIVE"]))

        if self._candidate != observation.candidate:
            self._candidate = observation.candidate
            self._candidate_count = 1
        else:
            self._candidate_count += 1

        required = 1 if observation.confidence >= self.config.high_confidence_override else self.config.confirmation_count
        if self._candidate_count < required:
            return RegimeHysteresisResult(self.active_regime, RegimeObservationState.TRANSITION, observation.candidate, self._candidate_count, tuple(reasons + ["AWAITING_CONFIRMATIONS"]))

        self.active_regime = observation.candidate
        self._last_transition_s = observation.timestamp_s
        self._candidate = None
        self._candidate_count = 0
        return RegimeHysteresisResult(self.active_regime, RegimeObservationState.CONFIRMED, observation.candidate, required, tuple(reasons + ["REGIME_TRANSITION_CONFIRMED"]))
