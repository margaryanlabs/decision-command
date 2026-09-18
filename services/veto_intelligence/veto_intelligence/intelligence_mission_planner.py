from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID, uuid5

from .intelligence_officer import Hypothesis, IntelligenceMission, IntelligenceRequirement


MISSION_PLANNER_NAMESPACE = UUID("42b478c0-2f0c-4d1e-ae9b-30fd9e07a516")
PRODUCTION_CRYPTO_TARGETS = {"BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"}


@dataclass(frozen=True, slots=True)
class MissionPlan:
    mission: IntelligenceMission
    requirements: tuple[IntelligenceRequirement, ...]
    hypotheses: tuple[Hypothesis, ...]
    required_families: tuple[str, ...]
    planner_version: str = "mission-planner-v1"


def _stable_id(mission_id: str, kind: str, key: str) -> str:
    return str(uuid5(MISSION_PLANNER_NAMESPACE, f"{mission_id}:{kind}:{key}"))


def _requirement(mission_id: str, key: str, question: str, families: tuple[str, ...], materiality: float = 1.0) -> IntelligenceRequirement:
    return IntelligenceRequirement(
        requirement_id=_stable_id(mission_id, "requirement", key),
        mission_id=mission_id,
        question=question,
        evidence_families=families,
        materiality=materiality,
    )


def _hypothesis(
    mission_id: str,
    key: str,
    statement: str,
    expected_if_true: tuple[str, ...],
    expected_if_false: tuple[str, ...] = (),
    prior: float = 0.5,
) -> Hypothesis:
    return Hypothesis(
        hypothesis_id=_stable_id(mission_id, "hypothesis", key),
        mission_id=mission_id,
        statement=statement,
        expected_if_true=expected_if_true,
        expected_if_false=expected_if_false,
        prior=prior,
    )


def plan_crypto_mission(mission: IntelligenceMission) -> MissionPlan:
    requirements = (
        _requirement(mission.mission_id, "spot", "Is the move confirmed by durable spot demand?", ("spot", "flows")),
        _requirement(mission.mission_id, "leverage", "Is leverage amplifying or manufacturing the move?", ("derivatives", "liquidations")),
        _requirement(mission.mission_id, "options", "What is the options market pricing about tail risk and direction?", ("options",)),
        _requirement(mission.mission_id, "macro", "Is macro liquidity confirming or opposing the move?", ("macro",)),
        _requirement(mission.mission_id, "onchain", "Are exchange/stablecoin/on-chain flows confirming the visible market?", ("onchain",), 0.85),
        _requirement(mission.mission_id, "events", "Is a scheduled or emerging event dominating normal market structure?", ("events",), 0.95),
    )
    hypotheses = (
        _hypothesis(
            mission.mission_id,
            "structural_spot",
            "The move is led by durable spot demand rather than leverage.",
            ("spot_microstructure_confirms", "exchange_supply_not_rising", "funding_not_extreme"),
            ("spot_confirmation_weak", "funding_extreme", "basis_stretches"),
        ),
        _hypothesis(
            mission.mission_id,
            "derivatives_squeeze",
            "The move is primarily a derivatives squeeze and may be structurally fragile.",
            ("oi_expands_fast", "liquidations_accelerate", "basis_stretches", "funding_extreme", "spot_confirmation_weak"),
            ("spot_microstructure_confirms", "funding_not_extreme"),
        ),
        _hypothesis(
            mission.mission_id,
            "macro_liquidity",
            "A macro liquidity/regime shift is the dominant driver.",
            ("macro_cross_asset_impulse", "institutional_flow_shift"),
            ("macro_impulse_absent",),
        ),
        _hypothesis(
            mission.mission_id,
            "event_repricing",
            "The move is an event-driven repricing with elevated discontinuity risk.",
            ("credible_event_cluster", "volatility_reprices", "cross_venue_jump"),
            ("event_signal_fades", "market_structure_normalizes"),
        ),
        _hypothesis(
            mission.mission_id,
            "narrative_structure_divergence",
            "Visible narrative strength is diverging from underlying market structure.",
            ("sentiment_accelerates", "spot_confirmation_weak", "distribution_or_hedging_rises"),
            ("spot_microstructure_confirms", "spot_and_options_confirm_narrative"),
        ),
    )
    return MissionPlan(
        mission=mission,
        requirements=requirements,
        hypotheses=hypotheses,
        required_families=("spot", "derivatives", "options", "macro", "events"),
    )


def plan_crypto_equity_mission(mission: IntelligenceMission) -> MissionPlan:
    requirements = (
        _requirement(mission.mission_id, "balance_sheet", "What can break the balance-sheet or refinancing thesis?", ("filings", "credit")),
        _requirement(mission.mission_id, "dilution", "Is equity dilution or financing pressure being underpriced?", ("filings", "capital_markets")),
        _requirement(mission.mission_id, "btc_beta", "How much of the thesis is hidden BTC/crypto beta?", ("market", "crypto")),
        _requirement(mission.mission_id, "options", "What do options and short positioning imply about tail risk?", ("options", "positioning")),
        _requirement(mission.mission_id, "insiders", "Does revealed insider/management behavior contradict stated narrative?", ("insiders", "filings"), 0.9),
        _requirement(mission.mission_id, "events", "Which corporate/regulatory events can invalidate the trade?", ("events", "regulatory")),
    )
    hypotheses = (
        _hypothesis(
            mission.mission_id,
            "clean_beta",
            "The equity is a clean convex expression of the underlying crypto thesis.",
            ("crypto_beta_stable", "financing_risk_low", "dilution_pressure_low"),
            ("capital_structure_dominates", "basis_to_crypto_breaks"),
        ),
        _hypothesis(
            mission.mission_id,
            "dilution_risk",
            "Potential dilution/financing pressure is underpriced by the equity market.",
            ("new_financing_capacity", "share_count_pressure", "premium_valuation_enables_issuance"),
            ("no_financing_need", "buyback_or_reduction"),
        ),
        _hypothesis(
            mission.mission_id,
            "refinancing_fragility",
            "Debt/refinancing constraints can dominate the bullish operating thesis.",
            ("maturity_wall", "credit_spread_widens", "cash_coverage_weakens"),
            ("liquidity_buffer_improves", "refinancing_locked"),
        ),
        _hypothesis(
            mission.mission_id,
            "stated_revealed_divergence",
            "Management/market narrative is diverging from revealed behavior.",
            ("bullish_language", "insider_or_financing_behavior_conflicts"),
            ("behavior_confirms_language",),
        ),
    )
    return MissionPlan(
        mission=mission,
        requirements=requirements,
        hypotheses=hypotheses,
        required_families=("filings", "market", "options", "events"),
    )


def plan_mission(mission: IntelligenceMission, *, target_type: str | None = None) -> MissionPlan:
    kind = (target_type or "").strip().lower()
    target = mission.target.upper()
    if kind == "crypto" or target in PRODUCTION_CRYPTO_TARGETS:
        return plan_crypto_mission(mission)
    if kind in {"crypto_equity", "equity"} or target in {"MSTR", "COIN", "MARA", "RIOT", "CLSK"}:
        return plan_crypto_equity_mission(mission)
    raise ValueError("No production mission template exists for this target yet")
