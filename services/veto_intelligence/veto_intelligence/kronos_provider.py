from __future__ import annotations

from dataclasses import dataclass, field
from typing import Mapping, Sequence

from .multimodel_evidence import ModelEvidence

KRONOS_PROVIDER_VERSION = "kronos-provider-v2-diagnostics"


@dataclass(frozen=True, slots=True)
class Kline:
    open: float
    high: float
    low: float
    close: float
    volume: float


@dataclass(frozen=True, slots=True)
class KronosForecast:
    direction_score: float
    confidence: float
    uncertainty: float
    horizon: str
    trajectory: tuple[float, ...]
    model_version: str
    diagnostics: Mapping[str, object] = field(default_factory=dict)


def normalize_kronos_forecast(
    forecast: KronosForecast,
    *,
    evidence_reference: str,
) -> ModelEvidence:
    """Convert a Kronos forecast to VETO's read-only evidence contract.

    The concrete Kronos runtime is intentionally injected outside this module so
    VETO remains deployable when optional model weights/GPU dependencies are absent.
    Diagnostics are preserved as evidence metadata, but never become decision,
    risk or execution authority.
    """
    if not -1.0 <= float(forecast.direction_score) <= 1.0:
        raise ValueError("Kronos direction_score must be within -1..1")
    if not 0.0 <= float(forecast.confidence) <= 100.0:
        raise ValueError("Kronos confidence must be within 0..100")
    if not 0.0 <= float(forecast.uncertainty) <= 1.0:
        raise ValueError("Kronos uncertainty must be within 0..1")
    if not forecast.model_version.strip() or not forecast.horizon.strip():
        raise ValueError("Kronos model_version and horizon are required")
    if not evidence_reference.strip():
        raise ValueError("evidence_reference is required")

    return ModelEvidence(
        provider="KRONOS",
        model_version=forecast.model_version,
        signal_name="market_sequence_forecast",
        direction_score=float(forecast.direction_score),
        confidence=float(forecast.confidence),
        uncertainty=float(forecast.uncertainty),
        horizon=forecast.horizon,
        evidence_reference=evidence_reference,
        metadata={
            "trajectory": list(forecast.trajectory),
            "diagnostics": dict(forecast.diagnostics),
            "provider_contract": KRONOS_PROVIDER_VERSION,
            "grants_decision_authority": False,
            "grants_execution_authority": False,
        },
    )


def direction_from_returns(returns: Sequence[float]) -> float:
    """Stable bounded helper for adapters that receive sampled Kronos trajectories."""
    if not returns:
        raise ValueError("at least one return sample is required")
    mean = sum(float(value) for value in returns) / len(returns)
    return max(-1.0, min(1.0, mean))
