from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import StrEnum
from typing import Iterable


CAPITAL_FLOW_GRAPH_VERSION = "capital-flow-graph-v1"


class CapitalNode(StrEnum):
    CASH_USD = "CASH_USD"
    STABLECOINS = "STABLECOINS"
    CRYPTO_SPOT = "CRYPTO_SPOT"
    CRYPTO_DERIVATIVES = "CRYPTO_DERIVATIVES"
    DEFI = "DEFI"
    GOLD = "GOLD"
    TREASURIES = "TREASURIES"
    EQUITIES = "EQUITIES"
    COMMODITIES = "COMMODITIES"


@dataclass(slots=True, frozen=True)
class CapitalFlowObservation:
    observation_id: str
    source_node: CapitalNode
    destination_node: CapitalNode
    normalized_impulse: float
    amount_usd: float | None
    observed_at: datetime
    source: str
    quality: float
    evidence_reference: str


@dataclass(slots=True, frozen=True)
class CapitalFlowEdge:
    source_node: CapitalNode
    destination_node: CapitalNode
    impulse: float
    amount_usd: float | None
    quality: float
    observations: int
    evidence_references: tuple[str, ...]


@dataclass(slots=True, frozen=True)
class CapitalFlowSnapshot:
    observed_at: datetime
    edges: tuple[CapitalFlowEdge, ...]
    strongest_inflow: CapitalNode | None
    strongest_outflow: CapitalNode | None
    coverage: float
    confidence: float
    calculation_version: str = CAPITAL_FLOW_GRAPH_VERSION


def build_capital_flow_graph(
    observations: Iterable[CapitalFlowObservation],
    *,
    observed_at: datetime | None = None,
) -> CapitalFlowSnapshot:
    deduped = {row.observation_id: row for row in observations}
    grouped: dict[tuple[CapitalNode, CapitalNode], list[CapitalFlowObservation]] = {}
    for row in deduped.values():
        if row.source_node == row.destination_node:
            continue
        grouped.setdefault((row.source_node, row.destination_node), []).append(row)
    edges: list[CapitalFlowEdge] = []
    net: dict[CapitalNode, float] = {node: 0.0 for node in CapitalNode}
    for (source, destination), rows in grouped.items():
        weights = [max(0.0, min(100.0, row.quality)) / 100 for row in rows]
        total_weight = sum(weights)
        impulse = 0.0 if total_weight <= 0 else sum(
            row.normalized_impulse * weight for row, weight in zip(rows, weights)
        ) / total_weight
        amounts = [row.amount_usd for row in rows if row.amount_usd is not None]
        amount = None if not amounts else sum(amounts)
        quality = 0.0 if not weights else sum(weights) / len(weights) * 100
        edge = CapitalFlowEdge(
            source,
            destination,
            round(impulse, 4),
            amount,
            round(quality, 1),
            len(rows),
            tuple(sorted({row.evidence_reference for row in rows})),
        )
        edges.append(edge)
        net[source] -= impulse
        net[destination] += impulse
    strongest_inflow = max(net, key=net.get) if edges else None
    strongest_outflow = min(net, key=net.get) if edges else None
    node_coverage = len({node for edge in edges for node in (edge.source_node, edge.destination_node)}) / len(CapitalNode)
    confidence = (
        sum(edge.quality for edge in edges) / len(edges) * node_coverage
        if edges
        else 0.0
    )
    return CapitalFlowSnapshot(
        observed_at or datetime.now(timezone.utc),
        tuple(sorted(edges, key=lambda edge: abs(edge.impulse), reverse=True)),
        strongest_inflow,
        strongest_outflow,
        round(node_coverage * 100, 1),
        round(confidence, 1),
    )
