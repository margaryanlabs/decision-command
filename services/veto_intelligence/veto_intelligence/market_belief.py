"""SHADOW-only multi-horizon regime-belief research baseline.

This is a transparent *trained* categorical hidden-regime filter with diagonal
Gaussian emissions, domain-level evidence de-duplication, and Markov transitions.
Labels may come from VETO's heuristic regime classifier. Consequently the
posterior-like normalized model weights are NOT calibrated probabilities,
not a causal world model, and not decision/execution authority.

Each horizon is a separately trained instance. No automatic cross-horizon
reinforcement or guessed/missing market evidence is allowed.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from math import exp, isfinite, log, sqrt
from typing import Mapping, Sequence

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False
CALIBRATION_STATUS = "UNVALIDATED_HEURISTIC_REGIME_LABELS"


class BeliefStatus(StrEnum):
    MODEL_IMPLIED_SHADOW = "MODEL_IMPLIED_SHADOW"
    UNAVAILABLE_NO_FRESH_EVIDENCE = "UNAVAILABLE_NO_FRESH_EVIDENCE"


@dataclass(frozen=True)
class FeatureAxis:
    name: str
    domain: str


@dataclass(frozen=True)
class LabelledState:
    episode_id: str
    regime: str
    horizon: str
    observed_at: datetime
    available_at: datetime
    features: Mapping[str, float | None]
    feature_available_at: Mapping[str, datetime]
    feature_lineage: Mapping[str, str]
    # Required for replay; absent values are rejected by the fitter.
    # Default preserves constructor compatibility with historical fixtures.
    feature_observed_at: Mapping[str, datetime] = field(default_factory=dict)


@dataclass(frozen=True)
class ObservedFeature:
    name: str
    value: float
    observed_at: datetime
    available_at: datetime
    lineage_reference: str
    quality_index: float = 1.0


@dataclass(frozen=True)
class RegimeBeliefModel:
    horizon: str
    step_seconds: int
    regimes: tuple[str, ...]
    axes: tuple[FeatureAxis, ...]
    initial_weights: tuple[float, ...]
    transition_weights: tuple[tuple[float, ...], ...]
    emission_means: tuple[tuple[float, ...], ...]
    emission_variances: tuple[tuple[float, ...], ...]
    sample_counts: tuple[int, ...]
    transition_counts: tuple[int, ...]
    trained_until: datetime
    model_version: str
    calibration_status: str = CALIBRATION_STATUS
    production_decision_authority: bool = False


@dataclass(frozen=True)
class RegimeBelief:
    status: BeliefStatus
    horizon: str
    as_of: datetime
    model_version: str
    regime_weights: tuple[tuple[str, float], ...]
    leading_regime: str | None
    strength_index: float | None
    model_entropy_index: float | None
    evidence_coverage_index: float
    used_features: tuple[str, ...]
    missing_domains: tuple[str, ...]
    latest_observed_at: datetime | None
    latest_available_at: datetime | None
    calibration_status: str = CALIBRATION_STATUS
    production_decision_authority: bool = False


@dataclass(frozen=True)
class RegimeSurvival:
    status: BeliefStatus
    horizon: str
    horizon_steps: int
    as_of: datetime
    model_version: str
    survival_model_weight: float | None
    first_exit_destination_weights: tuple[tuple[str, float], ...]
    calibration_status: str = CALIBRATION_STATUS
    production_decision_authority: bool = False


def fit_shadow_regime_model(
    rows: Sequence[LabelledState],
    *,
    horizon: str,
    step_seconds: int,
    axes: Sequence[FeatureAxis],
    regimes: Sequence[str],
    trained_until: datetime,
    model_version: str,
    minimum_regime_samples: int = 8,
    minimum_transitions_per_regime: int = 2,
    transition_smoothing: float = 1.0,
    variance_shrinkage: float = 0.25,
) -> RegimeBeliefModel:
    """Fit historical state labels with no post-cutoff or gap-bridging data.

    All feature moments, regime base rates and Markov transition estimates
    are derived only from the input training window. Callers must provide
    historical point-in-time labels, not outcomes resolved after the cutoff.
    Episode boundaries prevent accidental overnight/venue transitions.
    """
    _aware(trained_until, "trained_until")
    if step_seconds <= 0 or minimum_regime_samples < 3 or minimum_transitions_per_regime < 1:
        raise ValueError("positive step and sufficient sample/transition floors required")
    if not model_version.strip() or not horizon.strip():
        raise ValueError("model version and horizon required")
    if not isfinite(transition_smoothing) or transition_smoothing <= 0:
        raise ValueError("transition_smoothing must be positive")
    if not isfinite(variance_shrinkage) or not 0 <= variance_shrinkage <= 1:
        raise ValueError("variance_shrinkage must be within [0,1]")

    labels = tuple(regimes)
    specs = tuple(axes)
    if len(labels) < 2 or len(set(labels)) != len(labels) or any(not label.strip() for label in labels):
        raise ValueError("at least two unique nonempty regime labels required")
    if not specs or len(set(axis.name for axis in specs)) != len(specs):
        raise ValueError("unique feature axes required")
    if any(not axis.name.strip() or not axis.domain.strip() for axis in specs):
        raise ValueError("every feature must name a domain")
    membership = {name: i for i, name in enumerate(labels)}
    by_regime: list[list[LabelledState]] = [[] for _ in labels]
    episodes: dict[str, list[LabelledState]] = {}
    for row in rows:
        if row.horizon != horizon or row.regime not in membership or not row.episode_id.strip():
            raise ValueError("training row has invalid horizon, regime or episode")
        _aware(row.observed_at, "training observed_at")
        _aware(row.available_at, "training available_at")
        if row.available_at < row.observed_at:
            raise ValueError("label available before its observation")
        # Training windows are immutable: reject, never silently include a
        # record whose label would not yet be available in this fold.
        if row.available_at > trained_until:
            raise ValueError("training data not available at its cutoff")
        for name, value in row.features.items():
            if value is None:
                continue
            if not isfinite(value):
                raise ValueError("training features must be finite")
            if name not in row.feature_available_at:
                raise ValueError("feature available_at is required for every nonmissing historical value")
            source_at = row.feature_available_at[name]
            original_at = row.feature_observed_at.get(name)
            _aware(source_at, "feature available_at")
            if original_at is None:
                raise ValueError("original feature observed_at is mandatory for point-in-time training")
            _aware(original_at, "original feature observed_at")
            if original_at > source_at or source_at > row.observed_at:
                raise ValueError("training feature observation/publication ordering is invalid")
            if not row.feature_lineage.get(name, "").strip():
                raise ValueError("historical feature source lineage is required")
        by_regime[membership[row.regime]].append(row)
        episodes.setdefault(row.episode_id, []).append(row)
    sample_counts = tuple(len(group) for group in by_regime)
    if min(sample_counts, default=0) < minimum_regime_samples:
        raise ValueError("insufficient samples in one or more regimes")

    # Use only adjacent observations in the same labelled episode with a
    # genuinely observed gap near the configured horizon.
    counts = [[0 for _ in labels] for _ in labels]
    steps_from = [0 for _ in labels]
    for sequence in episodes.values():
        sorted_rows = sorted(sequence, key=lambda item: item.observed_at)
        if any(a.observed_at == b.observed_at for a, b in zip(sorted_rows, sorted_rows[1:])):
            raise ValueError("ambiguous duplicate episode timestamps")
        for prior, later in zip(sorted_rows, sorted_rows[1:]):
            gap = (later.observed_at - prior.observed_at).total_seconds()
            if not 0.75 * step_seconds <= gap <= 1.25 * step_seconds:
                continue
            i, j = membership[prior.regime], membership[later.regime]
            counts[i][j] += 1
            steps_from[i] += 1
    if min(steps_from, default=0) < minimum_transitions_per_regime:
        raise ValueError("insufficient adjacent transitions in one or more regimes")
    transition = tuple(
        tuple((count + transition_smoothing) / (steps_from[i] + transition_smoothing * len(labels))
              for count in counts[i])
        for i in range(len(labels))
    )
    priors = tuple(n / len(rows) for n in sample_counts)

    # Diagonal Gaussian baseline. Shrink tiny within-regime variances towards
    # a pooled variance; no leaked global full-sample moments.
    all_values = [[float(row.features[axis.name]) for row in rows
                   if row.features.get(axis.name) is not None] for axis in specs]
    means: list[list[float]] = [[] for _ in labels]
    variances: list[list[float]] = [[] for _ in labels]
    for k, axis in enumerate(specs):
        values = all_values[k]
        if len(values) < 3:
            raise ValueError(f"not enough observed training values for {axis.name}")
        global_mean = sum(values) / len(values)
        pooled_var = sum((v - global_mean) ** 2 for v in values) / len(values)
        floor = max(1e-8, pooled_var * 1e-4)
        for j, group in enumerate(by_regime):
            observed = [float(row.features[axis.name]) for row in group
                        if row.features.get(axis.name) is not None]
            if len(observed) < 3:
                raise ValueError(f"insufficient per-regime support for {axis.name}")
            mean = sum(observed) / len(observed)
            var = sum((v - mean) ** 2 for v in observed) / len(observed)
            means[j].append(mean)
            variances[j].append(max(floor, (1 - variance_shrinkage) * var
                                        + variance_shrinkage * pooled_var))
    return RegimeBeliefModel(
        horizon=horizon, step_seconds=step_seconds, regimes=labels, axes=specs,
        initial_weights=priors, transition_weights=transition,
        emission_means=tuple(tuple(row) for row in means),
        emission_variances=tuple(tuple(row) for row in variances),
        sample_counts=sample_counts, transition_counts=tuple(steps_from),
        trained_until=trained_until, model_version=model_version,
    )


def filter_shadow_belief(
    model: RegimeBeliefModel,
    observations: Sequence[ObservedFeature],
    *,
    as_of: datetime,
    max_age_seconds: float,
    previous: RegimeBelief | None = None,
    elapsed_steps: int = 1,
    minimum_quality_index: float = 0.6,
) -> RegimeBelief:
    """One Markov prediction and availability-aware emission update.

    The displayed weights are model-implied conditional *indices*, not
    empirically calibrated regime probabilities. Feature contributions are
    averaged within each domain to prevent arbitrary feature multiplication
    from masquerading as new independent domains.
    """
    _aware(as_of, "as_of")
    if as_of <= model.trained_until:
        raise ValueError("filter timestamp must be strictly after training cutoff")
    if elapsed_steps < 1 or elapsed_steps > 288:
        raise ValueError("elapsed_steps outside supported research horizon")
    if not isfinite(max_age_seconds) or max_age_seconds <= 0:
        raise ValueError("positive freshness limit required")
    if not isfinite(minimum_quality_index) or not 0 <= minimum_quality_index <= 1:
        raise ValueError("invalid quality floor")
    if previous is not None:
        if previous.model_version != model.model_version or previous.horizon != model.horizon:
            raise ValueError("previous belief must use the same horizon and model version")
        if previous.as_of >= as_of:
            raise ValueError("belief timestamps must move forward")
        if previous.as_of <= model.trained_until:
            raise ValueError("previous belief predates the trained model")
        if previous.status is BeliefStatus.MODEL_IMPLIED_SHADOW:
            previous_weights = dict(previous.regime_weights)
            if (
                set(previous_weights) != set(model.regimes)
                or any(not isfinite(value) or value < 0 or value > 1
                       for value in previous_weights.values())
                or abs(sum(previous_weights.values()) - 1) > 1e-6
            ):
                raise ValueError("previous belief carries invalid model weights")
            if (
                previous.latest_available_at is None
                or previous.latest_available_at > previous.as_of
                or previous.latest_observed_at is None
                or previous.latest_observed_at > previous.as_of
            ):
                raise ValueError("previous belief contains post-cutoff evidence")
        actual_interval_seconds = (as_of - previous.as_of).total_seconds()
        expected_interval_seconds = elapsed_steps * model.step_seconds
        if abs(actual_interval_seconds - expected_interval_seconds) > 0.25 * model.step_seconds:
            raise ValueError("previous belief elapsed_steps does not match event-time gap")

    known = {axis.name: axis.domain for axis in model.axes}
    evidence: dict[str, ObservedFeature] = {}
    for item in observations:
        if item.name not in known:
            raise ValueError(f"unknown feature {item.name}")
        if item.name in evidence:
            raise ValueError("duplicate features cannot be double-counted")
        _aware(item.observed_at, "observed_at")
        _aware(item.available_at, "available_at")
        if item.available_at < item.observed_at:
            raise ValueError("evidence available before it was observed")
        if not isfinite(item.value) or not isfinite(item.quality_index):
            raise ValueError("non-finite feature value or quality")
        if not 0 <= item.quality_index <= 1:
            raise ValueError("quality must be in [0,1]")
        evidence[item.name] = item

    used: list[ObservedFeature] = []
    missing = set()
    domain_names = {axis.domain for axis in model.axes}
    for axis in model.axes:
        item = evidence.get(axis.name)
        if (item is None or item.available_at > as_of or
            item.observed_at > as_of or
            (as_of - item.observed_at).total_seconds() > max_age_seconds or
            (as_of - item.available_at).total_seconds() > max_age_seconds or
            item.quality_index < minimum_quality_index or not item.lineage_reference.strip()):
            missing.add(axis.domain)
            continue
        used.append(item)
    covered = {known[item.name] for item in used}
    missing = domain_names - covered
    coverage = len(covered) / len(domain_names)
    common = dict(
        horizon=model.horizon, as_of=as_of, model_version=model.model_version,
        evidence_coverage_index=coverage,
        used_features=tuple(sorted(item.name for item in used)),
        missing_domains=tuple(sorted(missing)),
    )
    if not used:
        return RegimeBelief(
            status=BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE,
            regime_weights=(), leading_regime=None,
            strength_index=None, model_entropy_index=None,
            latest_observed_at=None, latest_available_at=None,
            **common,
        )

    if previous is not None and previous.status is BeliefStatus.MODEL_IMPLIED_SHADOW:
        last = dict(previous.regime_weights)
        base = tuple(last[regime] for regime in model.regimes)
    else:
        base = model.initial_weights
    for _ in range(elapsed_steps):
        base = tuple(sum(base[i] * model.transition_weights[i][j]
                         for i in range(len(base)))
                     for j in range(len(base)))

    log_scores = [log(max(value, 1e-300)) for value in base]
    for j in range(len(model.regimes)):
        by_domain: dict[str, list[float]] = {}
        for k, axis in enumerate(model.axes):
            item = next((r for r in used if r.name == axis.name), None)
            if item is None:
                continue
            var = model.emission_variances[j][k]
            mean = model.emission_means[j][k]
            residual = (item.value - mean) ** 2 / var
            loglikelihood = -0.5 * (log(var) + residual)
            by_domain.setdefault(axis.domain, []).append(loglikelihood * item.quality_index)
        log_scores[j] += sum(sum(values) / len(values) for values in by_domain.values())
    maximum = max(log_scores)
    normalized = [exp(value - maximum) for value in log_scores]
    denom = sum(normalized)
    weights = tuple(value / denom for value in normalized)
    leader = max(range(len(weights)), key=lambda i: weights[i])
    entropy = -sum(weight * log(weight) for weight in weights if weight > 0) / log(len(weights))
    return RegimeBelief(
        status=BeliefStatus.MODEL_IMPLIED_SHADOW,
        regime_weights=tuple(zip(model.regimes, weights)),
        leading_regime=model.regimes[leader],
        strength_index=weights[leader],
        model_entropy_index=entropy,
        latest_observed_at=max(item.observed_at for item in used),
        latest_available_at=max(item.available_at for item in used),
        **common,
    )


def project_shadow_regime_survival(
    model: RegimeBeliefModel, belief: RegimeBelief, *, steps: int
) -> RegimeSurvival:
    """First-exit, competing-destination Markov survival *model weights*.

    A path that exits the starting regime and later returns counts as exited.
    This is deliberately distinct from P(R[t+h] = R[t]); none of these
    weights can be presented to traders as calibrated probabilities.
    """
    if belief.model_version != model.model_version or belief.horizon != model.horizon:
        raise ValueError("model/belief mismatch")
    if steps < 1 or steps > 288:
        raise ValueError("unsupported projection step count")
    if belief.status is not BeliefStatus.MODEL_IMPLIED_SHADOW:
        return RegimeSurvival(
            status=BeliefStatus.UNAVAILABLE_NO_FRESH_EVIDENCE,
            horizon=model.horizon, horizon_steps=steps, as_of=belief.as_of,
            model_version=model.model_version, survival_model_weight=None,
            first_exit_destination_weights=(),
        )
    current = dict(belief.regime_weights)
    survival = 0.0
    destinations = [0.0 for _ in model.regimes]
    for i, regime in enumerate(model.regimes):
        p_stay = model.transition_weights[i][i]
        no_exit = p_stay ** steps
        survival += current[regime] * no_exit
        first_exit = current[regime] * (1 - no_exit)
        if p_stay < 1:
            for j in range(len(model.regimes)):
                if j != i:
                    destinations[j] += first_exit * model.transition_weights[i][j] / (1 - p_stay)
    return RegimeSurvival(
        status=BeliefStatus.MODEL_IMPLIED_SHADOW,
        horizon=model.horizon, horizon_steps=steps, as_of=belief.as_of,
        model_version=model.model_version, survival_model_weight=survival,
        first_exit_destination_weights=tuple(zip(model.regimes, destinations)),
    )


def _aware(value: datetime, name: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{name} must have timezone information")
