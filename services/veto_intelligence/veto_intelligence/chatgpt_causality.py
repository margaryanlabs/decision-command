from __future__ import annotations

from dataclasses import asdict
from typing import Any, Mapping

import asyncpg

from .admission import AdmissionContext
from .chatgpt_service import VetoEvidenceUnavailable, _dsn, _iso
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot


CAUSALITY_VERSION = "chatgpt-cross-asset-causality-v1"


def _mapping(value: object, name: str) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    raise VetoEvidenceUnavailable(f"Canonical pretrade snapshot has invalid {name} payload.")


def _ctx(row: Mapping[str, object]) -> AdmissionContext:
    payload = dict(_mapping(row["admission_context"], "admission_context"))
    payload["portfolio_observed"] = False
    payload["portfolio_risk_pct"] = 0.0
    payload["portfolio_drawdown_pct"] = 0.0
    payload["concentration_pct"] = 0.0
    payload["correlated_exposure_pct"] = 0.0
    payload["duplicate_exposure"] = False
    return AdmissionContext(**payload)


def _strength(value: float | None) -> str:
    if value is None:
        return "UNOBSERVED"
    x = abs(float(value))
    if x >= 2.5:
        return "EXTREME"
    if x >= 1.5:
        return "STRONG"
    if x >= 0.75:
        return "MODERATE"
    return "WEAK"


def _sign(value: float | None) -> str:
    if value is None:
        return "UNOBSERVED"
    if value > 0:
        return "POSITIVE"
    if value < 0:
        return "NEGATIVE"
    return "NEUTRAL"


def build_causality_graph(ctx: AdmissionContext) -> list[dict[str, Any]]:
    """Build an evidence-bounded explanatory graph.

    Edges are tagged OBSERVED_ASSOCIATION when both the input metric and its
    directional interpretation are directly encoded in VETO's admission model.
    They are never labeled proven causal relationships.
    """
    edges: list[dict[str, Any]] = []

    def add(source: str, target: str, metric: str, value: float | None, interpretation: str) -> None:
        if value is None:
            return
        edges.append(
            {
                "source": source,
                "target": target,
                "metric": metric,
                "observed_value": round(float(value), 4),
                "direction": _sign(value),
                "strength": _strength(value),
                "relationship": "OBSERVED_ASSOCIATION",
                "interpretation": interpretation,
            }
        )

    add(
        "USD",
        "RISK_ASSETS",
        "dollar_impulse_z",
        ctx.dollar_impulse_z,
        "VETO admission treats a stronger dollar as a headwind to long risk-asset setups and a weaker dollar as supportive, all else equal.",
    )
    add(
        "REAL_YIELDS",
        "RISK_ASSETS",
        "real_yield_impulse_z",
        ctx.real_yield_impulse_z,
        "VETO admission treats rising real yields as a headwind to long risk-asset setups and falling real yields as supportive, all else equal.",
    )
    add(
        "FINANCIAL_CONDITIONS",
        "RISK_ASSETS",
        "financial_conditions_z",
        ctx.financial_conditions_z,
        "Tighter financial conditions are treated as a headwind to long risk exposure; easier conditions are supportive, all else equal.",
    )
    add(
        "MACRO_IMPULSE",
        "TARGET_ASSET",
        "macro_impulse_z",
        ctx.macro_impulse_z,
        "Observed macro impulse is one directional input in VETO's admission model; it does not prove a single causal driver of price.",
    )
    add(
        "INSTITUTIONAL_POSITIONING",
        "TARGET_ASSET",
        "institutional_positioning_z",
        ctx.institutional_positioning_z,
        "Institutional positioning contributes to directional admission evidence but is not treated as a standalone cause.",
    )
    add(
        "CAPITAL_FLOWS",
        "TARGET_ASSET",
        "flow_impulse_z",
        ctx.flow_impulse_z,
        "Observed flow impulse contributes to positioning evidence and may reinforce or oppose the current setup.",
    )
    add(
        "DERIVATIVES_CROWDING",
        "TARGET_ASSET",
        "funding_z",
        ctx.funding_z,
        "Extreme directional funding can signal crowding and reduce admission quality for the crowded side.",
    )
    add(
        "OPEN_INTEREST",
        "TARGET_ASSET",
        "oi_shock_z",
        ctx.oi_shock_z,
        "Open-interest shocks are interpreted together with funding, basis, liquidations and order flow rather than as an isolated signal.",
    )
    add(
        "LIQUIDITY",
        "TARGET_ASSET",
        "liquidity_vacuum_z",
        ctx.liquidity_vacuum_z,
        "A larger liquidity-vacuum score increases execution and adverse-move risk in VETO admission.",
    )
    add(
        "VOLATILITY",
        "TARGET_ASSET",
        "volatility_shock_z",
        ctx.volatility_shock_z,
        "A volatility shock raises the admission penalty and can make otherwise directional evidence less actionable.",
    )
    add(
        "ORDER_FLOW",
        "TARGET_ASSET",
        "order_flow_imbalance",
        ctx.order_flow_imbalance,
        "Observed order-flow imbalance is a direct microstructure input to VETO admission.",
    )
    return edges


async def explain_cross_asset_causality(symbol: str, max_age_seconds: int = 30) -> dict[str, Any]:
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol is required")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        row = await load_latest_pretrade_evidence_snapshot(
            conn,
            symbol=symbol,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    finally:
        await conn.close()
    if row is None:
        raise VetoEvidenceUnavailable(f"No fresh canonical VETO evidence snapshot exists for {symbol}.")

    ctx = _ctx(row)
    edges = build_causality_graph(ctx)
    ranked = sorted(
        edges,
        key=lambda item: abs(float(item["observed_value"])),
        reverse=True,
    )
    return {
        "status": "OBSERVED_EXPLANATORY_GRAPH",
        "symbol": symbol,
        "observed_at": _iso(row["observed_at"]),
        "snapshot_id": str(row["snapshot_id"]),
        "regime": row["regime_primary"],
        "regime_confidence": float(row["regime_confidence"]),
        "top_observed_drivers": ranked[:8],
        "all_observed_edges": ranked,
        "data_quality": {
            "status": ctx.data_quality,
            "score": ctx.data_quality_score,
            "venue_health": ctx.venue_health_score,
            "time_integrity": ctx.time_integrity_score,
            "evidence_age_seconds": ctx.evidence_age_seconds,
        },
        "version": CAUSALITY_VERSION,
        "boundary": (
            "This graph explains how currently observed cross-asset, macro, derivatives, liquidity and microstructure inputs enter VETO's decision model. "
            "OBSERVED_ASSOCIATION is not proof of economic causality. VETO does not claim that any single edge caused the market move, and missing inputs are not invented."
        ),
    }
