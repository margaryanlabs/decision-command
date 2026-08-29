from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _age_seconds, _dsn, _iso


OPPORTUNITY_SCANNER_VERSION = "chatgpt-opportunity-scanner-v1"


def rank_opportunity(row: dict[str, Any]) -> dict[str, Any]:
    """Rank one observed admission row without fabricating expected returns.

    The score is a prioritization heuristic over VETO's existing observed fields,
    not a probability of profit and not a position-sizing recommendation.
    """
    hard_vetoes = list(row.get("hard_vetoes") or [])
    action = str(row.get("action") or "").upper()
    confidence = max(0.0, min(100.0, float(row.get("confidence") or 0.0)))
    evidence = max(0.0, min(100.0, float(row.get("evidence_coverage") or 0.0)))
    score = max(0.0, min(100.0, float(row.get("score") or 0.0)))
    net_edge = row.get("net_edge_bps")
    required_edge = float(row.get("required_edge_bps") or 0.0)
    edge_margin = None if net_edge is None else float(net_edge) - required_edge

    priority = 0.45 * score + 0.35 * confidence + 0.20 * evidence
    if edge_margin is not None:
        priority += max(-15.0, min(15.0, edge_margin / 5.0))
    if hard_vetoes or action in {"VETO", "EXIT"}:
        priority = min(priority, 20.0)
    elif action in {"WAIT", "REDUCE"}:
        priority = min(priority, 55.0)

    label = "NO_TRADE"
    if not hard_vetoes and action == "ENTER" and priority >= 70:
        label = "TOP_WATCH"
    elif not hard_vetoes and action == "ENTER":
        label = "WATCH"
    elif action == "WAIT":
        label = "WAIT"
    elif action == "REDUCE":
        label = "REDUCE_RISK"
    elif action in {"VETO", "EXIT"} or hard_vetoes:
        label = "VETO"

    return {
        "symbol": row.get("symbol"),
        "direction": str(row.get("direction") or "").upper(),
        "action": action,
        "scanner_label": label,
        "priority_score": round(max(0.0, min(100.0, priority)), 1),
        "confidence": confidence,
        "evidence_coverage": evidence,
        "veto_score": score,
        "net_edge_bps": None if net_edge is None else float(net_edge),
        "required_edge_bps": required_edge,
        "edge_margin_bps": None if edge_margin is None else round(edge_margin, 2),
        "hard_vetoes": hard_vetoes,
        "review_reasons": list(row.get("review_reasons") or []),
        "reevaluate_when": list(row.get("reevaluate_when") or []),
        "observed_at": _iso(row.get("event_ts")),
        "expires_at": _iso(row.get("expires_at")),
        "model_version": row.get("model_version"),
    }


async def scan_opportunities(
    *,
    max_age_seconds: int = 30,
    limit: int = 5,
    symbols: list[str] | None = None,
) -> dict[str, Any]:
    max_age_seconds = max(5, min(max_age_seconds, 300))
    limit = max(1, min(limit, 20))
    normalized = [s.strip().upper() for s in (symbols or []) if s.strip()]
    if len(normalized) > 100:
        raise ValueError("at most 100 symbols may be scanned")

    conn = await asyncpg.connect(_dsn(), command_timeout=10)
    try:
        rows = await conn.fetch(
            """select symbol,direction,event_ts,action,candidate_action,score,confidence,
                      net_edge_bps,required_edge_bps,evidence_coverage,hard_vetoes,
                      review_reasons,reevaluate_when,model_version,expires_at
               from public.veto_trade_admission_latest
               where event_ts >= now() - ($1::text || ' seconds')::interval
                 and expires_at > now()
                 and ($2::text[] is null or upper(symbol)=any($2::text[]))""",
            max_age_seconds,
            normalized or None,
        )
    finally:
        await conn.close()

    if not rows:
        raise VetoEvidenceUnavailable("No fresh VETO trade-admission rows are available for opportunity scanning.")

    ranked: list[dict[str, Any]] = []
    now = datetime.now(timezone.utc)
    for record in rows:
        item = dict(record)
        age = _age_seconds(item.get("event_ts"))
        expires_at = item.get("expires_at")
        if age is None or age > max_age_seconds or expires_at is None:
            continue
        if getattr(expires_at, "tzinfo", None) is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= now:
            continue
        candidate = rank_opportunity(item)
        candidate["age_seconds"] = round(age, 2)
        ranked.append(candidate)

    ranked.sort(key=lambda item: item["priority_score"], reverse=True)
    top = ranked[:limit]
    actionable = [item for item in top if item["scanner_label"] in {"TOP_WATCH", "WATCH"}]

    return {
        "status": "OBSERVED",
        "scanner_version": OPPORTUNITY_SCANNER_VERSION,
        "scanned_rows": len(ranked),
        "results": top,
        "no_trade_is_valid": True,
        "summary": (
            "Fresh observed VETO admission rows ranked for attention."
            if actionable
            else "No fresh observed row cleared VETO's watch threshold; NO_TRADE is the current scanner outcome."
        ),
        "score_semantics": (
            "priority_score is a screening heuristic built from VETO score, confidence, evidence coverage and observed edge margin; "
            "it is NOT probability of profit, expected return, or personalized investment advice."
        ),
        "boundary": "Read-only opportunity discovery. The scanner never places, routes, sizes, or modifies a trade.",
    }
