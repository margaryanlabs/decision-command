from __future__ import annotations

from dataclasses import asdict, replace
from typing import Any

import asyncpg

from .admission import AdmissionContext, evaluate_trade_admission
from .chatgpt_service import VetoEvidenceUnavailable, _dsn, _iso
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot


SCENARIO_FIELDS = {
    "spread_bps",
    "expected_slippage_bps",
    "venue_dislocation_bps",
    "liquidity_vacuum_z",
    "volatility_shock_z",
    "order_flow_imbalance",
    "microprice_edge_bps",
    "depth_imbalance",
    "liquidation_skew",
    "funding_z",
    "oi_shock_z",
    "basis_z",
    "macro_impulse_z",
    "dollar_impulse_z",
    "real_yield_impulse_z",
    "financial_conditions_z",
    "institutional_positioning_z",
    "flow_impulse_z",
    "scheduled_event_risk",
    "geopolitical_event_risk",
    "event_confidence",
    "forecast_edge_bps",
    "model_confidence",
    "calibration_error",
}


def _apply_shock(base: float | None, mode: str, value: float) -> float:
    if mode == "set":
        return float(value)
    if base is None:
        raise ValueError("delta/pct shock requires an observed numeric baseline")
    if mode == "delta":
        return float(base) + float(value)
    if mode == "pct":
        return float(base) * (1.0 + float(value) / 100.0)
    raise ValueError("shock mode must be set, delta, or pct")


def simulate_admission_scenario(
    *,
    admission: AdmissionContext,
    direction: str,
    shocks: list[dict[str, Any]],
) -> dict[str, Any]:
    direction = direction.strip().upper()
    if direction not in {"LONG", "SHORT"}:
        raise ValueError("direction must be LONG or SHORT")
    if not shocks:
        raise ValueError("at least one scenario shock is required")
    if len(shocks) > 20:
        raise ValueError("at most 20 scenario shocks are supported")

    baseline = evaluate_trade_admission(admission, direction)
    updated = admission
    applied: list[dict[str, Any]] = []
    for shock in shocks:
        metric = str(shock.get("metric") or "").strip()
        mode = str(shock.get("mode") or "set").strip().lower()
        if metric not in SCENARIO_FIELDS:
            raise ValueError(f"unsupported or private scenario metric: {metric}")
        value = float(shock.get("value"))
        before = getattr(updated, metric)
        after = _apply_shock(before, mode, value)
        updated = replace(updated, **{metric: after})
        applied.append({"metric": metric, "mode": mode, "input": value, "before": before, "after": after})

    stressed = evaluate_trade_admission(updated, direction)
    return {
        "baseline": {
            "decision": baseline.decision,
            "score": baseline.score,
            "confidence": baseline.confidence,
            "net_edge_bps": baseline.net_edge_bps,
            "required_edge_bps": baseline.required_edge_bps,
            "hard_vetoes": baseline.hard_vetoes,
            "review_reasons": baseline.review_reasons,
        },
        "scenario": {
            "decision": stressed.decision,
            "score": stressed.score,
            "confidence": stressed.confidence,
            "net_edge_bps": stressed.net_edge_bps,
            "required_edge_bps": stressed.required_edge_bps,
            "hard_vetoes": stressed.hard_vetoes,
            "review_reasons": stressed.review_reasons,
        },
        "delta": {
            "score": round(stressed.score - baseline.score, 4),
            "confidence": round(stressed.confidence - baseline.confidence, 4),
            "net_edge_bps": None if stressed.net_edge_bps is None or baseline.net_edge_bps is None else round(stressed.net_edge_bps - baseline.net_edge_bps, 4),
        },
        "applied_shocks": applied,
        "stressed_public_context": asdict(updated),
    }


async def stress_test_market_scenario(
    symbol: str,
    direction: str,
    shocks: list[dict[str, Any]],
    *,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol must be a non-empty market symbol up to 32 characters")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        row = await load_latest_pretrade_evidence_snapshot(
            conn, symbol=symbol, max_age_seconds=max(5, min(max_age_seconds, 300))
        )
    finally:
        await conn.close()
    if row is None:
        raise VetoEvidenceUnavailable(f"No fresh canonical VETO evidence snapshot exists for {symbol}.")

    payload = dict(row["admission_context"] or {})
    payload["portfolio_observed"] = False
    payload["portfolio_risk_pct"] = 0.0
    payload["portfolio_drawdown_pct"] = 0.0
    payload["concentration_pct"] = 0.0
    payload["correlated_exposure_pct"] = 0.0
    payload["duplicate_exposure"] = False
    result = simulate_admission_scenario(
        admission=AdmissionContext(**payload), direction=direction, shocks=shocks
    )
    result.update({
        "status": "SIMULATED_FROM_OBSERVED_BASELINE",
        "symbol": symbol,
        "direction": direction.strip().upper(),
        "snapshot_id": str(row["snapshot_id"]),
        "observed_at": _iso(row["observed_at"]),
        "expires_at": _iso(row["expires_at"]),
        "boundary": (
            "Deterministic what-if stress test over a fresh observed public VETO baseline. "
            "Scenario inputs are user-specified shocks, not forecasts. Private portfolio P&L, VaR, liquidation risk, or account effects are not claimed without authenticated private state."
        ),
    })
    return result
