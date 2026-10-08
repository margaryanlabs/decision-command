"""Canonical, immutable-by-value SHADOW market-state snapshot serialization.

This is a research payload to attach to a decision in a future, explicitly
reviewed persistence migration. No database writes or production hook exist.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime
from math import isfinite
from typing import Sequence

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False

HORIZONS = ("30s", "5m", "1h", "4h", "1d", "1w")


@dataclass(frozen=True)
class HorizonState:
    horizon: str
    regime_label: str | None
    state_strength_index: float | None
    evidence_coverage_index: float
    uncertainty_label: str
    observed_at: datetime
    available_at: datetime
    feature_version: str
    missing_domains: tuple[str, ...] = ()


@dataclass(frozen=True)
class ShadowMarketSnapshot:
    schema_version: str
    decision_id: str
    as_of: datetime
    states: tuple[HorizonState, ...]
    content_sha256: str
    production_decision_authority: bool = False


def create_shadow_snapshot(
    *, decision_id: str, as_of: datetime, states: Sequence[HorizonState]
) -> ShadowMarketSnapshot:
    if not decision_id.strip():
        raise ValueError("decision_id required")
    _aware(as_of, "as_of")
    if not states:
        raise ValueError("at least one observed horizon required")
    seen: set[str] = set()
    for state in states:
        if state.horizon not in HORIZONS or state.horizon in seen:
            raise ValueError("horizon must be supported and unique")
        seen.add(state.horizon)
        if not state.feature_version.strip() or not state.uncertainty_label.strip():
            raise ValueError("feature version and uncertainty label required")
        if state.state_strength_index is not None:
            _unit(state.state_strength_index, "state_strength_index")
        _unit(state.evidence_coverage_index, "evidence_coverage_index")
        if state.regime_label is None and state.state_strength_index is not None:
            raise ValueError("unobserved regime cannot have a strength index")
        if not isinstance(state.missing_domains, tuple) or len(set(state.missing_domains)) != len(state.missing_domains):
            raise ValueError("missing domains must be a unique tuple")
        _aware(state.observed_at, "observed_at")
        _aware(state.available_at, "available_at")
        if state.observed_at > state.available_at:
            raise ValueError("available_at cannot precede observed_at")
        if state.available_at > as_of:
            raise ValueError("future-available evidence is forbidden")
    ordered = tuple(sorted(states, key=lambda item: HORIZONS.index(item.horizon)))
    material = {
        "schema_version": "veto-shadow-belief-snapshot-v1",
        "decision_id": decision_id,
        "as_of": as_of.isoformat(),
        "research_status": RESEARCH_STATUS,
        "production_decision_authority": False,
        "states": [
            {
                "horizon": s.horizon,
                "regime_label": s.regime_label,
                "state_strength_index": s.state_strength_index,
                "evidence_coverage_index": s.evidence_coverage_index,
                "uncertainty_label": s.uncertainty_label,
                "observed_at": s.observed_at.isoformat(),
                "available_at": s.available_at.isoformat(),
                "feature_version": s.feature_version,
                "missing_domains": list(sorted(s.missing_domains)),
            }
            for s in ordered
        ],
    }
    canonical = json.dumps(material, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return ShadowMarketSnapshot(
        schema_version=material["schema_version"],
        decision_id=decision_id,
        as_of=as_of,
        states=ordered,
        content_sha256=hashlib.sha256(canonical.encode("utf-8")).hexdigest(),
    )


def snapshot_payload(snapshot: ShadowMarketSnapshot) -> dict[str, object]:
    """Make explicit SHADOW JSON envelope; persistence is deliberately absent."""
    return {
        "schema_version": snapshot.schema_version,
        "decision_id": snapshot.decision_id,
        "as_of": snapshot.as_of.isoformat(),
        "content_sha256": snapshot.content_sha256,
        "research_status": RESEARCH_STATUS,
        "production_decision_authority": False,
        "states": [
            {
                "horizon": s.horizon,
                "regime_label": s.regime_label,
                "state_strength_index": s.state_strength_index,
                "evidence_coverage_index": s.evidence_coverage_index,
                "uncertainty_label": s.uncertainty_label,
                "observed_at": s.observed_at.isoformat(),
                "available_at": s.available_at.isoformat(),
                "feature_version": s.feature_version,
                "missing_domains": list(sorted(s.missing_domains)),
            }
            for s in snapshot.states
        ],
    }


def _aware(value: datetime, name: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{name} must be timezone-aware")


def _unit(value: float, name: str) -> None:
    if not isfinite(value) or not 0 <= value <= 1:
        raise ValueError(f"{name} must be an index in [0, 1], not a probability")
