from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

PolicyVote = Literal["SCALP", "INTRADAY", "NO_TRADE"]
ArbitrationDecision = Literal["SCALP", "INTRADAY", "NO_TRADE"]


@dataclass(frozen=True)
class EnsembleVote:
    policy_id: str
    vote: PolicyVote
    evidence_score: Decimal
    context_confidence: Decimal
    allocation_cap: Decimal


@dataclass(frozen=True)
class ArbitrationResult:
    decision: ArbitrationDecision
    confidence: Decimal
    allocation_cap: Decimal
    supporting_policies: tuple[str, ...]
    reason: str


def arbitrate_policy_votes(
    votes: Sequence[EnsembleVote],
    *,
    min_context_confidence: Decimal = Decimal("0.55"),
    min_policy_score: Decimal = Decimal("0.35"),
    min_margin: Decimal = Decimal("0.10"),
) -> ArbitrationResult:
    eligible = [
        v for v in votes
        if v.context_confidence >= min_context_confidence
        and v.evidence_score >= min_policy_score
        and v.allocation_cap > 0
    ]
    if not eligible:
        return ArbitrationResult("NO_TRADE", Decimal("0"), Decimal("0"), (), "no policy vote has sufficient context/evidence quality")

    explicit_vetoes = [v for v in eligible if v.vote == "NO_TRADE"]
    directional = [v for v in eligible if v.vote in {"SCALP", "INTRADAY"}]
    if explicit_vetoes and directional:
        # A qualified abstention conflicting with an entry policy is uncertainty, not a reason to average risk.
        return ArbitrationResult("NO_TRADE", Decimal("0"), Decimal("0"), tuple(v.policy_id for v in eligible), "qualified policies disagree on whether any trade should exist")
    if explicit_vetoes and not directional:
        return ArbitrationResult("NO_TRADE", Decimal("1"), Decimal("0"), tuple(v.policy_id for v in explicit_vetoes), "all qualified policies prefer no trade")

    score_by_vote = {"SCALP": Decimal("0"), "INTRADAY": Decimal("0")}
    support: dict[str, list[EnsembleVote]] = {"SCALP": [], "INTRADAY": []}
    for v in directional:
        weight = v.evidence_score * v.context_confidence * min(Decimal("1"), v.allocation_cap)
        score_by_vote[v.vote] += weight
        support[v.vote].append(v)

    ranked = sorted(score_by_vote.items(), key=lambda x: x[1], reverse=True)
    best_vote, best_score = ranked[0]
    second_score = ranked[1][1]
    total = best_score + second_score
    if best_score <= 0 or total <= 0:
        return ArbitrationResult("NO_TRADE", Decimal("0"), Decimal("0"), (), "ensemble has no positive weighted support")

    confidence = best_score / total
    margin = (best_score - second_score) / total
    if margin < min_margin:
        return ArbitrationResult("NO_TRADE", confidence, Decimal("0"), tuple(v.policy_id for v in directional), "policy ensemble is too conflicted to choose a trade horizon")

    winners = support[best_vote]
    cap = min((v.allocation_cap for v in winners), default=Decimal("0"))
    return ArbitrationResult(
        best_vote,  # type: ignore[arg-type]
        confidence,
        cap,
        tuple(v.policy_id for v in winners),
        f"weighted policy consensus selected {best_vote} with margin={margin:.4f}",
    )
