from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .chatgpt_catalog import list_supported_markets
from .chatgpt_counterfactual import get_decision_counterfactual
from .chatgpt_opportunities import scan_opportunities
from .chatgpt_readiness import get_analysis_readiness
from .chatgpt_service import VetoEvidenceUnavailable, explain_decision, get_market_state
from .chatgpt_thesis import stress_test_thesis
from .chatgpt_trade import analyze_trade_proposal


INSTRUCTIONS = (
    "VETO provides evidence-grounded market and decision intelligence. "
    "Use list_supported_markets when the user asks what VETO can currently analyze or before deeper analysis of an uncertain symbol. "
    "Use get_analysis_readiness when ChatGPT needs to know whether fresh public evidence is sufficient for deeper analysis and whether private portfolio/execution state is connected. "
    "Use get_market_state for current observed market state, scan_opportunities when the user asks where VETO sees the strongest currently observed setups or whether there is nothing worth doing, stress_test_thesis when the user asks VETO to challenge or second-opinion an investment thesis, analyze_trade_proposal for a concrete trade proposal, get_decision_counterfactual when the user asks what would make VETO reconsider an existing decision, and explain_veto_decision for an existing VETO decision. "
    "For stress_test_thesis, translate only assumptions the user actually stated into explicit metric/operator/threshold tests; do not invent hidden assumptions. Unknown assumptions must remain unverified. "
    "For scan_opportunities, treat NO_TRADE as a valid first-class outcome; priority_score is a screening heuristic, never a probability of profit. "
    "For get_decision_counterfactual, report only persisted reconsideration conditions; do not invent thresholds or claim a condition guarantees a future ENTER/EXIT outcome. "
    "analyze_trade_proposal prefers the canonical deterministic VETO pretrade engine when a fresh canonical evidence snapshot exists and labels any legacy market-admission fallback explicitly. "
    "Never invent prices, signals, confidence, portfolio values, or decisions. If evidence is missing, stale, or expired, report DECISION_UNAVAILABLE. "
    "VETO does not place, route, modify, or execute investment trades."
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
    name="list_supported_markets",
    description=(
        "Use this to discover which instruments VETO currently has published runtime evidence for, especially when the user asks what markets are supported or names an uncertain symbol. "
        "Returns symbols, inferred asset classes, available capability types, observation freshness and stale/fresh status. Presence means evidence exists, not that a trade is recommended."
    ),
    annotations=READ_ONLY,
)
async def list_supported_markets_tool(max_age_seconds: int = 120, limit: int = 50) -> dict[str, Any]:
    try:
        return await list_supported_markets(
            max_age_seconds=max(5, min(max_age_seconds, 3600)),
            limit=max(1, min(limit, 200)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(
    name="get_analysis_readiness",
    description=(
        "Use this before a deeper VETO analysis when freshness or capability coverage is uncertain. "
        "It reports whether fresh market admission, regime, data-quality and time-integrity evidence are available, and explicitly separates public analysis readiness from authenticated private portfolio/execution readiness. "
        "This is a routing/readiness tool only and never creates a trade signal."
    ),
    annotations=READ_ONLY,
)
async def get_analysis_readiness_tool(
    symbol: str,
    direction: str | None = None,
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    try:
        return await get_analysis_readiness(
            symbol,
            direction,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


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
    name="scan_opportunities",
    description=(
        "Use this when the user asks VETO to scan the supported universe for the strongest currently observed opportunities, best asymmetric setups, or whether there is nothing worth trading. "
        "Ranks only fresh persisted VETO admission rows using existing score, confidence, evidence coverage and observed edge margin. Hard-vetoed rows are demoted, and NO_TRADE is a valid result. "
        "priority_score is a screening heuristic, not probability of profit, expected return, or position sizing."
    ),
    annotations=READ_ONLY,
)
async def scan_opportunities_tool(
    max_age_seconds: int = 30,
    limit: int = 5,
    symbols: list[str] | None = None,
) -> dict[str, Any]:
    try:
        return await scan_opportunities(
            max_age_seconds=max(5, min(max_age_seconds, 300)),
            limit=max(1, min(limit, 20)),
            symbols=symbols,
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(
    name="stress_test_thesis",
    description=(
        "Use this when the user asks VETO to challenge, second-opinion, falsify, or stress-test a market thesis. "
        "Provide the user's thesis, LONG/SHORT/NEUTRAL direction, and only explicit assumptions that can be mapped to observed VETO metrics using metric/operator/threshold. "
        "The tool returns SUPPORTS, CONTRADICTS, or UNVERIFIED per assumption plus an assumption-survival score. That score is NOT a probability of profit. Missing assumptions stay unverified rather than being invented."
    ),
    annotations=READ_ONLY,
)
async def stress_test_thesis_tool(
    symbol: str,
    direction: str,
    thesis: str,
    assumptions: list[dict[str, Any]],
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    try:
        return await stress_test_thesis(
            symbol,
            direction,
            thesis,
            assumptions,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(
    name="analyze_trade_proposal",
    description=(
        "Use this when the user provides a concrete trade idea and asks VETO whether current observed evidence supports, blocks, or requires waiting on it. "
        "Inputs are symbol, LONG/SHORT direction, entry, stop, target, position size and horizon. When fresh canonical evidence exists, VETO runs its deterministic pretrade engine, persists an immutable StructuredDecision with a decision_id, and returns confidence decomposition, top factors, risks, data quality and reconsideration conditions. "
        "If canonical evidence has not yet been published, the tool may return an explicitly labeled fresh legacy market-admission fallback rather than pretending a canonical decision was created. "
        "This is decision support only: it never places a trade and never claims private portfolio impact unless authenticated private state is connected."
    ),
    annotations=READ_ONLY,
)
async def analyze_trade_proposal_tool(
    symbol: str,
    direction: str,
    entry: float,
    stop: float,
    target: float,
    position_size: float,
    horizon: str = "1h",
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    try:
        return await analyze_trade_proposal(
            symbol,
            direction,
            entry,
            stop,
            target,
            position_size,
            horizon=horizon,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(
    name="get_decision_counterfactual",
    description=(
        "Use this when the user has an existing VETO decision ID and asks what would make VETO change its mind, reconsider WAIT/VETO, or what conditions must change before another analysis. "
        "Returns only the machine-evaluable reconsideration conditions persisted with that immutable decision. Conditions trigger reconsideration; they do not guarantee a particular future verdict."
    ),
    annotations=READ_ONLY,
)
async def get_decision_counterfactual_tool(decision_id: str) -> dict[str, Any]:
    try:
        return await get_decision_counterfactual(decision_id)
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
