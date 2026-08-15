from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

PolicyDecision = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class PolicyContext:
    exchange: str
    symbol: str
    regime: str
    volatility_bucket: str
    liquidity_bucket: str
    session_bucket: str


@dataclass(frozen=True)
class ContextPolicyEvidence:
    policy_id: str
    role: str
    context: PolicyContext
    holdout_windows: int
    eval_n: int
    eval_mean_bps: Decimal
    eval_win_rate: Decimal
    stability_ratio: Decimal
    max_drawdown_bps: Decimal
    recent_mean_bps: Decimal


@dataclass(frozen=True)
class ContextPolicySelection:
    decision: PolicyDecision
    policy_id: str | None
    allocation_cap: Decimal
    score: Decimal
    reason: str


def _same_context(a: PolicyContext, b: PolicyContext) -> bool:
    return a == b


def _score(e: ContextPolicyEvidence) -> Decimal:
    # Evidence-weighted and downside-aware. This score only ranks already-qualified
    # shadow policies; it never authorizes real-money execution.
    sample = min(Decimal("1"), Decimal(e.eval_n) / Decimal("500"))
    windows = min(Decimal("1"), Decimal(e.holdout_windows) / Decimal("5"))
    hit = max(Decimal("0"), min(Decimal("1"), (e.eval_win_rate - Decimal("0.45")) / Decimal("0.20")))
    stability = max(Decimal("0"), min(Decimal("1"), e.stability_ratio))
    drawdown_penalty = min(Decimal("1"), abs(e.max_drawdown_bps) / Decimal("500"))
    recency = Decimal("1") if e.recent_mean_bps > 0 else Decimal("0")
    edge = max(Decimal("0"), min(Decimal("1"), e.eval_mean_bps / Decimal("10")))
    return (edge * Decimal("0.30") + hit * Decimal("0.20") + stability * Decimal("0.20") + sample * Decimal("0.10") + windows * Decimal("0.10") + recency * Decimal("0.10")) * (Decimal("1") - drawdown_penalty * Decimal("0.50"))


def select_context_policy(
    context: PolicyContext,
    evidence: Sequence[ContextPolicyEvidence],
    *,
    min_eval_n: int = 100,
    min_holdout_windows: int = 2,
    min_score: Decimal = Decimal("0.35"),
) -> ContextPolicySelection:
    exact = [e for e in evidence if _same_context(e.context, context) and e.role in {"CHAMPION", "CHALLENGER"}]
    qualified = [
        e for e in exact
        if e.eval_n >= min_eval_n
        and e.holdout_windows >= min_holdout_windows
        and e.eval_mean_bps > 0
        and e.recent_mean_bps > 0
        and e.stability_ratio >= Decimal("0.40")
    ]
    if not qualified:
        return ContextPolicySelection("NO_TRADE", None, Decimal("0"), Decimal("0"), "no policy has sufficient exact-context holdout evidence")

    ranked = sorted(qualified, key=lambda e: (_score(e), e.role == "CHAMPION", e.eval_n), reverse=True)
    best = ranked[0]
    score = _score(best)
    if score < min_score:
        return ContextPolicySelection("NO_TRADE", None, Decimal("0"), score, "best exact-context policy evidence is too weak")

    if best.role == "CHALLENGER":
        return ContextPolicySelection("REDUCE", best.policy_id, Decimal("0.10"), score, "challenger may receive bounded SHADOW allocation only")
    return ContextPolicySelection("ALLOW", best.policy_id, Decimal("1"), score, "exact-context SHADOW champion selected")
