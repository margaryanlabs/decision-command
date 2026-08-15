from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Callable, Sequence

from .context_policy_selector import ContextPolicyEvidence, PolicyContext, select_context_policy
from .ensemble_policy_arbiter import EnsembleVote, ArbitrationResult, arbitrate_policy_votes
from .market_context_encoder import EncodedMarketContext, MarketContextInput, encode_market_context


@dataclass(frozen=True)
class PolicyProposal:
    policy_id: str
    vote: str
    evidence: ContextPolicyEvidence


@dataclass(frozen=True)
class ContextPolicyRuntimeResult:
    market_context: EncodedMarketContext
    arbitration: ArbitrationResult
    selected_policy_ids: tuple[str, ...]


def run_shadow_context_policy(
    *,
    exchange: str,
    symbol: str,
    regime: str,
    market_input: MarketContextInput,
    proposals: Sequence[PolicyProposal],
) -> ContextPolicyRuntimeResult:
    encoded = encode_market_context(market_input)
    if encoded.confidence < Decimal("0.55") or encoded.microstructure_bucket == "DISLOCATED":
        return ContextPolicyRuntimeResult(
            encoded,
            ArbitrationResult("NO_TRADE", Decimal("0"), Decimal("0"), (), "market context is too uncertain/dislocated for policy arbitration"),
            (),
        )

    context = PolicyContext(
        exchange=exchange,
        symbol=symbol,
        regime=regime,
        volatility_bucket=encoded.volatility_bucket,
        liquidity_bucket=encoded.liquidity_bucket,
        session_bucket=encoded.session_bucket,
    )

    votes: list[EnsembleVote] = []
    selected: list[str] = []
    for proposal in proposals:
        selection = select_context_policy(context, [proposal.evidence])
        if selection.decision == "NO_TRADE" or selection.policy_id is None:
            continue
        vote = proposal.vote if proposal.vote in {"SCALP", "INTRADAY", "NO_TRADE"} else "NO_TRADE"
        votes.append(EnsembleVote(
            policy_id=proposal.policy_id,
            vote=vote,  # type: ignore[arg-type]
            evidence_score=selection.score,
            context_confidence=encoded.confidence,
            allocation_cap=selection.allocation_cap,
        ))
        selected.append(proposal.policy_id)

    arbitration = arbitrate_policy_votes(votes)
    return ContextPolicyRuntimeResult(encoded, arbitration, tuple(selected))
