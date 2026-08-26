from __future__ import annotations

import asyncio
from typing import Any, Awaitable

from .chatgpt_causality import explain_cross_asset_causality
from .chatgpt_readiness import get_analysis_readiness
from .chatgpt_service import VetoEvidenceUnavailable, get_market_state
from .chatgpt_similarity import find_historical_analogues


DEEP_RESEARCH_VERSION = "chatgpt-deep-research-v1"


async def _capture(name: str, task: Awaitable[dict[str, Any]]) -> tuple[str, dict[str, Any]]:
    try:
        return name, await task
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return name, {
            "status": "UNAVAILABLE",
            "reason": str(exc),
        }
    except Exception as exc:  # defensive isolation: one research lane must not corrupt the others
        return name, {
            "status": "UNAVAILABLE",
            "reason": f"{type(exc).__name__}: {exc}",
        }


def _section_available(section: dict[str, Any]) -> bool:
    return str(section.get("status", "")).upper() not in {"UNAVAILABLE", "DECISION_UNAVAILABLE"}


async def run_veto_deep_research(
    symbol: str,
    *,
    direction: str | None = None,
    horizon: str = "24h",
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    """Orchestrate a compact institutional-style VETO research packet.

    The orchestrator does not create a new trade verdict. It collects independent
    VETO evidence lanes and explicitly marks unavailable lanes rather than letting
    the LLM fill gaps.
    """
    symbol = symbol.strip().upper()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol is required")
    normalized_direction = None if direction is None else direction.strip().upper()
    if normalized_direction not in {None, "LONG", "SHORT"}:
        raise ValueError("direction must be LONG, SHORT, or omitted")
    if horizon not in {"5m", "15m", "1h", "4h", "24h"}:
        raise ValueError("unsupported horizon")

    age = max(5, min(max_age_seconds, 300))
    jobs = [
        _capture("readiness", get_analysis_readiness(symbol, normalized_direction, max_age_seconds=age)),
        _capture("market_state", get_market_state(symbol, max_age_seconds=age)),
        _capture("cross_asset_explanation", explain_cross_asset_causality(symbol, max_age_seconds=age)),
        _capture(
            "historical_analogues",
            find_historical_analogues(
                symbol,
                horizon=horizon,
                max_age_seconds=age,
                minimum_sample=10,
                top_k=50,
                minimum_similarity=0.60,
            ),
        ),
    ]
    pairs = await asyncio.gather(*jobs)
    sections = {name: payload for name, payload in pairs}
    available = [name for name, payload in sections.items() if _section_available(payload)]
    unavailable = [name for name, payload in sections.items() if not _section_available(payload)]

    market_state = sections["market_state"]
    causality = sections["cross_asset_explanation"]
    analogues = sections["historical_analogues"]

    executive: dict[str, Any] = {
        "symbol": symbol,
        "direction_context": normalized_direction,
        "observed_state": market_state.get("status"),
        "regime": market_state.get("regime") or causality.get("regime"),
        "top_observed_drivers": causality.get("top_observed_drivers", [])[:5],
        "historical_sample_available": bool(analogues.get("available", False)),
        "historical_sample_size": analogues.get("sample_size"),
    }

    return {
        "status": "DEEP_RESEARCH_PACKET" if available else "DECISION_UNAVAILABLE",
        "symbol": symbol,
        "horizon": horizon,
        "direction_context": normalized_direction,
        "executive": executive,
        "sections": sections,
        "coverage": {
            "available_sections": available,
            "unavailable_sections": unavailable,
            "coverage_pct": round(100.0 * len(available) / len(sections), 1),
        },
        "version": DEEP_RESEARCH_VERSION,
        "boundary": (
            "This is an orchestration of observed VETO evidence lanes, not a newly invented LLM research opinion or trade signal. "
            "Cross-asset relationships are explanatory associations rather than proven causal claims, historical analogues are descriptive rather than forecasts, "
            "and unavailable sections remain explicitly unavailable."
        ),
    }
