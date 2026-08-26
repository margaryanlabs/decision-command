from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .chatgpt_autopsy import autopsy_veto_decision
from .chatgpt_catalog import list_supported_markets
from .chatgpt_counterfactual import get_decision_counterfactual
from .chatgpt_exit import review_existing_position
from .chatgpt_opportunities import scan_opportunities
from .chatgpt_readiness import get_analysis_readiness
from .chatgpt_scenario import stress_test_market_scenario
from .chatgpt_service import VetoEvidenceUnavailable, explain_decision, get_market_state
from .chatgpt_similarity import find_historical_analogues
from .chatgpt_sizing import calculate_public_position_size
from .chatgpt_thesis import stress_test_thesis
from .chatgpt_trade import analyze_trade_proposal


INSTRUCTIONS = (
    "VETO provides evidence-grounded market and decision intelligence. "
    "Use list_supported_markets when the user asks what VETO can currently analyze or before deeper analysis of an uncertain symbol. "
    "Use get_analysis_readiness when ChatGPT needs to know whether fresh public evidence is sufficient for deeper analysis and whether private portfolio/execution state is connected. "
    "Use get_market_state for current observed market state, scan_opportunities when the user asks where VETO sees the strongest currently observed setups or whether there is nothing worth doing, find_historical_analogues when the user asks what past market states looked most similar and what measured outcomes followed, stress_test_thesis when the user asks VETO to challenge or second-opinion an investment thesis, stress_test_market_scenario for deterministic what-if shocks over a fresh observed public baseline, analyze_trade_proposal for a concrete trade proposal, calculate_public_position_size when the user explicitly supplies capital and a loss budget and wants deterministic stop-based sizing, review_existing_position when the user wants current exit/reduce/hold intelligence for a prior persisted VETO decision, autopsy_veto_decision when the user asks whether an old decision was good, bad, lucky, unlucky, or correctly blocked, get_decision_counterfactual when the user asks what would make VETO reconsider an existing decision, and explain_veto_decision for an existing VETO decision. "
    "For find_historical_analogues, present similarity and subsequent outcome statistics as descriptive historical evidence only, never as a forecast or probability that the same outcome will repeat. "
    "For stress_test_thesis, translate only assumptions the user actually stated into explicit metric/operator/threshold tests; do not invent hidden assumptions. Unknown assumptions must remain unverified. "
    "For stress_test_market_scenario, treat user-specified shocks as hypothetical inputs rather than forecasts and never claim private portfolio P&L, VaR, liquidation exposure, or account impact without authenticated private state. "
    "For scan_opportunities, treat NO_TRADE as a valid first-class outcome; priority_score is a screening heuristic, never a probability of profit. "
    "For calculate_public_position_size, use only explicit user capital/loss-budget/entry/stop/cap inputs. Never claim the result is portfolio-aware; private holdings, correlation, drawdown, margin and liquidation state are unobserved. "
    "For review_existing_position, present HOLD_REVIEW, REDUCE_OR_HOLD_REVIEW, EXIT_REVIEW, or REASSESS as read-only review postures rather than execution instructions, and do not assume the user actually entered the original trade. "
    "For autopsy_veto_decision, distinguish decision quality from realized outcome using persisted VETO outcome and counterfactual records; profit is not automatically a good decision and loss is not automatically a bad decision. "
    "For get_decision_counterfactual, report only persisted reconsideration conditions; do not invent thresholds or claim a condition guarantees a future ENTER/EXIT outcome. "
    "analyze_trade_proposal prefers the canonical deterministic VETO pretrade engine when a fresh canonical evidence snapshot exists and labels any legacy market-admission fallback explicitly. "
    "Never invent prices, signals, confidence, portfolio values, or decisions. If evidence is missing, stale, expired, or an outcome has not matured yet, report DECISION_UNAVAILABLE. "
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


@mcp.tool(name="list_supported_markets", description="Discover instruments with published VETO runtime evidence, capability types, freshness, and asset class. Presence means evidence exists, not that a trade is recommended.", annotations=READ_ONLY)
async def list_supported_markets_tool(max_age_seconds: int = 120, limit: int = 50) -> dict[str, Any]:
    try:
        return await list_supported_markets(max_age_seconds=max(5, min(max_age_seconds, 3600)), limit=max(1, min(limit, 200)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="get_analysis_readiness", description="Check whether fresh public evidence is sufficient for deeper VETO analysis and whether private portfolio/execution state is connected. Routing/readiness only; no signal is created.", annotations=READ_ONLY)
async def get_analysis_readiness_tool(symbol: str, direction: str | None = None, max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await get_analysis_readiness(symbol, direction, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="get_market_state", description="Return fresh observed VETO safety, regime, provider-health, and data-quality evidence for a market; fail closed when evidence is missing or stale.", annotations=READ_ONLY)
async def get_market_state_tool(symbol: str, max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await get_market_state(symbol, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="scan_opportunities", description="Scan fresh persisted VETO admissions for the strongest currently observed setups or NO_TRADE. priority_score is a screening heuristic, not probability of profit, expected return, or sizing.", annotations=READ_ONLY)
async def scan_opportunities_tool(max_age_seconds: int = 30, limit: int = 5, symbols: list[str] | None = None) -> dict[str, Any]:
    try:
        return await scan_opportunities(max_age_seconds=max(5, min(max_age_seconds, 300)), limit=max(1, min(limit, 20)), symbols=symbols)
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="find_historical_analogues", description="Compare the fresh canonical VETO market state with historical persisted evidence states that have measured outcomes at a requested horizon. Returns sample statistics and explainable nearest analogues. Historical similarity is descriptive evidence, not a forecast.", annotations=READ_ONLY)
async def find_historical_analogues_tool(
    symbol: str,
    horizon: str = "24h",
    max_age_seconds: int = 30,
    minimum_sample: int = 10,
    top_k: int = 50,
    minimum_similarity: float = 0.60,
) -> dict[str, Any]:
    try:
        return await find_historical_analogues(
            symbol,
            horizon=horizon,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
            minimum_sample=max(5, min(minimum_sample, 100)),
            top_k=max(5, min(top_k, 200)),
            minimum_similarity=max(0.0, min(minimum_similarity, 1.0)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="stress_test_thesis", description="Challenge or second-opinion a thesis by testing only explicit user assumptions against fresh observed VETO metrics. Returns SUPPORTS, CONTRADICTS, or UNVERIFIED; survival score is not probability of profit.", annotations=READ_ONLY)
async def stress_test_thesis_tool(symbol: str, direction: str, thesis: str, assumptions: list[dict[str, Any]], max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await stress_test_thesis(symbol, direction, thesis, assumptions, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="stress_test_market_scenario", description="Run a deterministic what-if stress test over a fresh observed public VETO baseline. Each shock supplies metric, mode=set|delta|pct, and value. User shocks are scenarios, not forecasts; private portfolio/account effects are excluded.", annotations=READ_ONLY)
async def stress_test_market_scenario_tool(symbol: str, direction: str, shocks: list[dict[str, Any]], max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await stress_test_market_scenario(symbol, direction, shocks, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="analyze_trade_proposal", description="Evaluate a concrete LONG/SHORT proposal using canonical deterministic VETO pretrade when fresh evidence exists, otherwise an explicitly labeled fresh legacy fallback. Persists a StructuredDecision when canonical. Never executes a trade.", annotations=READ_ONLY)
async def analyze_trade_proposal_tool(symbol: str, direction: str, entry: float, stop: float, target: float, position_size: float, horizon: str = "1h", max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await analyze_trade_proposal(symbol, direction, entry, stop, target, position_size, horizon=horizon, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="calculate_public_position_size", description="Calculate deterministic stop-based position size from explicit capital, exactly one loss budget, entry, stop and optional notional/leverage caps. Public calculator only; no private portfolio state is observed and no trade is executed.", annotations=READ_ONLY)
async def calculate_public_position_size_tool(
    capital_usd: float,
    entry: float,
    stop: float,
    max_loss_usd: float | None = None,
    max_loss_pct: float | None = None,
    max_notional_pct: float = 25.0,
    max_leverage: float = 1.0,
    confidence: float | None = None,
    confidence_scaling: bool = False,
) -> dict[str, Any]:
    try:
        return calculate_public_position_size(
            capital_usd=capital_usd,
            max_loss_usd=max_loss_usd,
            max_loss_pct=max_loss_pct,
            entry=entry,
            stop=stop,
            max_notional_pct=max_notional_pct,
            max_leverage=max_leverage,
            confidence=confidence,
            confidence_scaling=confidence_scaling,
        )
    except ValueError as exc:
        return _unavailable(exc)


@mcp.tool(name="review_existing_position", description="Compare an existing persisted VETO decision with fresh current same-market admission evidence and return a read-only HOLD_REVIEW, REDUCE_OR_HOLD_REVIEW, EXIT_REVIEW, or REASSESS posture. Does not assume the trade was actually entered or execute an exit.", annotations=READ_ONLY)
async def review_existing_position_tool(decision_id: str, max_age_seconds: int = 30) -> dict[str, Any]:
    try:
        return await review_existing_position(decision_id, max_age_seconds=max(5, min(max_age_seconds, 300)))
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="autopsy_veto_decision", description="Review a matured persisted VETO decision using measured outcome, MFE/MAE, stop/target path, risk-adjusted R, counterfactual classification and any stored failure/correction hypothesis. Separates decision quality from realized outcome; does not assume the user executed the trade.", annotations=READ_ONLY)
async def autopsy_veto_decision_tool(decision_id: str, horizon: str = "24h") -> dict[str, Any]:
    try:
        return await autopsy_veto_decision(decision_id, horizon=horizon)
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="get_decision_counterfactual", description="Return only machine-evaluable reconsideration conditions persisted with an immutable VETO decision. Conditions trigger reconsideration; they do not guarantee a particular future verdict.", annotations=READ_ONLY)
async def get_decision_counterfactual_tool(decision_id: str) -> dict[str, Any]:
    try:
        return await get_decision_counterfactual(decision_id)
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


@mcp.tool(name="explain_veto_decision", description="Explain an existing persisted immutable VETO decision with factors, evidence, counter-evidence, risks, confidence, versions, and reconsideration conditions.", annotations=READ_ONLY)
async def explain_veto_decision_tool(decision_id: str) -> dict[str, Any]:
    try:
        return await explain_decision(decision_id)
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


def main() -> None:
    mcp.run(transport="streamable-http")


if __name__ == "__main__":
    main()
