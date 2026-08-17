from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

Level = Literal["EXACT", "REGIME_PARENT", "SYMBOL_VENUE_PARENT", "VENUE_GLOBAL"]
State = Literal["LOCAL_ONLY", "ANCESTRY_PROBATION", "ADAPT", "RESTRICT", "INSUFFICIENT", "CONTAMINATED"]

ADVERSE = {"MARKET_IMPACT", "SLIPPAGE", "LATENCY", "RECOVERY"}


@dataclass(frozen=True)
class EvidenceNode:
    level: Level
    context_key: str
    groups: int
    adverse_groups: int
    provenance_hash: str


@dataclass(frozen=True)
class AncestryDecision:
    state: State
    participation_multiplier: Decimal
    local_groups: int
    local_adverse_rate: Decimal
    effective_adverse_rate: Decimal
    borrowed_weight: Decimal
    ancestry_depth_used: int
    reason: str


def assess_policy_learning_ancestry(
    nodes: Sequence[EvidenceNode],
    *,
    min_local_groups: int = 4,
    full_local_groups: int = 12,
) -> AncestryDecision:
    if not nodes:
        return AncestryDecision("INSUFFICIENT", Decimal("0"), 0, Decimal("0"), Decimal("0"), Decimal("0"), 0, "no evidence ancestry supplied")

    prov = [n.provenance_hash for n in nodes]
    if any(not p for p in prov) or len(prov) != len(set(prov)):
        return AncestryDecision("CONTAMINATED", Decimal("0"), 0, Decimal("0"), Decimal("0"), Decimal("0"), 0, "missing or reused ancestry provenance")
    if any(n.groups < 0 or n.adverse_groups < 0 or n.adverse_groups > n.groups for n in nodes):
        return AncestryDecision("CONTAMINATED", Decimal("0"), 0, Decimal("0"), Decimal("0"), Decimal("0"), 0, "invalid ancestry counts")

    exact = [n for n in nodes if n.level == "EXACT"]
    if len(exact) != 1:
        return AncestryDecision("CONTAMINATED", Decimal("0"), 0, Decimal("0"), Decimal("0"), Decimal("0"), 0, "exactly one EXACT node is required")
    local = exact[0]
    local_rate = _rate(local)

    # No local evidence means ancestors may inform research priors, never execution.
    if local.groups == 0:
        return AncestryDecision("LOCAL_ONLY", Decimal("0"), 0, Decimal("0"), Decimal("0"), Decimal("0"), 0, "ancestor evidence cannot substitute for local observations")

    # Fixed maximum ancestry weights by distance. Wider priors are deliberately weaker.
    caps = {
        "REGIME_PARENT": Decimal("0.15"),
        "SYMBOL_VENUE_PARENT": Decimal("0.07"),
        "VENUE_GLOBAL": Decimal("0.03"),
    }
    # Borrowing fades as local evidence grows and reaches zero at full_local_groups.
    fade = max(Decimal("0"), Decimal("1") - Decimal(local.groups) / Decimal(max(1, full_local_groups)))

    weighted_sum = local_rate
    total_weight = Decimal("1")
    borrowed = Decimal("0")
    depth = 0
    ordered = ["REGIME_PARENT", "SYMBOL_VENUE_PARENT", "VENUE_GLOBAL"]
    for idx, level in enumerate(ordered, start=1):
        matches = [n for n in nodes if n.level == level]
        if len(matches) > 1:
            return AncestryDecision("CONTAMINATED", Decimal("0"), local.groups, local_rate, local_rate, Decimal("0"), 0, f"multiple {level} nodes supplied")
        if not matches or matches[0].groups == 0:
            continue
        node = matches[0]
        weight = caps[level] * fade
        if weight <= 0:
            continue
        weighted_sum += _rate(node) * weight
        total_weight += weight
        borrowed += weight
        depth = idx

    effective = weighted_sum / total_weight

    # Local evidence owns the floor: good ancestors can never erase local adversity.
    risk_rate = max(local_rate, effective)
    if local.groups < min_local_groups:
        return AncestryDecision("ANCESTRY_PROBATION", Decimal("0"), local.groups, local_rate, risk_rate, borrowed, depth, "local evidence is too thin for live execution despite ancestry priors")
    if risk_rate >= Decimal("0.60"):
        return AncestryDecision("RESTRICT", Decimal("0.50"), local.groups, local_rate, risk_rate, borrowed, depth, "local/effective adverse execution rate requires restriction")
    if risk_rate >= Decimal("0.30"):
        return AncestryDecision("ADAPT", Decimal("0.75"), local.groups, local_rate, risk_rate, borrowed, depth, "material adverse execution rate requires adaptation")

    # Even very favorable ancestry does not promote beyond local evidence semantics.
    return AncestryDecision("ADAPT", Decimal("0.90"), local.groups, local_rate, risk_rate, borrowed, depth, "ancestry supports bounded adaptation; full stability remains a local-evidence decision")


def _rate(node: EvidenceNode) -> Decimal:
    if node.groups == 0:
        return Decimal("0")
    return Decimal(node.adverse_groups) / Decimal(node.groups)
