from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .chatgpt_service import VetoEvidenceUnavailable, explain_decision, get_market_state


INSTRUCTIONS = (
    "VETO provides evidence-grounded market and decision intelligence. "
    "Use its tools when the user asks about current VETO market state or wants an existing VETO decision explained. "
    "Never invent prices, signals, confidence, portfolio values, or decisions. If evidence is missing or stale, report DECISION_UNAVAILABLE. "
    "VETO does not place, route, or execute investment trades."
)

mcp = FastMCP("VETO Market Intelligence", instructions=INSTRUCTIONS)
READ_ONLY = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)


def _unavailable(exc: Exception) -> dict[str, Any]:
    return {
        "status": "DECISION_UNAVAILABLE",
        "reason": str(exc),
        "boundary": "No unsupported market claim or trade recommendation was generated.",
    }


@mcp.tool(
    name="get_market_state",
    description=(
        "Use this when the user asks what VETO currently observes about a market such as BTC, ETH, SOL, or XAU. "
        "Returns fresh observed safety, regime, provider-health, and data-quality evidence; fails closed when evidence is missing or stale."
    ),
    annotations=READ_ONLY,
)
async def get_market_state_tool(symbol: str, max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await get_market_state(symbol, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(
    name="explain_veto_decision",
    description=(
        "Use this when the user has a VETO decision ID and wants to understand why VETO returned ENTER, WAIT, REDUCE, EXIT, VETO, or DECISION_UNAVAILABLE. "
        "Returns the persisted immutable decision, factors, evidence, counter-evidence, risks, confidence, versions, and reconsideration conditions."
    ),
    annotations=READ_ONLY,
)
async def explain_veto_decision_tool(decision_id: str) -> dict[str, Any]:
    try:
        return await explain_decision(decision_id)
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


def main() -> None:
    # FastMCP serves Streamable HTTP; OpenAI's plugin submission should point at the public /mcp endpoint.
    mcp.run(transport="streamable-http")


if __name__ == "__main__":
    main()
