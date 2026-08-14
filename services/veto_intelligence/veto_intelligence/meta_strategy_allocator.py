from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Mapping, Sequence


@dataclass(frozen=True)
class StrategyCandidate:
    key: str
    symbol: str
    expected_edge_bps: Decimal
    volatility_bps: Decimal
    evidence_confidence: Decimal
    requested_risk_usd: Decimal


@dataclass(frozen=True)
class StrategyAllocation:
    key: str
    allocated_risk_usd: Decimal
    allocation_fraction: Decimal
    score: Decimal


def allocate_champion_risk(
    *,
    candidates: Sequence[StrategyCandidate],
    total_risk_budget_usd: Decimal,
    correlations: Mapping[tuple[str, str], Decimal],
    max_strategy_fraction: Decimal = Decimal("0.45"),
    correlation_penalty_threshold: Decimal = Decimal("0.70"),
) -> tuple[StrategyAllocation, ...]:
    """Allocate a finite risk budget across concurrently eligible champion strategies.

    Positive edge and evidence confidence increase allocation; volatility and overlap
    with other candidates reduce it. The allocator can never create risk beyond the
    requested amount or total portfolio budget.
    """
    if total_risk_budget_usd <= 0 or not candidates:
        return ()
    raw: list[tuple[StrategyCandidate, Decimal]] = []
    for c in candidates:
        if c.requested_risk_usd <= 0 or c.expected_edge_bps <= 0 or c.evidence_confidence <= 0:
            continue
        vol = max(abs(c.volatility_bps), Decimal("1"))
        base = c.expected_edge_bps * min(Decimal("1"), c.evidence_confidence) / vol
        overlap = Decimal("0")
        peers = 0
        for other in candidates:
            if other.key == c.key:
                continue
            corr = abs(correlations.get((c.symbol, other.symbol), correlations.get((other.symbol, c.symbol), Decimal("0"))))
            if corr >= correlation_penalty_threshold:
                overlap += corr
                peers += 1
        avg_overlap = overlap / Decimal(peers) if peers else Decimal("0")
        penalty = Decimal("1") + avg_overlap * Decimal("2")
        raw.append((c, base / penalty))
    total_score = sum((score for _, score in raw), Decimal("0"))
    if total_score <= 0:
        return ()

    # First pass caps any single strategy. Unused budget is intentionally left idle;
    # we do not force capital deployment merely because budget exists.
    out: list[StrategyAllocation] = []
    for c, score in raw:
        fraction = min(max_strategy_fraction, score / total_score)
        allocated = min(c.requested_risk_usd, total_risk_budget_usd * fraction)
        out.append(StrategyAllocation(c.key, allocated, allocated / total_risk_budget_usd, score))
    allocated_total = sum((x.allocated_risk_usd for x in out), Decimal("0"))
    if allocated_total > total_risk_budget_usd and allocated_total > 0:
        scale = total_risk_budget_usd / allocated_total
        out = [StrategyAllocation(x.key, x.allocated_risk_usd * scale, x.allocation_fraction * scale, x.score) for x in out]
    return tuple(sorted(out, key=lambda x: x.allocated_risk_usd, reverse=True))
