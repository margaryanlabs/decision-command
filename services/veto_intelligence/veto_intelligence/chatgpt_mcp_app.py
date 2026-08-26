from __future__ import annotations

import os
from typing import Any

from mcp.server.fastmcp import Context

from .chatgpt_causality import explain_cross_asset_causality
from .chatgpt_decision_card import register_decision_card
from .chatgpt_deep_research import run_veto_deep_research
from .chatgpt_event_intelligence import get_event_risk_state
from .chatgpt_mcp import READ_ONLY, mcp
from .chatgpt_mcp_request_context import trusted_headers_from_mcp_context
from .chatgpt_news_impact import assess_news_market_impact
from .chatgpt_portfolio_public import analyze_explicit_portfolio_impact
from .chatgpt_private_connection_status import get_private_connection_status
from .chatgpt_private_request_auth import principal_from_trusted_headers
from .chatgpt_provider_connection_session import create_provider_onboarding_session, public_onboarding_payload
from .chatgpt_provider_connection_ui import register_provider_connection_card
from .chatgpt_runtime_status import get_runtime_status
from .chatgpt_service import VetoEvidenceUnavailable
from .chatgpt_tool_runtime import run_guarded_tool


register_decision_card(mcp, READ_ONLY)
register_provider_connection_card(mcp, READ_ONLY)


async def _guard(tool: str, operation, *, expected_errors=(VetoEvidenceUnavailable, ValueError)) -> dict[str, Any]:
    return await run_guarded_tool(tool, operation, expected_errors=expected_errors)


@mcp.tool(name="get_veto_service_status", description="Return non-secret operational status for the VETO ChatGPT MCP service: transport, path, uptime, release metadata and explicit safety boundaries. This is service health only; use get_analysis_readiness for symbol-specific evidence freshness.", annotations=READ_ONLY)
async def get_veto_service_status_tool() -> dict[str, Any]:
    return await _guard("get_veto_service_status", get_runtime_status, expected_errors=(ValueError,))


@mcp.tool(name="get_private_connection_status", description="Check whether this authenticated ChatGPT request has a valid owner-scoped private portfolio connection and whether that portfolio snapshot is fresh enough for private pre-trade analysis. Returns connection/readiness metadata only and never exposes holdings, balances, tenant identifiers, owner identifiers, or credentials.", annotations=READ_ONLY)
async def get_private_connection_status_tool(ctx: Context, max_age_seconds: int = 120) -> dict[str, Any]:
    headers = trusted_headers_from_mcp_context(ctx)
    return await _guard("get_private_connection_status", lambda: get_private_connection_status(headers, max_age_seconds=max(5, min(max_age_seconds, 3600))), expected_errors=(ValueError,))


@mcp.tool(name="start_provider_connection", description="Create a short-lived secure handoff URL for connecting a supported read-only portfolio provider such as Binance or Bybit. Provider API keys and secrets must never be pasted into ChatGPT; credential entry happens only on the external HTTPS secure page.", annotations=READ_ONLY)
async def start_provider_connection_tool(ctx: Context, provider: str, ttl_seconds: int = 600) -> dict[str, Any]:
    headers = trusted_headers_from_mcp_context(ctx)

    def build() -> dict[str, Any]:
        principal = principal_from_trusted_headers(headers, required=True)
        assert principal is not None
        session = create_provider_onboarding_session(
            principal,
            provider=provider,
            ttl_seconds=max(60, min(ttl_seconds, 1800)),
        )
        return public_onboarding_payload(session)

    return await _guard("start_provider_connection", build, expected_errors=(ValueError, RuntimeError))


@mcp.tool(name="explain_cross_asset_causality", description="Explain how fresh observed macro, dollar, real-yield, financial-conditions, positioning, derivatives, liquidity, volatility and microstructure inputs relate to the target market inside VETO's decision model. Returns evidence-bounded OBSERVED_ASSOCIATION edges, never claims proof that a single factor caused the price move.", annotations=READ_ONLY)
async def explain_cross_asset_causality_tool(symbol: str, max_age_seconds: int = 30) -> dict[str, Any]:
    return await _guard("explain_cross_asset_causality", lambda: explain_cross_asset_causality(symbol, max_age_seconds=max(5, min(max_age_seconds, 300))))


@mcp.tool(name="get_event_risk_state", description="Return fresh observed scheduled/geopolitical event-risk inputs already present in VETO's canonical market evidence and classify the current event posture. Does not invent unseen calendar events or predict event outcomes.", annotations=READ_ONLY)
async def get_event_risk_state_tool(symbol: str, max_age_seconds: int = 30) -> dict[str, Any]:
    return await _guard("get_event_risk_state", lambda: get_event_risk_state(symbol, max_age_seconds=max(5, min(max_age_seconds, 300))))


@mcp.tool(name="assess_news_market_impact", description="Triage explicitly supplied news/event metadata using novelty, credibility, surprise, directness, priced-in and persistence inputs. The tool does not fetch or verify news; its impact score is a heuristic, not a return forecast or probability of profit.", annotations=READ_ONLY)
async def assess_news_market_impact_tool(headline: str, source: str, affected_assets: list[str], novelty: float, credibility: float, surprise: float, directness: float, priced_in: float, persistence: float, first_order_direction: str = "UNCERTAIN", second_order_channels: list[str] | None = None) -> dict[str, Any]:
    return await _guard("assess_news_market_impact", lambda: assess_news_market_impact(headline=headline, source=source, affected_assets=affected_assets, novelty=novelty, credibility=credibility, surprise=surprise, directness=directness, priced_in=priced_in, persistence=persistence, first_order_direction=first_order_direction, second_order_channels=second_order_channels), expected_errors=(ValueError,))


@mcp.tool(name="analyze_explicit_portfolio_impact", description="Assess the incremental risk of a proposed signed notional against portfolio values explicitly supplied in this request. Returns PORTFOLIO_WITHIN_LIMITS, PORTFOLIO_CAUTION, or PORTFOLIO_VETO using VETO's deterministic portfolio-risk engine. This is ephemeral explicit-input analysis only: it does not connect to an account, fetch holdings, persist portfolio data, infer missing positions, or execute a trade.", annotations=READ_ONLY)
async def analyze_explicit_portfolio_impact_tool(account_equity_usd: float, positions: list[dict[str, Any]], proposed_asset: str, proposed_signed_notional_usd: float, proposed_factor_exposures: dict[str, Any] | None = None, maximum_gross_leverage: float = 1.5, maximum_asset_concentration: float = 0.35) -> dict[str, Any]:
    return await _guard("analyze_explicit_portfolio_impact", lambda: analyze_explicit_portfolio_impact(account_equity_usd=account_equity_usd, positions=positions, proposed_asset=proposed_asset, proposed_signed_notional_usd=proposed_signed_notional_usd, proposed_factor_exposures=proposed_factor_exposures, maximum_gross_leverage=maximum_gross_leverage, maximum_asset_concentration=maximum_asset_concentration), expected_errors=(ValueError,))


@mcp.tool(name="run_veto_deep_research", description="Build a compact institutional-style research packet from independent VETO evidence lanes: readiness, current market state, event risk, cross-asset explanatory graph and measured historical analogues. Unavailable lanes remain unavailable; this orchestrator does not invent a new trade verdict.", annotations=READ_ONLY)
async def run_veto_deep_research_tool(symbol: str, direction: str | None = None, horizon: str = "24h", max_age_seconds: int = 30) -> dict[str, Any]:
    return await _guard("run_veto_deep_research", lambda: run_veto_deep_research(symbol, direction=direction, horizon=horizon, max_age_seconds=max(5, min(max_age_seconds, 300))))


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
    mcp.run(transport="streamable-http", host=host, port=_runtime_port(), path=path)


if __name__ == "__main__":
    main()
