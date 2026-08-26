from __future__ import annotations

from typing import Any

from .chatgpt_causality import explain_cross_asset_causality
from .chatgpt_deep_research import run_veto_deep_research
from .chatgpt_mcp import READ_ONLY, _unavailable, mcp
from .chatgpt_service import VetoEvidenceUnavailable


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
    try:
        return await explain_cross_asset_causality(
            symbol,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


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
    try:
        return await run_veto_deep_research(
            symbol,
            direction=direction,
            horizon=horizon,
            max_age_seconds=max(5, min(max_age_seconds, 300)),
        )
    except (VetoEvidenceUnavailable, ValueError) as exc:
        return _unavailable(exc)


def main() -> None:
    mcp.run(transport="streamable-http")


if __name__ == "__main__":
    main()
