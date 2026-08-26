from __future__ import annotations

import os
from typing import Any, Awaitable, Callable

from .chatgpt_causality import explain_cross_asset_causality
from .chatgpt_decision_card import register_decision_card
from .chatgpt_deep_research import run_veto_deep_research
from .chatgpt_event_intelligence import get_event_risk_state
from .chatgpt_mcp import READ_ONLY, _unavailable, mcp
from .chatgpt_news_impact import assess_news_market_impact
from .chatgpt_public_guard import (
    PublicRateLimitExceeded,
    begin_public_request,
    finish_public_request,
)
from .chatgpt_runtime_status import get_runtime_status
from .chatgpt_service import VetoEvidenceUnavailable


register_decision_card(mcp, READ_ONLY)


async def _guarded_async(tool: str, call: Callable[[], Awaitable[dict[str, Any]]]) -> dict[str, Any]:
    try:
        context = begin_public_request(tool)
    except (PublicRateLimitExceeded, RuntimeError, ValueError) as exc:
        return _unavailable(exc)
    try:
        payload = await call()
    except (VetoEvidenceUnavailable, ValueError) as exc:
        payload = _unavailable(exc)
    return finish_public_request(context, payload)


def _guarded_sync(tool: str, call: Callable[[], dict[str, Any]]) -> dict[str, Any]:
    try:
        context = begin_public_request(tool)
    except (PublicRateLimitExceeded, RuntimeError, ValueError) as exc:
        return _unavailable(exc)
    try:
        payload = call()
    except ValueError as exc:
        payload = _unavailable(exc)
    return finish_public_request(context, payload)


@mcp.tool(
    name="get_veto_service_status",
    description=(
        "Return non-secret operational status for the VETO ChatGPT MCP service: transport, path, uptime, release metadata and explicit safety boundaries. "
        "This is service health only; use get_analysis_readiness for symbol-specific evidence freshness."
    ),
    annotations=READ_ONLY,
)
async def get_veto_service_status_tool() -> dict[str, Any]:
    return _guarded_sync("get_veto_service_status", get_runtime_status)


@mcp.tool(
    name="explain_cross_asset_causality",
    description=(
        "Explain how fresh observed macro, dollar, real-yield, financial-conditions, positioning, derivatives, liquidity, volatility and microstructure inputs relate to the target market inside VETO's decision model. "
        "Returns evidence-bounded OBSERVED_ASSOCIATION edges, never claims proof that a single factor caused the price move."
    ),
    annotations=READ_ONLY,
)
async def explain_cross_asset_causality_tool(
    symbol: str,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    return await _guarded_async(
        "explain_cross_asset_causality",
        lambda: explain_cross_asset_causality(
            symbol,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        ),
    )


@mcp.tool(
    name="get_event_risk_state",
    description=(
        "Return fresh observed scheduled/geopolitical event-risk inputs already present in VETO's canonical market evidence and classify the current event posture. "
        "Does not invent unseen calendar events or predict event outcomes."
    ),
    annotations=READ_ONLY,
)
async def get_event_risk_state_tool(
    symbol: str,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    return await _guarded_async(
        "get_event_risk_state",
        lambda: get_event_risk_state(
            symbol,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        ),
    )


@mcp.tool(
    name="assess_news_market_impact",
    description=(
        "Triage explicitly supplied news/event metadata using novelty, credibility, surprise, directness, priced-in and persistence inputs. "
        "The tool does not fetch or verify news; its impact score is a heuristic, not a return forecast or probability of profit."
    ),
    annotations=READ_ONLY,
)
async def assess_news_market_impact_tool(
    headline: str,
    source: str,
    affected_assets: list[str],
    novelty: float,
    credibility: float,
    surprise: float,
    directness: float,
    priced_in: float,
    persistence: float,
    first_order_direction: str = "UNCERTAIN",
    second_order_channels: list[str] | None = None,
) -> dict[str, Any]:
    return _guarded_sync(
        "assess_news_market_impact",
        lambda: assess_news_market_impact(
            headline=headline,
            source=source,
            affected_assets=affected_assets,
            novelty=novelty,
            credibility=credibility,
            surprise=surprise,
            directness=directness,
            priced_in=priced_in,
            persistence=persistence,
            first_order_direction=first_order_direction,
            second_order_channels=second_order_channels,
        ),
    )


@mcp.tool(
    name="run_veto_deep_research",
    description=(
        "Build a compact institutional-style research packet from independent VETO evidence lanes: readiness, current market state, cross-asset explanatory graph and measured historical analogues. "
        "Unavailable lanes remain unavailable; this orchestrator does not invent a new trade verdict."
    ),
    annotations=READ_ONLY,
)
async def run_veto_deep_research_tool(
    symbol: str,
    direction: str | None = None,
    horizon: str = "24h",
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    return await _guarded_async(
        "run_veto_deep_research",
        lambda: run_veto_deep_research(
            symbol,
            direction=direction,
            horizon=horizon,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        ),
    )


def _runtime_port() -> int:
    raw = os.getenv("PORT", os.getenv("VETO_MCP_PORT", "8000"))
    try:
        port = int(raw)
    except ValueError as exc:
        raise RuntimeError("PORT/VETO_MCP_PORT must be an integer") from exc
    if not 1 <= port <= 65535:
        raise RuntimeError("PORT/VETO_MCP_PORT must be between 1 and 65535")
    return port


def main() -> None:
    host = os.getenv("VETO_MCP_HOST", "0.0.0.0")
    path = os.getenv("VETO_MCP_PATH", "/mcp")
    if not path.startswith("/"):
        raise RuntimeError("VETO_MCP_PATH must start with '/'")
    mcp.run(
        transport="streamable-http",
        host=host,
        port=_runtime_port(),
        path=path,
    )


if __name__ == "__main__":
    main()
