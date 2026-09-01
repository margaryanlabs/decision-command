from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from math import isfinite

from .similarity import HistoricalAnalogue, SimilarityResult


MEMORY_VERSION = "veto-decision-memory-v1"
MEMORY_SEMANTIC_SCOPE = "DESCRIPTIVE_ONLY"


@dataclass(frozen=True, slots=True)
class PublishedAnalogue:
    state_id: str
    rank: int
    similarity: float
    period: str
    signed_outcome_bps: float
    mfe_bps: float
    mae_bps: float
    observed_at: datetime
    outcome_horizon: str
    calculation_version: str
    lineage_reference: str


@dataclass(frozen=True, slots=True)
class DecisionMemorySnapshot:
    decision_id: str
    symbol: str
    observed_at: datetime
    valid_until: datetime
    decision: str
    direction: str
    trade_horizon: str
    outcome_horizon: str
    sample_size: int
    positive_outcome_share: float
    negative_outcome_share: float
    median_outcome_bps: float
    median_mfe_bps: float
    median_mae_bps: float
    expected_outcome_bps: float | None
    average_similarity: float
    confidence: str
    data_periods: tuple[str, ...]
    analogues: tuple[PublishedAnalogue, ...]
    similarity_methodology_version: str
    methodology_version: str = MEMORY_VERSION
    semantic_scope: str = MEMORY_SEMANTIC_SCOPE


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _finite(value: float | None) -> bool:
    return value is not None and not isinstance(value, bool) and isfinite(float(value))


def resolve_memory_outcome_horizon(trade_horizon: str) -> str | None:
    """Choose one already-measured outcome horizon for a trade horizon.

    A semantic trade horizon such as ``swing`` must never be compared with an outcome row
    just because their labels look similar; the mapping to the measured horizon is explicit.
    """
    return {
        "scalp": "5m",
        "5m": "5m",
        "15m": "15m",
        "1h": "1h",
        "4h": "4h",
        "24h": "24h",
        "swing": "24h",
    }.get(trade_horizon.strip().lower())


def _publishable_analogue(analogue: HistoricalAnalogue, *, outcome_horizon: str) -> PublishedAnalogue | None:
    if (
        analogue.observed_at is None
        or not analogue.outcome_horizon
        or analogue.outcome_horizon != outcome_horizon
        or not analogue.calculation_version
        or not analogue.lineage_reference
        or not analogue.period
        or analogue.rank < 1
        or not 0 <= analogue.similarity <= 1
        or not all(_finite(value) for value in (analogue.signed_outcome_bps, analogue.mfe_bps, analogue.mae_bps))
        or analogue.mfe_bps < 0
        or analogue.mae_bps < 0
    ):
        return None
    return PublishedAnalogue(
        state_id=analogue.state_id,
        rank=analogue.rank,
        similarity=analogue.similarity,
        period=analogue.period,
        signed_outcome_bps=analogue.signed_outcome_bps,
        mfe_bps=analogue.mfe_bps,
        mae_bps=analogue.mae_bps,
        observed_at=_utc(analogue.observed_at),
        outcome_horizon=analogue.outcome_horizon,
        calculation_version=analogue.calculation_version,
        lineage_reference=analogue.lineage_reference,
    )


def build_decision_memory_snapshot(
    *,
    decision_id: str,
    symbol: str,
    observed_at: datetime,
    valid_until: datetime,
    decision: str,
    direction: str,
    trade_horizon: str,
    outcome_horizon: str,
    similarity: SimilarityResult,
    minimum_unique_periods: int = 2,
    minimum_published_analogues: int = 3,
) -> DecisionMemorySnapshot | None:
    """Create a public-safe, descriptive memory snapshot or suppress it.

    The snapshot never grants trading, risk or execution authority. It is publishable only
    after similarity sample gates pass and the displayed analogues carry explicit historical
    timestamp, outcome methodology, horizon and lineage metadata. Its UI validity cannot
    outlive the source decision.
    """
    observed = _utc(observed_at)
    expires = _utc(valid_until)
    expected_outcome_horizon = resolve_memory_outcome_horizon(trade_horizon)
    if expires <= observed or expected_outcome_horizon is None or expected_outcome_horizon != outcome_horizon:
        return None
    if not decision_id.strip() or not symbol.strip() or not trade_horizon.strip():
        return None
    if decision not in {"ENTER", "WAIT", "REDUCE", "EXIT", "VETO"}:
        return None
    if direction not in {"LONG", "SHORT"}:
        return None
    if not similarity.available or similarity.descriptive_only is not True:
        return None
    if similarity.unique_periods < minimum_unique_periods or len(similarity.data_periods) < minimum_unique_periods:
        return None
    if similarity.confidence not in {"MODERATE", "HIGH"}:
        return None
    required_values = (
        similarity.positive_rate,
        similarity.negative_rate,
        similarity.median_outcome_bps,
        similarity.median_mfe_bps,
        similarity.median_mae_bps,
        similarity.average_similarity,
    )
    if not all(_finite(value) for value in required_values):
        return None
    if not (0 <= float(similarity.positive_rate) <= 100 and 0 <= float(similarity.negative_rate) <= 100):
        return None
    if not 0 <= float(similarity.average_similarity) <= 1:
        return None
    if float(similarity.median_mfe_bps) < 0 or float(similarity.median_mae_bps) < 0:
        return None
    if similarity.expected_outcome_bps is not None and not _finite(similarity.expected_outcome_bps):
        return None

    analogues = tuple(
        published
        for analogue in similarity.analogues
        if (published := _publishable_analogue(analogue, outcome_horizon=outcome_horizon)) is not None
    )
    if len(analogues) < minimum_published_analogues:
        return None

    return DecisionMemorySnapshot(
        decision_id=decision_id,
        symbol=symbol.upper(),
        observed_at=observed,
        valid_until=expires,
        decision=decision,
        direction=direction,
        trade_horizon=trade_horizon,
        outcome_horizon=outcome_horizon,
        sample_size=similarity.sample_size,
        positive_outcome_share=float(similarity.positive_rate),
        negative_outcome_share=float(similarity.negative_rate),
        median_outcome_bps=float(similarity.median_outcome_bps),
        median_mfe_bps=float(similarity.median_mfe_bps),
        median_mae_bps=float(similarity.median_mae_bps),
        expected_outcome_bps=None
        if similarity.expected_outcome_bps is None
        else float(similarity.expected_outcome_bps),
        average_similarity=float(similarity.average_similarity),
        confidence=similarity.confidence,
        data_periods=similarity.data_periods,
        analogues=analogues,
        similarity_methodology_version=similarity.methodology_version,
    )
