from __future__ import annotations

from typing import Any, Mapping, Sequence

from .kronos_provider import KronosForecast, normalize_kronos_forecast
from .narrative_provider import FinancialNarrativeAssessment, normalize_financial_narrative


def kronos_response_to_evidence(raw: Mapping[str, Any], *, evidence_reference: str):
    trajectory_raw = raw.get("trajectory")
    trajectory: Sequence[float] = (
        trajectory_raw
        if isinstance(trajectory_raw, Sequence) and not isinstance(trajectory_raw, (str, bytes))
        else ()
    )
    diagnostics_raw = raw.get("diagnostics")
    diagnostics = dict(diagnostics_raw) if isinstance(diagnostics_raw, Mapping) else {}
    return normalize_kronos_forecast(
        KronosForecast(
            direction_score=float(raw["direction_score"]),
            confidence=float(raw["confidence"]),
            uncertainty=float(raw["uncertainty"]),
            horizon=str(raw["horizon"]),
            trajectory=tuple(float(value) for value in trajectory),
            model_version=str(raw["model_version"]),
            diagnostics=diagnostics,
        ),
        evidence_reference=evidence_reference,
    )


def fingpt_response_to_evidence(raw: Mapping[str, Any], *, source_reference: str):
    assets_raw = raw.get("affected_assets")
    rationale_raw = raw.get("rationale")
    assets = (
        tuple(str(value) for value in assets_raw)
        if isinstance(assets_raw, Sequence) and not isinstance(assets_raw, (str, bytes))
        else ()
    )
    rationale = (
        tuple(str(value) for value in rationale_raw)
        if isinstance(rationale_raw, Sequence) and not isinstance(rationale_raw, (str, bytes))
        else ()
    )
    return normalize_financial_narrative(
        FinancialNarrativeAssessment(
            provider_model=str(raw["model_version"]),
            event_type=str(raw["event_type"]),
            direction_score=float(raw["direction_score"]),
            confidence=float(raw["confidence"]),
            magnitude=str(raw["magnitude"]),
            horizon=str(raw["horizon"]),
            novelty=str(raw["novelty"]),
            priced_state=str(raw["priced_state"]),
            affected_assets=assets,
            source_reference=source_reference,
            rationale=rationale,
        )
    )
