from __future__ import annotations

from dataclasses import dataclass, field
from math import exp
from typing import Literal

Decision = Literal["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"]
Direction = Literal["LONG", "SHORT"]
Quality = Literal["GOOD", "DEGRADED", "INVALID"]


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def softsign(value: float, scale: float = 1.0) -> float:
    """Bound noisy z-like inputs without letting one extreme feature dominate."""
    x = value / max(scale, 1e-9)
    return x / (1.0 + abs(x))


def logistic(value: float) -> float:
    value = clamp(value, -20.0, 20.0)
    return 1.0 / (1.0 + exp(-value))


@dataclass(slots=True)
class AdmissionContext:
    data_quality: Quality
    data_quality_score: float
    venue_health_score: float
    time_integrity_score: float
    spread_bps: float
    expected_slippage_bps: float
    venue_dislocation_bps: float
    liquidity_vacuum_z: float
    volatility_shock_z: float
    order_flow_imbalance: float
    microprice_edge_bps: float
    depth_imbalance: float
    liquidation_skew: float
    funding_z: float
    oi_shock_z: float
    basis_z: float = 0.0
    macro_impulse_z: float | None = None
    dollar_impulse_z: float | None = None
    real_yield_impulse_z: float | None = None
    financial_conditions_z: float | None = None
    institutional_positioning_z: float | None = None
    flow_impulse_z: float | None = None
    scheduled_event_risk: float | None = None
    geopolitical_event_risk: float | None = None
    event_confidence: float | None = None
    portfolio_observed: bool = True
    portfolio_risk_pct: float = 0.0
    portfolio_drawdown_pct: float = 0.0
    concentration_pct: float = 0.0
    correlated_exposure_pct: float = 0.0
    duplicate_exposure: bool = False
    forecast_edge_bps: float | None = None
    model_confidence: float = 0.0
    calibration_error: float = 0.25
    evidence_age_seconds: float = 0.0


@dataclass(slots=True)
class AdmissionPolicy:
    min_data_quality: float = 72.0
    min_venue_health: float = 70.0
    min_time_integrity: float = 75.0
    max_evidence_age_seconds: float = 20.0
    max_event_risk: float = 0.78
    max_portfolio_risk_pct: float = 2.5
    max_drawdown_pct: float = 8.0
    max_concentration_pct: float = 35.0
    max_correlated_exposure_pct: float = 55.0
    min_evidence_coverage: float = 80.0
    min_net_edge_bps: float = 4.0
    min_admission_score: float = 64.0
    high_conviction_score: float = 76.0
    cost_buffer_multiplier: float = 1.35
    require_portfolio_context: bool = True


@dataclass(slots=True)
class AdmissionResult:
    decision: Decision
    direction: Direction | None
    score: float
    confidence: float
    net_edge_bps: float | None
    required_edge_bps: float
    evidence_coverage: float
    hard_vetoes: list[str] = field(default_factory=list)
    review_reasons: list[str] = field(default_factory=list)
    factors: dict[str, float] = field(default_factory=dict)
    reevaluate_when: list[str] = field(default_factory=list)


def _coverage(ctx: AdmissionContext, *, require_portfolio_context: bool = True) -> float:
    families = {
        "microstructure": True,
        "derivatives": True,
        "macro": all(x is not None for x in (ctx.macro_impulse_z, ctx.dollar_impulse_z, ctx.real_yield_impulse_z)),
        "positioning": ctx.institutional_positioning_z is not None or ctx.flow_impulse_z is not None,
        "event": ctx.scheduled_event_risk is not None and ctx.geopolitical_event_risk is not None and ctx.event_confidence is not None,
        "portfolio": ctx.portfolio_observed,
        "economics": ctx.forecast_edge_bps is not None,
    }
    weights = {
        "microstructure": 0.20,
        "derivatives": 0.14,
        "macro": 0.16,
        "positioning": 0.10,
        "event": 0.12,
        "portfolio": 0.16,
        "economics": 0.12,
    }
    active_weights = {
        key: weight
        for key, weight in weights.items()
        if require_portfolio_context or key != "portfolio"
    }
    denominator = sum(active_weights.values())
    if denominator <= 0:
        return 0.0
    observed = sum(
        active_weights[key]
        for key, present in families.items()
        if key in active_weights and present
    )
    return 100.0 * observed / denominator


def evaluate_trade_admission(
    ctx: AdmissionContext,
    direction: Direction,
    policy: AdmissionPolicy | None = None,
) -> AdmissionResult:
    """Evaluate whether a candidate is admissible for preflight, not whether price is guaranteed to move."""
    p = policy or AdmissionPolicy()
    sign = 1.0 if direction == "LONG" else -1.0
    vetoes: list[str] = []
    reviews: list[str] = []
    reevaluate: list[str] = []

    if ctx.data_quality == "INVALID" or ctx.data_quality_score < p.min_data_quality:
        vetoes.append("DATA_QUALITY_OUTSIDE_BOUNDARY")
        reevaluate.append("Wait for fresh, sane multi-venue data to recover above the quality boundary.")
    if ctx.venue_health_score < p.min_venue_health:
        vetoes.append("VENUE_HEALTH_OUTSIDE_BOUNDARY")
        reevaluate.append("Wait for venue reliability and cross-venue consensus to recover.")
    if ctx.time_integrity_score < p.min_time_integrity or ctx.evidence_age_seconds > p.max_evidence_age_seconds:
        vetoes.append("EVIDENCE_NOT_TIME_TRUSTED")
        reevaluate.append("Refresh the evidence window before evaluating a trade.")
    if ctx.portfolio_risk_pct > p.max_portfolio_risk_pct:
        vetoes.append("PORTFOLIO_RISK_LIMIT")
    if ctx.portfolio_drawdown_pct > p.max_drawdown_pct:
        vetoes.append("DRAWDOWN_GOVERNOR")
    if ctx.concentration_pct > p.max_concentration_pct:
        vetoes.append("CONCENTRATION_LIMIT")
    if ctx.correlated_exposure_pct > p.max_correlated_exposure_pct:
        vetoes.append("CORRELATED_EXPOSURE_LIMIT")
    if ctx.duplicate_exposure:
        reviews.append("DUPLICATE_DIRECTIONAL_EXPOSURE")

    event_risk = max(ctx.scheduled_event_risk or 0.0, ctx.geopolitical_event_risk or 0.0)
    event_conf = clamp(ctx.event_confidence or 0.0, 0.0, 1.0)
    if event_risk * max(event_conf, 0.5) >= p.max_event_risk:
        vetoes.append("EVENT_RISK_WINDOW")
        reevaluate.append("Re-evaluate after the event window or once event uncertainty is repriced.")

    micro = clamp(
        34.0 * softsign(sign * ctx.order_flow_imbalance, 0.45)
        + 28.0 * softsign(sign * ctx.microprice_edge_bps, 2.0)
        + 22.0 * softsign(sign * ctx.depth_imbalance, 0.40)
        + 16.0 * softsign(sign * ctx.liquidation_skew, 0.50),
        -100.0,
        100.0,
    )
    crowding = clamp(
        -46.0 * softsign(sign * ctx.funding_z, 2.0)
        - 30.0 * softsign(sign * ctx.basis_z, 2.0)
        + 24.0 * softsign(sign * ctx.oi_shock_z, 2.0),
        -100.0,
        100.0,
    )

    macro_parts = [x for x in (
        ctx.macro_impulse_z,
        None if ctx.dollar_impulse_z is None else -ctx.dollar_impulse_z,
        None if ctx.real_yield_impulse_z is None else -ctx.real_yield_impulse_z,
        None if ctx.financial_conditions_z is None else -ctx.financial_conditions_z,
    ) if x is not None]
    macro = 0.0 if not macro_parts else 100.0 * sum(softsign(sign * x, 2.0) for x in macro_parts) / len(macro_parts)

    pos_parts = [x for x in (ctx.institutional_positioning_z, ctx.flow_impulse_z) if x is not None]
    positioning = 0.0 if not pos_parts else 100.0 * sum(softsign(sign * x, 2.0) for x in pos_parts) / len(pos_parts)

    liquidity_penalty = clamp(
        24.0 * max(0.0, softsign(ctx.liquidity_vacuum_z, 2.0))
        + 18.0 * max(0.0, softsign(ctx.volatility_shock_z, 2.0))
        + 1.2 * abs(ctx.venue_dislocation_bps),
        0.0,
        55.0,
    )
    event_penalty = clamp(max(0.0, event_risk - 0.30) * (0.55 + 0.45 * event_conf) * 52.0, 0.0, 48.0)
    portfolio_penalty = clamp(
        1.4 * max(0.0, ctx.concentration_pct - 20.0)
        + 0.9 * max(0.0, ctx.correlated_exposure_pct - 35.0)
        + 10.0 * max(0.0, ctx.portfolio_risk_pct - 1.0)
        + 3.0 * max(0.0, ctx.portfolio_drawdown_pct - 3.0),
        0.0,
        65.0,
    )

    coverage = _coverage(ctx, require_portfolio_context=p.require_portfolio_context)
    if coverage < p.min_evidence_coverage:
        reviews.append("INCOMPLETE_INDEPENDENT_EVIDENCE")
        reevaluate.append(f"Restore independent evidence coverage to at least {p.min_evidence_coverage:.0f}% before admission.")
    if ctx.data_quality == "DEGRADED":
        reviews.append("DEGRADED_MARKET_DATA")

    directional = 0.34 * micro + 0.18 * crowding + 0.22 * macro + 0.12 * positioning
    raw_score = 50.0 + 0.90 * directional - liquidity_penalty - event_penalty - 0.35 * portfolio_penalty

    calibration_quality = clamp(1.0 - ctx.calibration_error, 0.0, 1.0)
    confidence = clamp(ctx.model_confidence, 0.0, 1.0) * calibration_quality * clamp(coverage / 100.0, 0.0, 1.0)
    if ctx.data_quality == "DEGRADED":
        confidence *= 0.55
    score = clamp(50.0 + (raw_score - 50.0) * confidence, 0.0, 100.0)

    all_in_cost_bps = max(0.0, ctx.spread_bps / 2.0) + max(0.0, ctx.expected_slippage_bps)
    required_edge = p.min_net_edge_bps + p.cost_buffer_multiplier * all_in_cost_bps
    net_edge = None if ctx.forecast_edge_bps is None else sign * ctx.forecast_edge_bps - all_in_cost_bps

    if ctx.forecast_edge_bps is None:
        reviews.append("FORECAST_EDGE_UNOBSERVED")
    elif sign * ctx.forecast_edge_bps < required_edge:
        reviews.append("EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE")
        reevaluate.append("Require forecast edge to clear spread, slippage and the policy risk premium.")

    # A low admission score is a separate, actionable blocker even when the
    # economic hurdle is also missed; reporting only edge masks this gate.
    if score < p.min_admission_score:
        reviews.append("SCORE_BELOW_ADMISSION_THRESHOLD")
        reevaluate.append("Wait for the independently observed admission score to reach the policy minimum.")

    if vetoes:
        decision: Decision = "VETO"
    elif reviews:
        decision = "WAIT"
    else:
        decision = "ENTER_LONG" if direction == "LONG" else "ENTER_SHORT"

    return AdmissionResult(
        decision=decision,
        direction=direction if decision != "VETO" else None,
        score=round(score, 2),
        confidence=round(confidence, 4),
        net_edge_bps=None if net_edge is None else round(net_edge, 3),
        required_edge_bps=round(required_edge, 3),
        evidence_coverage=round(coverage, 1),
        hard_vetoes=vetoes,
        review_reasons=reviews,
        factors={
            "microstructure": round(micro, 2),
            "crowding": round(crowding, 2),
            "macro": round(macro, 2),
            "positioning": round(positioning, 2),
            "liquidity_penalty": round(liquidity_penalty, 2),
            "event_penalty": round(event_penalty, 2),
            "portfolio_penalty": round(portfolio_penalty, 2),
        },
        reevaluate_when=reevaluate,
    )
