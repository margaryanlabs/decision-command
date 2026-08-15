from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

BalanceDecision = Literal["BALANCED", "REBALANCE", "PAUSE"]


@dataclass(frozen=True)
class StratifiedAssignment:
    arm: Literal["INCUMBENT", "CHALLENGER"]
    symbol: str
    regime: str
    volatility_bucket: str
    liquidity_bucket: str
    session_bucket: str

    @property
    def stratum(self) -> tuple[str, str, str, str, str]:
        return (
            self.symbol,
            self.regime,
            self.volatility_bucket,
            self.liquidity_bucket,
            self.session_bucket,
        )


@dataclass(frozen=True)
class BalanceAssessment:
    decision: BalanceDecision
    total_incumbent: int
    total_challenger: int
    max_stratum_gap: Decimal
    underrepresented_strata: tuple[tuple[str, str, str, str, str], ...]
    reason: str


def audit_experiment_balance(
    assignments: Iterable[StratifiedAssignment],
    *,
    min_total: int = 20,
    max_absolute_gap: Decimal = Decimal("0.20"),
    hard_pause_gap: Decimal = Decimal("0.40"),
    min_per_stratum: int = 6,
) -> BalanceAssessment:
    rows = list(assignments)
    incumbent = sum(1 for r in rows if r.arm == "INCUMBENT")
    challenger = sum(1 for r in rows if r.arm == "CHALLENGER")
    if incumbent + challenger < min_total:
        return BalanceAssessment("BALANCED", incumbent, challenger, Decimal("0"), tuple(), "insufficient traffic for balance intervention")

    strata: dict[tuple[str, str, str, str, str], list[int]] = {}
    for r in rows:
        bucket = strata.setdefault(r.stratum, [0, 0])
        bucket[0 if r.arm == "INCUMBENT" else 1] += 1

    max_gap = Decimal("0")
    under: list[tuple[str, str, str, str, str]] = []
    for key, (i_count, c_count) in strata.items():
        total = i_count + c_count
        if total < min_per_stratum:
            continue
        gap = abs(Decimal(i_count - c_count)) / Decimal(total)
        max_gap = max(max_gap, gap)
        if gap > max_absolute_gap:
            under.append(key)

    if max_gap >= hard_pause_gap:
        return BalanceAssessment("PAUSE", incumbent, challenger, max_gap, tuple(under), "stratified arm imbalance exceeds hard safety threshold")
    if under:
        return BalanceAssessment("REBALANCE", incumbent, challenger, max_gap, tuple(under), "one or more market strata are materially imbalanced")
    return BalanceAssessment("BALANCED", incumbent, challenger, max_gap, tuple(), "paired SHADOW exposure is acceptably balanced across strata")
