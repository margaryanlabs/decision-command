from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable


class DependencyPolarity(StrEnum):
    POSITIVE = "POSITIVE"
    NEGATIVE = "NEGATIVE"


@dataclass(frozen=True)
class DependencyEdge:
    source: str
    target: str
    weight: Decimal
    polarity: DependencyPolarity


@dataclass(frozen=True)
class Shock:
    node: str
    magnitude: Decimal


@dataclass(frozen=True)
class PropagatedImpact:
    node: str
    impact: Decimal
    depth: int
    path: tuple[str, ...]


class DependencyGraph:
    def __init__(self, edges: Iterable[DependencyEdge]) -> None:
        self._edges: dict[str, list[DependencyEdge]] = {}
        seen: set[tuple[str, str]] = set()
        for edge in edges:
            if not edge.source or not edge.target or edge.source == edge.target:
                raise ValueError("invalid dependency edge")
            if edge.weight <= 0 or edge.weight > 1:
                raise ValueError("edge weight must be in (0, 1]")
            key = (edge.source, edge.target)
            if key in seen:
                raise ValueError("duplicate dependency edge")
            seen.add(key)
            self._edges.setdefault(edge.source, []).append(edge)

    def propagate(
        self,
        shock: Shock,
        *,
        max_depth: int = 2,
        min_abs_impact: Decimal = Decimal("0.05"),
    ) -> tuple[PropagatedImpact, ...]:
        if max_depth < 1:
            raise ValueError("max_depth must be >= 1")
        if shock.magnitude == 0:
            return ()

        out: list[PropagatedImpact] = []
        frontier: list[tuple[str, Decimal, int, tuple[str, ...]]] = [
            (shock.node, shock.magnitude, 0, (shock.node,))
        ]
        best_abs: dict[tuple[str, int], Decimal] = {}

        while frontier:
            node, impact, depth, path = frontier.pop(0)
            if depth >= max_depth:
                continue
            for edge in self._edges.get(node, ()):  # directed graph
                if edge.target in path:
                    continue
                sign = Decimal("1") if edge.polarity is DependencyPolarity.POSITIVE else Decimal("-1")
                child = impact * edge.weight * sign
                child_depth = depth + 1
                if abs(child) < min_abs_impact:
                    continue
                key = (edge.target, child_depth)
                if abs(child) <= best_abs.get(key, Decimal("0")):
                    continue
                best_abs[key] = abs(child)
                child_path = path + (edge.target,)
                out.append(PropagatedImpact(edge.target, child, child_depth, child_path))
                frontier.append((edge.target, child, child_depth, child_path))

        return tuple(sorted(out, key=lambda row: (row.depth, row.node, row.path)))
