"""Research-only market cognition metrics.

This module has **no production decision or execution authority**.  It is an
isolated implementation surface for SHADOW experiments.  In particular:

* bounded outputs are indices, not probabilities;
* empirical calibration must happen out of sample before any promotion;
* callers must provide point-in-time inputs and preserve their availability
  timestamps;
* importing this module from the live admission or execution path is forbidden
  until a separately reviewed promotion changes ``RESEARCH_STATUS``.

The functions deliberately use the standard library.  This keeps the shadow
calculations reproducible in the worker and in offline research jobs.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from math import isfinite, sqrt
from typing import Mapping, Sequence


RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


class ShadowAdmissionState(StrEnum):
    """Non-authoritative result of the shadow self-inhibition policy."""

    NO_TRADE = "NO_TRADE"
    REVIEW = "REVIEW"
    ELIGIBLE_FOR_SHADOW = "ELIGIBLE_FOR_SHADOW"


@dataclass(frozen=True)
class StructuralTensionResult:
    mahalanobis_squared: float
    normalized_distance: float
    tension_index: float
    dimensions: int


@dataclass(frozen=True)
class CoherenceResult:
    mahalanobis_squared: float
    normalized_distance: float
    contradiction_index: float
    signed_contributions: Mapping[str, float]


@dataclass(frozen=True)
class EvidenceIndependenceResult:
    model_count: int
    effective_independent_evidence: float
    independence_ratio: float


@dataclass(frozen=True)
class LiquidityFragilityResult:
    positive_curvature_bps: float
    maximum_marginal_impact_bps: float
    executable_fraction: float
    fragility_index: float


@dataclass(frozen=True)
class UncertaintyBudgetResult:
    burden_index: float
    quadratic_burden: float
    component_contributions: Mapping[str, float]


@dataclass(frozen=True)
class NoTradeAssessment:
    state: ShadowAdmissionState
    pressure_index: float
    hard_reasons: tuple[str, ...]
    review_reasons: tuple[str, ...]
    production_decision_authority: bool = False


@dataclass(frozen=True)
class ImpactPoint:
    """Estimated result of executing ``notional`` against an observed book."""

    notional: float
    impact_bps: float
    fill_ratio: float = 1.0


def structural_tension(
    current: Mapping[str, float],
    history: Sequence[Mapping[str, float]],
    *,
    features: Sequence[str] | None = None,
    shrinkage: float = 0.25,
    ridge: float = 1e-6,
) -> StructuralTensionResult:
    """Measure distance from a point-in-time empirical equilibrium.

    ``history`` must contain only observations that were available before the
    current observation.  Covariance shrinkage prevents a small or correlated
    state vector from producing an unstable inverse.  ``tension_index`` is a
    monotone display transform, not a chi-square probability.
    """

    if not history:
        raise ValueError("history must not be empty")
    keys = tuple(features or sorted(current))
    if not keys:
        raise ValueError("at least one feature is required")
    rows = [_vector(row, keys) for row in history]
    point = _vector(current, keys)
    mean = [sum(row[i] for row in rows) / len(rows) for i in range(len(keys))]
    covariance = _shrunk_covariance(rows, mean, shrinkage=shrinkage, ridge=ridge)
    inverse = _invert(covariance)
    residual = [value - centre for value, centre in zip(point, mean, strict=True)]
    distance_squared = max(0.0, _quadratic_form(residual, inverse))
    normalized = sqrt(distance_squared / len(keys))
    return StructuralTensionResult(
        mahalanobis_squared=distance_squared,
        normalized_distance=normalized,
        tension_index=_bounded_transform(normalized),
        dimensions=len(keys),
    )


def coherence_break(
    observed: Mapping[str, float],
    expected: Mapping[str, float],
    covariance: Sequence[Sequence[float]],
    *,
    features: Sequence[str] | None = None,
    ridge: float = 1e-6,
) -> CoherenceResult:
    """Measure a multivariate contradiction against an expected relationship.

    The expected values and residual covariance must be estimated on an earlier
    window.  Signed contributions are an audit decomposition of the quadratic
    distance; they are not additive causal effects.
    """

    keys = tuple(features or sorted(set(observed) & set(expected)))
    if not keys:
        raise ValueError("observed and expected must share at least one feature")
    matrix = _regularize_square_matrix(covariance, len(keys), ridge=ridge)
    inverse = _invert(matrix)
    residual = [observed[key] - expected[key] for key in keys]
    precision_weighted = _matvec(inverse, residual)
    distance_squared = max(
        0.0,
        sum(value * weighted for value, weighted in zip(residual, precision_weighted, strict=True)),
    )
    normalized = sqrt(distance_squared / len(keys))
    if distance_squared <= 1e-15:
        contributions = {key: 0.0 for key in keys}
    else:
        contributions = {
            key: residual[i] * precision_weighted[i] / distance_squared
            for i, key in enumerate(keys)
        }
    return CoherenceResult(
        mahalanobis_squared=distance_squared,
        normalized_distance=normalized,
        contradiction_index=_bounded_transform(normalized),
        signed_contributions=contributions,
    )


def effective_independent_evidence(
    weights: Sequence[float],
    error_correlation: Sequence[Sequence[float]],
) -> EvidenceIndependenceResult:
    """Return the correlation-adjusted number of independent model votes.

    For non-negative evidence weights ``w`` and an estimated model error
    correlation matrix ``R``:

        N_eff = (sum(w))^2 / (w.T @ R @ w)

    Five perfectly correlated models therefore count as one piece of evidence;
    five equal, uncorrelated models count as five.  Error correlations must be
    estimated exclusively from resolved out-of-sample forecasts.
    """

    if not weights:
        raise ValueError("at least one model weight is required")
    clean_weights = [_finite_non_negative(value, "weight") for value in weights]
    if sum(clean_weights) <= 0:
        raise ValueError("at least one model weight must be positive")
    matrix = _validate_correlation(error_correlation, len(clean_weights))
    denominator = _quadratic_form(clean_weights, matrix)
    if denominator <= 0:
        raise ValueError("error correlation must produce positive portfolio variance")
    effective = (sum(clean_weights) ** 2) / denominator
    effective = min(float(len(clean_weights)), max(1.0, effective))
    return EvidenceIndependenceResult(
        model_count=len(clean_weights),
        effective_independent_evidence=effective,
        independence_ratio=effective / len(clean_weights),
    )


def liquidity_fragility(points: Sequence[ImpactPoint]) -> LiquidityFragilityResult:
    """Measure nonlinear deterioration of a size/impact curve.

    Notional is normalized by the largest requested size.  Positive second
    differences represent an impact curve that steepens as size increases.
    Missing fill capacity contributes a separate penalty.  The output is a
    same-book snapshot (coincident); resilience requires repeated snapshots.
    """

    if len(points) < 3:
        raise ValueError("at least three impact points are required")
    ordered = sorted(points, key=lambda point: point.notional)
    if any(point.notional <= 0 for point in ordered):
        raise ValueError("notional must be positive")
    if any(not 0 <= point.fill_ratio <= 1 for point in ordered):
        raise ValueError("fill_ratio must be in [0, 1]")
    if any(point.impact_bps < 0 or not isfinite(point.impact_bps) for point in ordered):
        raise ValueError("impact_bps must be finite and non-negative")
    if any(left.notional == right.notional for left, right in zip(ordered, ordered[1:])):
        raise ValueError("notional points must be unique")

    scale = ordered[-1].notional
    x = [point.notional / scale for point in ordered]
    y = [point.impact_bps for point in ordered]
    slopes = [(y[i] - y[i - 1]) / (x[i] - x[i - 1]) for i in range(1, len(x))]
    curvature = []
    for i in range(1, len(slopes)):
        midpoint_delta = ((x[i + 1] + x[i]) - (x[i] + x[i - 1])) / 2.0
        curvature.append((slopes[i] - slopes[i - 1]) / midpoint_delta)
    positive_curvature = sum(max(value, 0.0) for value in curvature) / len(curvature)
    executable_fraction = sum(
        (x[i] - (x[i - 1] if i else 0.0)) * ordered[i].fill_ratio
        for i in range(len(ordered))
    )
    capacity_penalty = max(0.0, 1.0 - executable_fraction)
    curvature_burden = positive_curvature / max(25.0, max(y))
    pressure = curvature_burden + 3.0 * capacity_penalty
    return LiquidityFragilityResult(
        positive_curvature_bps=positive_curvature,
        maximum_marginal_impact_bps=max(slopes),
        executable_fraction=min(1.0, max(0.0, executable_fraction)),
        fragility_index=_bounded_transform(pressure),
    )


def uncertainty_budget(
    components: Mapping[str, float],
    *,
    weights: Mapping[str, float] | None = None,
    dependence: Sequence[Sequence[float]] | None = None,
) -> UncertaintyBudgetResult:
    """Aggregate heterogeneous uncertainty without adding fake probabilities.

    Each component is a normalized diagnostic in ``[0, 1]``.  They are not
    mutually exclusive probabilities, so simple addition is invalid.  We use a
    quadratic burden with an explicit dependence matrix and expose its Euler
    decomposition.  The bounded burden is an inhibition index only.
    """

    if not components:
        raise ValueError("at least one uncertainty component is required")
    names = tuple(sorted(components))
    values = []
    for name in names:
        value = _finite_unit(components[name], name)
        weight = 1.0 if weights is None else _finite_non_negative(weights.get(name, 1.0), name)
        values.append(value * weight)
    matrix = (
        [[1.0 for _ in names] for _ in names]
        if dependence is None
        else _validate_correlation(dependence, len(names))
    )
    weighted = _matvec(matrix, values)
    burden_squared = max(0.0, sum(value * item for value, item in zip(values, weighted, strict=True)))
    burden = sqrt(burden_squared)
    if burden_squared <= 1e-15:
        contributions = {name: 0.0 for name in names}
    else:
        contributions = {
            name: values[i] * weighted[i] / burden_squared for i, name in enumerate(names)
        }
    return UncertaintyBudgetResult(
        burden_index=_bounded_transform(burden),
        quadratic_burden=burden,
        component_contributions=contributions,
    )


def no_trade_assessment(
    *,
    data_quality: float,
    evidence_age_seconds: float,
    maximum_age_seconds: float,
    expected_edge_bps: float | None,
    execution_cost_bps: float | None,
    model_health: float,
    ood_index: float,
    regime_transition_index: float,
    disagreement_index: float,
    liquidity_fragility_index: float,
    event_risk_index: float,
    portfolio_concentration_index: float,
    cost_buffer_bps: float = 2.0,
) -> NoTradeAssessment:
    """Build a conservative, shadow-only self-inhibition assessment.

    This is intentionally not named ``no_trade_probability``: no labelled
    frequency calibration exists yet.  Hard reasons are deterministic safety
    failures.  The pressure index ranks softer review cases for shadow study.
    """

    data_quality = _finite_unit(data_quality, "data_quality")
    model_health = _finite_unit(model_health, "model_health")
    diagnostics = {
        "data": 1.0 - data_quality,
        "model": 1.0 - model_health,
        "ood": _finite_unit(ood_index, "ood_index"),
        "regime": _finite_unit(regime_transition_index, "regime_transition_index"),
        "disagreement": _finite_unit(disagreement_index, "disagreement_index"),
        "liquidity": _finite_unit(liquidity_fragility_index, "liquidity_fragility_index"),
        "event": _finite_unit(event_risk_index, "event_risk_index"),
        "portfolio": _finite_unit(portfolio_concentration_index, "portfolio_concentration_index"),
    }
    if maximum_age_seconds <= 0:
        raise ValueError("maximum_age_seconds must be positive")
    if evidence_age_seconds < 0 or not isfinite(evidence_age_seconds):
        raise ValueError("evidence_age_seconds must be finite and non-negative")

    hard: list[str] = []
    review: list[str] = []
    if data_quality < 0.70:
        hard.append("DATA_QUALITY_BELOW_FLOOR")
    if evidence_age_seconds > maximum_age_seconds:
        hard.append("STALE_EVIDENCE")
    if model_health < 0.60:
        hard.append("MODEL_HEALTH_BELOW_FLOOR")
    if ood_index >= 0.85:
        hard.append("EXTREME_OUT_OF_DISTRIBUTION_STATE")
    if event_risk_index >= 0.90:
        hard.append("EXTREME_EVENT_RISK")
    if expected_edge_bps is None or execution_cost_bps is None:
        hard.append("UNOBSERVED_NET_EDGE")
    elif expected_edge_bps <= execution_cost_bps + cost_buffer_bps:
        hard.append("EDGE_DOES_NOT_CLEAR_EXECUTION_COST")

    review_thresholds = {
        "REGIME_TRANSITION": regime_transition_index,
        "MODEL_DISAGREEMENT": disagreement_index,
        "LIQUIDITY_FRAGILITY": liquidity_fragility_index,
        "PORTFOLIO_CONCENTRATION": portfolio_concentration_index,
    }
    review.extend(name for name, value in review_thresholds.items() if value >= 0.65)
    pressure = uncertainty_budget(diagnostics).burden_index
    if hard:
        state = ShadowAdmissionState.NO_TRADE
    elif review or pressure >= 0.80:
        state = ShadowAdmissionState.REVIEW
    else:
        state = ShadowAdmissionState.ELIGIBLE_FOR_SHADOW
    return NoTradeAssessment(
        state=state,
        pressure_index=pressure,
        hard_reasons=tuple(hard),
        review_reasons=tuple(review),
    )


def _vector(row: Mapping[str, float], keys: Sequence[str]) -> list[float]:
    missing = [key for key in keys if key not in row]
    if missing:
        raise ValueError(f"missing features: {', '.join(missing)}")
    values = [float(row[key]) for key in keys]
    if not all(isfinite(value) for value in values):
        raise ValueError("feature values must be finite")
    return values


def _shrunk_covariance(
    rows: Sequence[Sequence[float]],
    mean: Sequence[float],
    *,
    shrinkage: float,
    ridge: float,
) -> list[list[float]]:
    if not 0 <= shrinkage <= 1:
        raise ValueError("shrinkage must be in [0, 1]")
    if ridge <= 0:
        raise ValueError("ridge must be positive")
    dimensions = len(mean)
    denominator = max(1, len(rows) - 1)
    sample = [[0.0 for _ in range(dimensions)] for _ in range(dimensions)]
    for row in rows:
        residual = [value - centre for value, centre in zip(row, mean, strict=True)]
        for i in range(dimensions):
            for j in range(dimensions):
                sample[i][j] += residual[i] * residual[j] / denominator
    diagonal_scale = sum(sample[i][i] for i in range(dimensions)) / dimensions
    diagonal_scale = max(diagonal_scale, ridge)
    return [
        [
            (1.0 - shrinkage) * sample[i][j]
            + (shrinkage * diagonal_scale if i == j else 0.0)
            + (ridge if i == j else 0.0)
            for j in range(dimensions)
        ]
        for i in range(dimensions)
    ]


def _regularize_square_matrix(
    matrix: Sequence[Sequence[float]],
    size: int,
    *,
    ridge: float,
) -> list[list[float]]:
    if len(matrix) != size or any(len(row) != size for row in matrix):
        raise ValueError(f"matrix must be {size}x{size}")
    if ridge <= 0:
        raise ValueError("ridge must be positive")
    result = [[float(value) for value in row] for row in matrix]
    if not all(isfinite(value) for row in result for value in row):
        raise ValueError("matrix values must be finite")
    for i in range(size):
        for j in range(size):
            if abs(result[i][j] - result[j][i]) > 1e-8:
                raise ValueError("matrix must be symmetric")
    _require_psd(result)
    for i in range(size):
        result[i][i] += ridge
    return result


def _validate_correlation(
    matrix: Sequence[Sequence[float]],
    size: int,
) -> list[list[float]]:
    result = _regularize_square_matrix(matrix, size, ridge=1e-12)
    for i in range(size):
        if abs(result[i][i] - 1.0) > 1e-8:
            raise ValueError("correlation diagonal must equal one")
        result[i][i] = 1.0
        for value in result[i]:
            if not -1.0 <= value <= 1.0:
                raise ValueError("correlations must be in [-1, 1]")
    # A complete semidefinite factorization is required: diagonal and a few
    # hand-picked probes cannot rule out dangerous negative eigenmodes.
    _require_psd(result)
    return result


def _require_psd(matrix: Sequence[Sequence[float]]) -> None:
    """Check all quadratic modes via pivotless semidefinite LDL factorization.

    A correlation/covariance matrix can have every individual pair inside
    valid bounds yet still have a negative eigenvalue. Chosen-direction
    probes are insufficient. A zero pivot requires zero conditional
    off-diagonal residuals; otherwise the matrix is indefinite.
    """
    size = len(matrix)
    scale = max(1.0, *(abs(matrix[i][i]) for i in range(size)))
    tol = 1e-10 * scale
    lower = [[0.0 for _ in range(size)] for _ in range(size)]
    diagonal = [0.0 for _ in range(size)]
    for col in range(size):
        pivot = matrix[col][col] - sum(
            lower[col][k] * lower[col][k] * diagonal[k]
            for k in range(col)
        )
        if pivot < -tol:
            raise ValueError("matrix must be positive semidefinite")
        if pivot <= tol:
            diagonal[col] = 0.0
        else:
            diagonal[col] = pivot
            lower[col][col] = 1.0
        for row in range(col + 1, size):
            residual = matrix[row][col] - sum(
                lower[row][k] * lower[col][k] * diagonal[k]
                for k in range(col)
            )
            if diagonal[col] == 0.0:
                if abs(residual) > tol:
                    raise ValueError("matrix must be positive semidefinite")
            else:
                lower[row][col] = residual / diagonal[col]


def _invert(matrix: Sequence[Sequence[float]]) -> list[list[float]]:
    size = len(matrix)
    augmented = [
        [float(value) for value in row]
        + [1.0 if i == j else 0.0 for j in range(size)]
        for i, row in enumerate(matrix)
    ]
    for column in range(size):
        pivot = max(range(column, size), key=lambda row: abs(augmented[row][column]))
        if abs(augmented[pivot][column]) <= 1e-15:
            raise ValueError("matrix is singular")
        augmented[column], augmented[pivot] = augmented[pivot], augmented[column]
        divisor = augmented[column][column]
        augmented[column] = [value / divisor for value in augmented[column]]
        for row in range(size):
            if row == column:
                continue
            factor = augmented[row][column]
            augmented[row] = [
                value - factor * pivot_value
                for value, pivot_value in zip(augmented[row], augmented[column], strict=True)
            ]
    return [row[size:] for row in augmented]


def _matvec(matrix: Sequence[Sequence[float]], vector: Sequence[float]) -> list[float]:
    return [sum(value * item for value, item in zip(row, vector, strict=True)) for row in matrix]


def _quadratic_form(vector: Sequence[float], matrix: Sequence[Sequence[float]]) -> float:
    transformed = _matvec(matrix, vector)
    return sum(value * item for value, item in zip(vector, transformed, strict=True))


def _bounded_transform(value: float) -> float:
    """Monotone map to [0, 1); deliberately not presented as probability."""

    value = max(0.0, value)
    return value / (1.0 + value)


def _finite_unit(value: float, name: str) -> float:
    value = float(value)
    if not isfinite(value) or not 0.0 <= value <= 1.0:
        raise ValueError(f"{name} must be finite and in [0, 1]")
    return value


def _finite_non_negative(value: float, name: str) -> float:
    value = float(value)
    if not isfinite(value) or value < 0.0:
        raise ValueError(f"{name} must be finite and non-negative")
    return value
