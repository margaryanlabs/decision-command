from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_propagation import CrossAssetEdge

TransmissionWindow = Literal["EARLY", "IN_WINDOW", "LATE", "ALREADY_PRICED", "INSUFFICIENT"]


@dataclass(frozen=True)
class TransmissionSample:
    source_impulse_bps: Decimal
    target_impulse_bps: Decimal
    realized_lag_steps: int


@dataclass(frozen=True)
class CrossAssetTransmissionProfile:
    source_asset: str
    target_asset: str
    expected_beta: Decimal
    expected_lag_steps: Decimal
    lag_tolerance_steps: Decimal
    amplitude_tolerance: Decimal
    sample_size: int
    confidence: Decimal


@dataclass(frozen=True)
class CrossAssetTransmissionAssessment:
    state: TransmissionWindow
    expected_target_bps: Decimal
    realized_target_bps: Decimal
    completion_ratio: Decimal
    expected_lag_steps: Decimal
    elapsed_steps: Decimal
    remaining_lag_steps: Decimal
    size_multiplier: Decimal
    reason: str


def fit_transmission_profile(
    edge: CrossAssetEdge,
    samples: Sequence[TransmissionSample],
    *,
    min_samples: int = 12,
) -> CrossAssetTransmissionProfile:
    """Estimate conservative downstream amplitude and lag from SHADOW/PAPER episodes.

    This is descriptive temporal calibration, not proof of economic causality. Extreme
    source moves close to zero are excluded from beta estimation to avoid unstable ratios.
    """
    usable = [s for s in samples if abs(s.source_impulse_bps) >= Decimal("0.5") and s.realized_lag_steps >= 0]
    if not usable:
        return CrossAssetTransmissionProfile(
            edge.source_asset,
            edge.target_asset,
            Decimal("0"),
            Decimal(edge.lag_steps),
            Decimal("1"),
            Decimal("0.50"),
            0,
            Decimal("0"),
        )

    betas = [s.target_impulse_bps / s.source_impulse_bps for s in usable]
    lags = [Decimal(s.realized_lag_steps) for s in usable]
    beta_mean = sum(betas, Decimal("0")) / Decimal(len(betas))
    lag_mean = sum(lags, Decimal("0")) / Decimal(len(lags))

    beta_dev = sum((abs(x - beta_mean) for x in betas), Decimal("0")) / Decimal(len(betas))
    lag_dev = sum((abs(x - lag_mean) for x in lags), Decimal("0")) / Decimal(len(lags))

    sample_conf = min(Decimal("1"), Decimal(len(usable)) / Decimal(max(min_samples, 1)))
    stability = max(Decimal("0"), Decimal("1") - min(Decimal("1"), beta_dev / (abs(beta_mean) + Decimal("0.25"))))
    confidence = min(Decimal("1"), edge.confidence * Decimal("0.5") + sample_conf * Decimal("0.3") + stability * Decimal("0.2"))

    return CrossAssetTransmissionProfile(
        edge.source_asset,
        edge.target_asset,
        beta_mean,
        lag_mean,
        max(Decimal("1"), lag_dev + Decimal("0.5")),
        max(Decimal("0.20"), min(Decimal("0.75"), beta_dev + Decimal("0.20"))),
        len(usable),
        confidence,
    )


def assess_transmission_window(
    profile: CrossAssetTransmissionProfile,
    *,
    source_impulse_bps: Decimal,
    realized_target_bps: Decimal,
    elapsed_steps: Decimal,
    min_confidence: Decimal = Decimal("0.55"),
    already_priced_ratio: Decimal = Decimal("0.90"),
    overextension_ratio: Decimal = Decimal("1.20"),
) -> CrossAssetTransmissionAssessment:
    """Decide whether a downstream propagation trade is early, live, or too late to chase."""
    if profile.sample_size < 6 or profile.confidence < min_confidence or profile.expected_beta == 0:
        return CrossAssetTransmissionAssessment(
            "INSUFFICIENT",
            Decimal("0"),
            realized_target_bps,
            Decimal("0"),
            profile.expected_lag_steps,
            elapsed_steps,
            Decimal("0"),
            Decimal("0"),
            "transmission profile lacks enough stable evidence",
        )

    expected = source_impulse_bps * profile.expected_beta
    if expected == 0:
        return CrossAssetTransmissionAssessment(
            "INSUFFICIENT", Decimal("0"), realized_target_bps, Decimal("0"), profile.expected_lag_steps, elapsed_steps, Decimal("0"), Decimal("0"), "expected downstream impulse is zero"
        )

    # A sign disagreement is not a late opportunity; it invalidates the propagation path.
    if realized_target_bps != 0 and (realized_target_bps > 0) != (expected > 0):
        return CrossAssetTransmissionAssessment(
            "LATE", expected, realized_target_bps, Decimal("0"), profile.expected_lag_steps, elapsed_steps, Decimal("0"), Decimal("0"), "target impulse has moved against the calibrated propagation direction"
        )

    completion = abs(realized_target_bps) / max(abs(expected), Decimal("0.0001"))
    remaining = profile.expected_lag_steps - elapsed_steps
    late_cutoff = profile.expected_lag_steps + profile.lag_tolerance_steps

    if completion >= overextension_ratio:
        return CrossAssetTransmissionAssessment(
            "ALREADY_PRICED", expected, realized_target_bps, completion, profile.expected_lag_steps, elapsed_steps, max(Decimal("0"), remaining), Decimal("0"), "downstream move already exceeds calibrated transmission amplitude; chasing is blocked"
        )
    if completion >= already_priced_ratio:
        return CrossAssetTransmissionAssessment(
            "ALREADY_PRICED", expected, realized_target_bps, completion, profile.expected_lag_steps, elapsed_steps, max(Decimal("0"), remaining), Decimal("0"), "most of the calibrated downstream move is already realized"
        )
    if elapsed_steps > late_cutoff:
        return CrossAssetTransmissionAssessment(
            "LATE", expected, realized_target_bps, completion, profile.expected_lag_steps, elapsed_steps, Decimal("0"), Decimal("0"), "expected propagation window has expired"
        )
    if elapsed_steps < max(Decimal("0"), profile.expected_lag_steps - profile.lag_tolerance_steps):
        return CrossAssetTransmissionAssessment(
            "EARLY", expected, realized_target_bps, completion, profile.expected_lag_steps, elapsed_steps, max(Decimal("0"), remaining), Decimal("0.25"), "propagation window has not fully opened; SHADOW observation only"
        )

    multiplier = max(Decimal("0.10"), min(Decimal("1"), Decimal("1") - completion))
    return CrossAssetTransmissionAssessment(
        "IN_WINDOW", expected, realized_target_bps, completion, profile.expected_lag_steps, elapsed_steps, max(Decimal("0"), remaining), multiplier, "downstream transmission is inside the calibrated lag/amplitude window"
    )
