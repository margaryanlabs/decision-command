from __future__ import annotations

from typing import Any

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _dsn, _iso
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot


ALLOWED_OPERATORS = {">", ">=", "<", "<=", "==", "between"}


def _evaluate(value: float, operator: str, threshold: float | list[float]) -> bool:
    if operator not in ALLOWED_OPERATORS:
        raise ValueError(f"unsupported operator: {operator}")
    if operator == "between":
        if not isinstance(threshold, list) or len(threshold) != 2:
            raise ValueError("between requires threshold=[low, high]")
        low, high = float(threshold[0]), float(threshold[1])
        return low <= value <= high
    target = float(threshold)
    if operator == ">":
        return value > target
    if operator == ">=":
        return value >= target
    if operator == "<":
        return value < target
    if operator == "<=":
        return value <= target
    return value == target


def stress_test_snapshot(
    *,
    thesis: str,
    direction: str,
    features: dict[str, object],
    feature_versions: dict[str, str],
    feature_quality: dict[str, float],
    assumptions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Evaluate explicit thesis assumptions against observed VETO evidence.

    This score is an assumption-survival score, not a probability of profit.
    Assumptions that cannot be matched to observed features remain UNVERIFIED.
    """
    normalized_direction = direction.strip().upper()
    if normalized_direction not in {"LONG", "SHORT", "NEUTRAL"}:
        raise ValueError("direction must be LONG, SHORT, or NEUTRAL")
    if not thesis.strip():
        raise ValueError("thesis must be non-empty")
    if not assumptions:
        raise ValueError("at least one explicit assumption is required")
    if len(assumptions) > 20:
        raise ValueError("at most 20 assumptions are supported")

    rows: list[dict[str, Any]] = []
    verified_weight = 0.0
    supported_weight = 0.0

    for index, assumption in enumerate(assumptions, start=1):
        label = str(assumption.get("label") or f"Assumption {index}")[:240]
        metric = str(assumption.get("metric") or "").strip()
        operator = str(assumption.get("operator") or "").strip()
        threshold = assumption.get("threshold")
        weight = max(0.0, min(10.0, float(assumption.get("weight", 1.0))))

        if not metric or metric not in features:
            rows.append({
                "label": label,
                "metric": metric or None,
                "status": "UNVERIFIED",
                "reason": "No matching observed VETO feature exists in the fresh evidence snapshot.",
                "weight": weight,
            })
            continue

        raw = features[metric]
        if not isinstance(raw, (int, float)):
            rows.append({
                "label": label,
                "metric": metric,
                "status": "UNVERIFIED",
                "reason": "Observed feature is not numeric and cannot be tested with this assumption contract.",
                "observed": raw,
                "weight": weight,
            })
            continue

        try:
            passed = _evaluate(float(raw), operator, threshold)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"invalid assumption '{label}': {exc}") from exc

        verified_weight += weight
        if passed:
            supported_weight += weight
        rows.append({
            "label": label,
            "metric": metric,
            "operator": operator,
            "threshold": threshold,
            "observed": float(raw),
            "status": "SUPPORTS" if passed else "CONTRADICTS",
            "weight": weight,
            "feature_version": feature_versions.get(metric),
            "feature_quality": feature_quality.get(metric),
        })

    if verified_weight <= 0:
        survival = None
        verdict = "INSUFFICIENT_EVIDENCE"
    else:
        survival = round(100.0 * supported_weight / verified_weight, 1)
        if survival >= 75:
            verdict = "THESIS_SURVIVES"
        elif survival >= 50:
            verdict = "THESIS_MIXED"
        else:
            verdict = "THESIS_REJECTED"

    contradicted = [row for row in rows if row["status"] == "CONTRADICTS"]
    unverified = [row for row in rows if row["status"] == "UNVERIFIED"]
    return {
        "status": "OBSERVED",
        "thesis": thesis.strip(),
        "direction": normalized_direction,
        "verdict": verdict,
        "assumption_survival_score": survival,
        "score_semantics": "Share of verified assumption weight supported by observed evidence; NOT probability of profit or price target probability.",
        "assumptions": rows,
        "strongest_challenges": contradicted[:5],
        "unverified_assumptions": unverified[:10],
        "verified_assumption_count": len(rows) - len(unverified),
        "total_assumption_count": len(rows),
    }


async def stress_test_thesis(
    symbol: str,
    direction: str,
    thesis: str,
    assumptions: list[dict[str, Any]],
    *,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol must be a non-empty market symbol up to 32 characters")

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

    result = stress_test_snapshot(
        thesis=thesis,
        direction=direction,
        features=dict(row["feature_values"] or {}),
        feature_versions=dict(row["feature_versions"] or {}),
        feature_quality={k: float(v) for k, v in dict(row["feature_quality"] or {}).items()},
        assumptions=assumptions,
    )
    result.update({
        "symbol": symbol,
        "instrument_id": row["instrument_id"],
        "snapshot_id": str(row["snapshot_id"]),
        "observed_at": _iso(row["observed_at"]),
        "expires_at": _iso(row["expires_at"]),
        "regime": {
            "primary": row["regime_primary"],
            "probabilities": dict(row["regime_probabilities"] or {}),
            "confidence": float(row["regime_confidence"]),
        },
        "boundary": (
            "Adversarial decision support only. VETO tests explicit assumptions against observed evidence; "
            "it does not infer missing assumptions, fabricate evidence, or execute a trade."
        ),
    })
    return result
