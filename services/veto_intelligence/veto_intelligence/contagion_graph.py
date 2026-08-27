from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from .fund_stress import StressPosition, StressScenario


CONTAGION_GRAPH_VERSION = "contagion-graph-v1"


@dataclass(slots=True, frozen=True)
class ContagionEdge:
    source: str
    target: str
    weight: float
    kind: str


@dataclass(slots=True, frozen=True)
class ContagionGraph:
    nodes: tuple[str, ...]
    edges: tuple[ContagionEdge, ...]
    critical_paths: tuple[str, ...]
    version: str = CONTAGION_GRAPH_VERSION


def build_contagion_graph(positions: Iterable[StressPosition], scenario: StressScenario) -> ContagionGraph:
    positions = tuple(positions)
    nodes: set[str] = set()
    edges: list[ContagionEdge] = []
    factor_to_positions: dict[str, list[str]] = {}

    for factor, shock in scenario.factor_shocks.items():
        if shock == 0:
            continue
        factor_node = f"FACTOR:{factor}"
        nodes.add(factor_node)
        for p in positions:
            loading = float(p.factor_exposures.get(factor, 0.0))
            if loading == 0:
                continue
            pos_node = f"POSITION:{p.instrument_id}:{p.account_id}:{p.strategy_id}"
            nodes.add(pos_node)
            weight = abs(float(shock) * loading * p.signed_notional_usd)
            edges.append(ContagionEdge(factor_node, pos_node, round(weight, 2), "FACTOR_TRANSMISSION"))
            factor_to_positions.setdefault(factor, []).append(pos_node)

    if scenario.liquidity_shock > 0:
        liq = "AMPLIFIER:LIQUIDITY"
        nodes.add(liq)
        for p in positions:
            if p.liquidity_haircut <= 0 and scenario.liquidity_shock <= 0:
                continue
            pos_node = f"POSITION:{p.instrument_id}:{p.account_id}:{p.strategy_id}"
            nodes.add(pos_node)
            weight = abs(p.signed_notional_usd) * (p.liquidity_haircut + scenario.liquidity_shock)
            edges.append(ContagionEdge(liq, pos_node, round(weight, 2), "LIQUIDITY_AMPLIFICATION"))

    if scenario.margin_shock > 0:
        margin = "AMPLIFIER:MARGIN"
        nodes.add(margin)
        for p in positions:
            pos_node = f"POSITION:{p.instrument_id}:{p.account_id}:{p.strategy_id}"
            nodes.add(pos_node)
            weight = abs(p.signed_notional_usd) * scenario.margin_shock * max(1.0, p.margin_multiplier)
            edges.append(ContagionEdge(margin, pos_node, round(weight, 2), "MARGIN_AMPLIFICATION"))

    critical: list[str] = []
    for factor, position_nodes in sorted(factor_to_positions.items()):
        unique = tuple(sorted(set(position_nodes)))
        if len(unique) >= 2:
            critical.append(f"{factor} -> " + " -> ".join(unique))
    if scenario.liquidity_shock > 0:
        critical.append("LIQUIDITY_SHOCK -> EXECUTION_HAIRCUT -> PORTFOLIO_LOSS")
    if scenario.margin_shock > 0:
        critical.append("MARGIN_SHOCK -> FORCED_DELEVERAGING_PRESSURE -> PORTFOLIO_LOSS")

    return ContagionGraph(tuple(sorted(nodes)), tuple(edges), tuple(critical))
