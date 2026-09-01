"""Point-in-time VETO research boundary for Qlib's StaticDataLoader.

No model is imported by the decision worker. No experiment output is an order,
an admission decision, or permission to promote a model.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime, timezone
from hashlib import sha256
import json
from math import isfinite
from types import MappingProxyType
from typing import Mapping, Sequence

from .feature_store import FeatureSnapshot, FeatureValue
from .research_factory import CostModel, purged_embargo_splits

QLIB_BOUNDARY_VERSION = "veto-qlib-boundary-v1"


@dataclass(frozen=True, slots=True)
class _ResearchSnapshot:
    instrument_id: str
    observed_at: datetime
    features: Mapping[str, FeatureValue]
    schema_version: str
    source_observation_ids: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class ResearchRow:
    snapshot: FeatureSnapshot | _ResearchSnapshot
    available_at: Mapping[str, datetime]
    label_end_at: datetime
    label_available_at: datetime
    label_return_bps: float
    label_version: str
    universe_as_of: datetime
    regime_version: str
    horizon: str
    data_scope: str


@dataclass(frozen=True, slots=True)
class ResearchDataset:
    rows: tuple[ResearchRow, ...]
    feature_names: tuple[str, ...]
    as_of: datetime
    fingerprint: str
    cost_model: CostModel

    @property
    def authority(self) -> str:
        return "RESEARCH_ONLY"

    def manifest(self) -> dict[str, object]:
        return {
            "boundary_version": QLIB_BOUNDARY_VERSION,
            "dataset_fingerprint": self.fingerprint,
            "as_of": self.as_of.isoformat(),
            "rows": len(self.rows),
            "features": list(self.feature_names),
            "feature_versions": {name: self.rows[0].snapshot.features[name].calculation_version for name in self.feature_names},
            "feature_schema_version": self.rows[0].snapshot.schema_version,
            "regime_version": self.rows[0].regime_version,
            "label_version": self.rows[0].label_version,
            "horizon": self.rows[0].horizon,
            "round_trip_cost_bps": self.cost_model.round_trip_bps,
            "authority": self.authority,
            "promotion": "EXISTING_SHADOW_AND_GOVERNANCE_REQUIRED",
        }


def _utc(value: datetime) -> datetime:
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("Research timestamps must be timezone-aware")
    return value.astimezone(timezone.utc)


def prepare_research_dataset(
    rows: Sequence[ResearchRow],
    *,
    feature_names: Sequence[str],
    as_of: datetime,
    cost_model: CostModel,
    minimum_feature_quality: float = 70.0,
) -> ResearchDataset:
    names = tuple(feature_names)
    cutoff = _utc(as_of)
    if not rows or not names or len(set(names)) != len(names):
        raise ValueError("Nonempty unique research features and rows are required")
    if not isfinite(minimum_feature_quality) or not 0 <= minimum_feature_quality <= 100:
        raise ValueError("Feature quality threshold must be in 0..100")
    cost = cost_model.round_trip_bps
    keys = set()
    versions = None
    payload = []
    # Freeze the selected inputs: a later feature-store mutation must not change
    # a dataset while leaving its fingerprint and experiment identity unchanged.
    frozen = [replace(row, snapshot=_ResearchSnapshot(
        row.snapshot.instrument_id, row.snapshot.observed_at,
        MappingProxyType(dict(row.snapshot.features)), row.snapshot.schema_version,
        tuple(row.snapshot.source_observation_ids)),
        available_at=MappingProxyType(dict(row.available_at))) for row in rows]
    ordered = sorted(frozen, key=lambda row: (_utc(row.snapshot.observed_at), row.snapshot.instrument_id))
    for row in ordered:
        snapshot = row.snapshot
        decision_at = _utc(snapshot.observed_at)
        key = (snapshot.instrument_id, decision_at)
        if not snapshot.instrument_id or key in keys:
            raise ValueError("Duplicate or missing instrument/time identity")
        keys.add(key)
        if row.data_scope not in {"PUBLIC_MARKET", "VETO_MARKET_DERIVED"}:
            raise ValueError("Private user data is outside this market-research adapter")
        if not (_utc(row.universe_as_of) <= decision_at < _utc(row.label_end_at)
                <= _utc(row.label_available_at) <= cutoff):
            raise ValueError("Universe or label violates point-in-time availability")
        if not isfinite(row.label_return_bps) or not row.label_version or not row.regime_version or not row.horizon:
            raise ValueError("Finite versioned label, regime and horizon are required")
        selected = {}
        lineage = {}
        for name in names:
            feature = snapshot.features.get(name)
            if feature is None or name not in row.available_at:
                raise ValueError("Every feature needs an explicit availability timestamp")
            if not _utc(feature.observed_at) <= _utc(row.available_at[name]) <= decision_at:
                raise ValueError("Feature was not available when the decision was made")
            if isinstance(feature.value, bool) or not isinstance(feature.value, (int, float)) or not isfinite(feature.value):
                raise ValueError("Research features must be finite numeric observations")
            if not isfinite(feature.quality) or not minimum_feature_quality <= feature.quality <= 100:
                raise ValueError("Feature quality is outside the research boundary")
            if not feature.calculation_version or not (feature.lineage_refs or snapshot.source_observation_ids):
                raise ValueError("Features require version and source lineage")
            selected[name] = feature.value
            lineage[name] = {
                "version": feature.calculation_version, "quality": feature.quality,
                "available_at": _utc(row.available_at[name]).isoformat(),
                "observed_at": _utc(feature.observed_at).isoformat(),
                "references": list(feature.lineage_refs or snapshot.source_observation_ids),
            }
        signature = (snapshot.schema_version, row.regime_version, row.label_version, row.horizon,
                     tuple(snapshot.features[name].calculation_version for name in names))
        if versions is not None and signature != versions:
            raise ValueError("Do not mix feature, label, horizon or regime methodologies")
        versions = signature
        payload.append({
            "instrument": snapshot.instrument_id, "datetime": decision_at.isoformat(),
            "universe_as_of": _utc(row.universe_as_of).isoformat(),
            "features": selected, "lineage": lineage, "versions": signature,
            "label": row.label_return_bps, "label_end": _utc(row.label_end_at).isoformat(),
            "label_available": _utc(row.label_available_at).isoformat(), "scope": row.data_scope,
        })
    fingerprint = sha256(json.dumps({
        "boundary": QLIB_BOUNDARY_VERSION, "as_of": cutoff.isoformat(), "cost_bps": cost,
        "minimum_feature_quality": minimum_feature_quality, "feature_names": names, "rows": payload,
    }, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
    return ResearchDataset(tuple(ordered), names, cutoff, fingerprint, cost_model)


def research_folds(
    dataset: ResearchDataset, *, train: int, test: int, purge: int = 1, embargo: int = 1,
) -> list[tuple[tuple[int, ...], tuple[int, ...]]]:
    """Split timestamps together across assets; purge labels unavailable at fit time."""
    calendar = sorted({_utc(row.snapshot.observed_at) for row in dataset.rows})
    folds = []
    for train_range, test_range in purged_embargo_splits(len(calendar), train=train, test=test, purge=purge, embargo=embargo):
        train_times = {calendar[index] for index in train_range}
        test_times = {calendar[index] for index in test_range}
        fit_at = min(test_times)
        training = tuple(index for index, row in enumerate(dataset.rows)
                         if _utc(row.snapshot.observed_at) in train_times
                         and _utc(row.label_available_at) < fit_at and _utc(row.label_end_at) < fit_at)
        testing = tuple(index for index, row in enumerate(dataset.rows) if _utc(row.snapshot.observed_at) in test_times)
        if training and testing:
            folds.append((training, testing))
    return folds


def qlib_frame(dataset: ResearchDataset):
    """Return a StaticDataLoader-compatible frame; pandas is an optional lab dependency.

    Labels are measured gross returns in basis points. Evaluate net returns with
    the manifest's explicit costs; train preprocessing only inside each fold.
    """
    try:
        import pandas as pd
    except ImportError as exc:
        raise RuntimeError("Install pandas in the isolated research environment") from exc
    index = pd.MultiIndex.from_tuples(
        [(_utc(row.snapshot.observed_at), row.snapshot.instrument_id) for row in dataset.rows],
        names=["datetime", "instrument"],
    )
    columns = pd.MultiIndex.from_tuples(
        [("feature", name) for name in dataset.feature_names] + [("label", "return_bps")]
    )
    return pd.DataFrame([
        [row.snapshot.features[name].value for name in dataset.feature_names] + [row.label_return_bps]
        for row in dataset.rows
    ], index=index, columns=columns).sort_index()
