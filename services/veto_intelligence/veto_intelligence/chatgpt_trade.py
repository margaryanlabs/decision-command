from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _age_seconds, _dsn, _iso


def proposal_geometry(direction: str, entry: float, stop: float, target: float) -> dict[str, float]:
    direction = direction.strip().upper()
    if direction not in {"LONG", "SHORT"}:
        raise ValueError("direction must be LONG or SHORT")
    for name, value in (("entry", entry), ("stop", stop), ("target", target)):
        if value <= 0:
            raise ValueError(f"{name} must be positive")
    if direction == "LONG" and not (stop < entry < target):
        raise ValueError("LONG proposal requires stop < entry < target")
    if direction == "SHORT" and not (target < entry < stop):
        raise ValueError("SHORT proposal requires target < entry < stop")

    risk = abs(entry - stop)
    reward = abs(target - entry)
    return {
        "risk_distance": round(risk, 8),
        "reward_distance": round(reward, 8),
        "risk_reward": round(reward / risk, 4),
        "risk_pct_from_entry": round(100.0 * risk / entry, 4),
        "reward_pct_from_entry": round(100.0 * reward / entry, 4),
    }


async def analyze_trade_proposal(
    symbol: str,
    direction: str,
    entry: float,
    stop: float,
    target: float,
    position_size: float,
    *,
    horizon: str = "1h",
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    """Combine a concrete proposal with VETO's latest persisted market admission evidence.

    This is intentionally not an execution surface. Until authenticated private portfolio
    state is wired, the result is market-level admission plus deterministic proposal geometry.
    """
    symbol = symbol.strip().upper()
    direction = direction.strip().upper()
    horizon = horizon.strip().lower()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol must be a non-empty market symbol up to 32 characters")
    if position_size <= 0:
        raise ValueError("position_size must be positive")
    if horizon not in {"5m", "15m", "1h", "4h", "24h", "swing"}:
        raise ValueError("unsupported horizon")

    geometry = proposal_geometry(direction, entry, stop, target)
    db_direction = direction.lower()
    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        row = await conn.fetchrow(
            """select symbol,direction,event_ts,action,candidate_action,score,confidence,
                      net_edge_bps,required_edge_bps,evidence_coverage,hard_vetoes,
                      review_reasons,factors,reevaluate_when,external_context,
                      model_version,expires_at
               from public.veto_trade_admission_latest
               where upper(symbol)=upper($1) and direction=$2""",
            symbol,
            db_direction,
        )
    finally:
        await conn.close()

    if row is None:
        raise VetoEvidenceUnavailable(f"No VETO trade-admission evidence exists for {symbol} {direction}.")

    age = _age_seconds(row["event_ts"])
    if age is None or age > max_age_seconds:
        age_text = "unknown" if age is None else f"{age:.1f}s"
        raise VetoEvidenceUnavailable(
            f"Latest {symbol} {direction} admission evidence is stale ({age_text}); freshness limit is {max_age_seconds}s."
        )

    expires_at = row["expires_at"]
    now = datetime.now(timezone.utc)
    if getattr(expires_at, "tzinfo", None) is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise VetoEvidenceUnavailable(f"Latest {symbol} {direction} admission evidence has expired.")

    return {
        "status": "OBSERVED",
        "symbol": row["symbol"],
        "direction": direction,
        "proposal": {
            "entry": entry,
            "stop": stop,
            "target": target,
            "position_size": position_size,
            "horizon": horizon,
            **geometry,
        },
        "veto_market_admission": {
            "action": row["action"],
            "candidate_action": row["candidate_action"],
            "score": float(row["score"]),
            "confidence": float(row["confidence"]),
            "net_edge_bps": None if row["net_edge_bps"] is None else float(row["net_edge_bps"]),
            "required_edge_bps": float(row["required_edge_bps"]),
            "evidence_coverage": float(row["evidence_coverage"]),
            "hard_vetoes": list(row["hard_vetoes"] or []),
            "review_reasons": list(row["review_reasons"] or []),
            "factors": row["factors"],
            "reevaluate_when": list(row["reevaluate_when"] or []),
            "external_context": row["external_context"],
            "model_version": row["model_version"],
            "observed_at": _iso(row["event_ts"]),
            "expires_at": _iso(row["expires_at"]),
            "age_seconds": round(age, 2),
        },
        "portfolio_scope": "UNOBSERVED_PRIVATE_STATE",
        "execution_scope": "NOT_EXECUTED",
        "boundary": (
            "Decision-support only. VETO market admission is observed runtime evidence. "
            "This tool does not place a trade and does not claim private portfolio impact until authenticated account state is connected."
        ),
    }
