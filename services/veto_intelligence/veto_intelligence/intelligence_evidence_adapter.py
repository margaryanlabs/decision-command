from __future__ import annotations

from datetime import datetime, timezone
from typing import Iterable, Mapping
from uuid import UUID, uuid5

from .external_context import ContextObservation
from .intelligence_officer import Evidence, Hypothesis, IntelligenceMission


EVIDENCE_NAMESPACE = UUID("8b245c50-9103-45cc-8d51-7a798f2823de")


def _stable_evidence_id(mission_id: str, source: str, marker: str, observed_at: datetime) -> str:
    bucket = observed_at.astimezone(timezone.utc).replace(microsecond=0).isoformat()
    return str(uuid5(EVIDENCE_NAMESPACE, f"{mission_id}:{source}:{marker}:{bucket}"))


def _hypothesis_links(
    hypotheses: Iterable[Hypothesis],
    *,
    true_markers: Iterable[str] = (),
    false_markers: Iterable[str] = (),
) -> tuple[tuple[str, ...], tuple[str, ...]]:
    true_set = set(true_markers)
    false_set = set(false_markers)
    support: list[str] = []
    contradict: list[str] = []
    for row in hypotheses:
        expected_true = set(row.expected_if_true)
        expected_false = set(row.expected_if_false)
        if expected_true & true_set or expected_false & false_set:
            support.append(row.hypothesis_id)
        if expected_false & true_set or expected_true & false_set:
            contradict.append(row.hypothesis_id)
    return tuple(dict.fromkeys(support)), tuple(dict.fromkeys(contradict))


def _numeric(features: Mapping[str, object], name: str) -> float | None:
    value = features.get(name)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value)


def evidence_from_market_features(
    mission: IntelligenceMission,
    hypotheses: Iterable[Hypothesis],
    features: Mapping[str, object],
    *,
    observed_at: datetime,
    source: str = "veto-feature-store",
    quality: float = 1.0,
) -> tuple[Evidence, ...]:
    """Translate already-observed VETO features into bounded FIO evidence.

    Evidence polarity represents evidentiary strength/sign where appropriate,
    not a direct BUY/SELL instruction. Missing or near-neutral families are
    omitted rather than fabricated.
    """
    hypotheses = tuple(hypotheses)
    q = max(0.0, min(1.0, quality))
    rows: list[Evidence] = []

    ofi = _numeric(features, "order_flow_imbalance")
    microprice = _numeric(features, "microprice_edge_bps")
    depth = _numeric(features, "depth_imbalance")
    if ofi is not None and abs(ofi) >= 0.20:
        confirmed = microprice is not None and abs(microprice) >= 0.75 and (microprice > 0) == (ofi > 0)
        markers = ("spot_microstructure_confirms",) if confirmed else ("spot_confirmation_weak",)
        support, contradict = _hypothesis_links(hypotheses, true_markers=markers)
        rows.append(Evidence(
            evidence_id=_stable_evidence_id(mission.mission_id, source, "spot-microstructure", observed_at),
            mission_id=mission.mission_id,
            family="spot",
            claim=(
                f"Observed order-flow imbalance {ofi:+.2f} with microprice edge "
                f"{microprice:+.2f} bps." if microprice is not None
                else f"Observed order-flow imbalance {ofi:+.2f}; microprice confirmation unavailable."
            ),
            source=source,
            observed_at=observed_at,
            polarity=max(-1.0, min(1.0, ofi)),
            confidence=0.88 if confirmed else 0.64,
            reliability=q,
            half_life_seconds=180.0,
            hypothesis_ids=support,
            contradicts_hypothesis_ids=contradict,
            provenance="feature_snapshot:order_flow_imbalance,microprice_edge_bps",
        ))
    elif depth is not None and abs(depth) >= 0.30:
        support, contradict = _hypothesis_links(hypotheses, true_markers=("spot_confirmation_weak",))
        rows.append(Evidence(
            evidence_id=_stable_evidence_id(mission.mission_id, source, "spot-depth", observed_at),
            mission_id=mission.mission_id,
            family="spot",
            claim=f"Order-book depth imbalance is elevated at {depth:+.2f}, without stronger spot-flow confirmation.",
            source=source,
            observed_at=observed_at,
            polarity=max(-1.0, min(1.0, depth)),
            confidence=0.55,
            reliability=q,
            half_life_seconds=120.0,
            hypothesis_ids=support,
            contradicts_hypothesis_ids=contradict,
            provenance="feature_snapshot:depth_imbalance",
        ))

    funding_z = _numeric(features, "funding_z")
    oi_shock = _numeric(features, "oi_shock_z")
    if oi_shock is None:
        oi_shock = _numeric(features, "oi_delta_pct")
    liquidation = _numeric(features, "liquidation_pressure_z")
    if liquidation is None:
        liquidation = _numeric(features, "liquidation_intensity")
    basis = _numeric(features, "basis_bps")

    leverage_markers: list[str] = []
    if oi_shock is not None and abs(oi_shock) >= 1.25:
        leverage_markers.append("oi_expands_fast")
    if liquidation is not None and abs(liquidation) >= 1.25:
        leverage_markers.append("liquidations_accelerate")
    if funding_z is not None and abs(funding_z) >= 2.0:
        leverage_markers.append("funding_extreme")
    if basis is not None and abs(basis) >= 35.0:
        leverage_markers.append("basis_stretches")
    if leverage_markers:
        support, contradict = _hypothesis_links(hypotheses, true_markers=leverage_markers)
        magnitude = max(
            [abs(value) for value in (funding_z, oi_shock, liquidation) if value is not None]
            + ([abs(basis) / 25.0] if basis is not None else [0.0])
        )
        rows.append(Evidence(
            evidence_id=_stable_evidence_id(mission.mission_id, source, "derivatives-leverage", observed_at),
            mission_id=mission.mission_id,
            family="derivatives",
            claim="Derivatives stress/crowding markers observed: " + ", ".join(leverage_markers) + ".",
            source=source,
            observed_at=observed_at,
            polarity=min(1.0, magnitude / 4.0),
            confidence=min(0.95, 0.58 + 0.09 * len(leverage_markers)),
            reliability=q,
            half_life_seconds=600.0,
            hypothesis_ids=support,
            contradicts_hypothesis_ids=contradict,
            provenance="feature_snapshot:funding,open_interest,basis,liquidations",
        ))
    elif funding_z is not None and abs(funding_z) <= 0.75:
        support, contradict = _hypothesis_links(hypotheses, true_markers=("funding_not_extreme",), false_markers=("funding_extreme",))
        rows.append(Evidence(
            evidence_id=_stable_evidence_id(mission.mission_id, source, "derivatives-normal", observed_at),
            mission_id=mission.mission_id,
            family="derivatives",
            claim=f"Funding is not extreme ({funding_z:+.2f}σ); no independent leverage-stress marker was observed in this snapshot.",
            source=source,
            observed_at=observed_at,
            polarity=0.35,
            confidence=0.62,
            reliability=q,
            half_life_seconds=600.0,
            hypothesis_ids=support,
            contradicts_hypothesis_ids=contradict,
            provenance="feature_snapshot:funding_z",
        ))

    volatility = _numeric(features, "volatility_shock_z")
    dislocation = _numeric(features, "venue_dislocation_bps")
    if (volatility is not None and abs(volatility) >= 2.0) or (dislocation is not None and abs(dislocation) >= 20.0):
        support, contradict = _hypothesis_links(hypotheses, true_markers=("cross_venue_jump", "volatility_reprices"))
        severity = max(
            abs(volatility or 0.0) / 4.0,
            abs(dislocation or 0.0) / 50.0,
        )
        rows.append(Evidence(
            evidence_id=_stable_evidence_id(mission.mission_id, source, "market-discontinuity", observed_at),
            mission_id=mission.mission_id,
            family="market",
            claim="Market discontinuity marker observed from volatility shock and/or cross-venue dislocation.",
            source=source,
            observed_at=observed_at,
            polarity=min(1.0, severity),
            confidence=0.75,
            reliability=q,
            half_life_seconds=300.0,
            hypothesis_ids=support,
            contradicts_hypothesis_ids=contradict,
            provenance="feature_snapshot:volatility_shock_z,venue_dislocation_bps",
        ))

    return tuple(rows)


def evidence_from_external_context(
    mission: IntelligenceMission,
    hypotheses: Iterable[Hypothesis],
    observations: Iterable[ContextObservation],
) -> tuple[Evidence, ...]:
    hypotheses = tuple(hypotheses)
    rows: list[Evidence] = []
    for index, obs in enumerate(observations):
        category = obs.category
        if category in {"macro", "dollar", "real_yield", "financial_conditions"}:
            family = "macro"
            markers = ("macro_cross_asset_impulse",) if abs(obs.value) >= 0.75 else ()
        elif category in {"scheduled_event", "geopolitical_event"}:
            family = "events"
            markers = ("credible_event_cluster",) if obs.value >= 0.45 else ()
        elif category in {"positioning", "flow"}:
            family = "flows"
            markers = ("institutional_flow_shift",) if abs(obs.value) >= 0.75 else ()
        else:
            continue
        if not markers:
            continue
        support, contradict = _hypothesis_links(hypotheses, true_markers=markers)
        evidentiary_value = abs(obs.value) if family == "events" else obs.value
        rows.append(Evidence(
            evidence_id=_stable_evidence_id(mission.mission_id, obs.source, f"{category}-{index}", obs.observed_at),
            mission_id=mission.mission_id,
            family=family,
            claim=f"{category} observation {obs.value:+.2f} from {obs.source}.",
            source=obs.source,
            observed_at=obs.observed_at,
            polarity=max(-1.0, min(1.0, evidentiary_value)),
            confidence=max(0.0, min(1.0, obs.confidence)),
            reliability=max(0.0, min(1.0, obs.reliability)),
            half_life_seconds=obs.half_life_seconds,
            hypothesis_ids=support,
            contradicts_hypothesis_ids=contradict,
            provenance=f"institutional_context:{category}",
        ))
    return tuple(rows)
