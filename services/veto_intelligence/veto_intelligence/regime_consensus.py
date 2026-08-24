from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable

from .regime_model_governance import MarketRegime


class RegimeConsensusState(StrEnum):
    CONSENSUS = "CONSENSUS"
    DISAGREEMENT = "DISAGREEMENT"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True)
class RegimeVote:
    source: str
    regime: MarketRegime | None
    confidence: Decimal
    healthy: bool = True


@dataclass(frozen=True)
class RegimeConsensus:
    state: RegimeConsensusState
    regime: MarketRegime | None
    confidence: Decimal
    participating_sources: tuple[str, ...]
    reason_codes: tuple[str, ...]


def build_regime_consensus(
    votes: Iterable[RegimeVote],
    *,
    minimum_sources: int = 2,
    minimum_vote_confidence: Decimal = Decimal("0.60"),
    consensus_share: Decimal = Decimal("0.67"),
) -> RegimeConsensus:
    if minimum_sources < 1:
        raise ValueError("minimum_sources must be >= 1")
    if not Decimal("0") <= minimum_vote_confidence <= Decimal("1"):
        raise ValueError("minimum_vote_confidence must be within 0..1")
    if not Decimal("0.5") <= consensus_share <= Decimal("1"):
        raise ValueError("consensus_share must be within 0.5..1")

    usable: list[RegimeVote] = []
    seen: set[str] = set()
    for vote in votes:
        if vote.source in seen:
            raise ValueError("regime vote sources must be unique")
        seen.add(vote.source)
        if not Decimal("0") <= vote.confidence <= Decimal("1"):
            raise ValueError("vote confidence must be within 0..1")
        if vote.healthy and vote.regime is not None and vote.confidence >= minimum_vote_confidence:
            usable.append(vote)

    sources = tuple(sorted(v.source for v in usable))
    if len(usable) < minimum_sources:
        return RegimeConsensus(RegimeConsensusState.INSUFFICIENT, None, Decimal("0"), sources, ("INSUFFICIENT_HEALTHY_REGIME_SOURCES",))

    score: dict[MarketRegime, Decimal] = {}
    total = Decimal("0")
    for vote in usable:
        score[vote.regime] = score.get(vote.regime, Decimal("0")) + vote.confidence
        total += vote.confidence

    winner, winner_score = max(score.items(), key=lambda item: item[1])
    share = winner_score / total if total else Decimal("0")
    if share < consensus_share:
        return RegimeConsensus(RegimeConsensusState.DISAGREEMENT, None, share, sources, ("REGIME_DETECTOR_DISAGREEMENT",))

    return RegimeConsensus(RegimeConsensusState.CONSENSUS, winner, share, sources, ("REGIME_CONSENSUS_CONFIRMED",))
