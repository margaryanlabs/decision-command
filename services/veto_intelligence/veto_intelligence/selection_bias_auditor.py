from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

Arm = Literal["INCUMBENT", "CHALLENGER"]
OutcomeState = Literal["COMPLETE", "TIMEOUT", "BOOK_MISSING", "SIMULATION_FAILED", "EXIT_PATH_MISSING", "UNRESOLVED"]
BiasDecision = Literal["CLEAR", "WATCH", "BLOCK_PROMOTION"]


@dataclass(frozen=True)
class ExperimentOutcomeObservation:
    arm: Arm
    state: OutcomeState
    symbol: str
    regime: str
    volatility_bucket: str
    liquidity_bucket: str
    session_bucket: str

    @property
    def stratum(self) -> tuple[str, str, str, str, str]:
        return (self.symbol, self.regime, self.volatility_bucket, self.liquidity_bucket, self.session_bucket)


@dataclass(frozen=True)
class SelectionBiasAssessment:
    decision: BiasDecision
    incumbent_total: int
    challenger_total: int
    incumbent_missing_rate: Decimal
    challenger_missing_rate: Decimal
    missing_rate_gap: Decimal
    max_stratum_missing_gap: Decimal
    asymmetric_failure_reasons: tuple[str, ...]
    reason: str


def _rate(missing: int, total: int) -> Decimal:
    if total <= 0:
        return Decimal("1")
    return Decimal(missing) / Decimal(total)


def audit_selection_bias(
    observations: Iterable[ExperimentOutcomeObservation],
    *,
    min_total_per_arm: int = 30,
    watch_missing_gap: Decimal = Decimal("0.08"),
    block_missing_gap: Decimal = Decimal("0.15"),
    block_absolute_missing_rate: Decimal = Decimal("0.20"),
    max_stratum_gap: Decimal = Decimal("0.20"),
    min_stratum_arm_n: int = 5,
) -> SelectionBiasAssessment:
    rows = list(observations)
    by_arm = {"INCUMBENT": [r for r in rows if r.arm == "INCUMBENT"], "CHALLENGER": [r for r in rows if r.arm == "CHALLENGER"]}
    i_total = len(by_arm["INCUMBENT"])
    c_total = len(by_arm["CHALLENGER"])

    def missing_count(arm: Arm) -> int:
        return sum(1 for r in by_arm[arm] if r.state != "COMPLETE")

    i_rate = _rate(missing_count("INCUMBENT"), i_total)
    c_rate = _rate(missing_count("CHALLENGER"), c_total)
    gap = abs(c_rate - i_rate)

    # Failure-reason asymmetry is useful even before hard gating.
    i_reasons = Counter(r.state for r in by_arm["INCUMBENT"] if r.state != "COMPLETE")
    c_reasons = Counter(r.state for r in by_arm["CHALLENGER"] if r.state != "COMPLETE")
    asymmetric: list[str] = []
    for reason in sorted(set(i_reasons) | set(c_reasons)):
        i_reason_rate = _rate(i_reasons[reason], i_total)
        c_reason_rate = _rate(c_reasons[reason], c_total)
        if abs(c_reason_rate - i_reason_rate) >= watch_missing_gap:
            asymmetric.append(reason)

    strata: dict[tuple[str, str, str, str, str], dict[str, list[ExperimentOutcomeObservation]]] = defaultdict(lambda: {"INCUMBENT": [], "CHALLENGER": []})
    for row in rows:
        strata[row.stratum][row.arm].append(row)

    worst_stratum_gap = Decimal("0")
    for arms in strata.values():
        i_rows = arms["INCUMBENT"]
        c_rows = arms["CHALLENGER"]
        if len(i_rows) < min_stratum_arm_n or len(c_rows) < min_stratum_arm_n:
            continue
        i_miss = _rate(sum(1 for r in i_rows if r.state != "COMPLETE"), len(i_rows))
        c_miss = _rate(sum(1 for r in c_rows if r.state != "COMPLETE"), len(c_rows))
        worst_stratum_gap = max(worst_stratum_gap, abs(c_miss - i_miss))

    if i_total < min_total_per_arm or c_total < min_total_per_arm:
        return SelectionBiasAssessment("WATCH", i_total, c_total, i_rate, c_rate, gap, worst_stratum_gap, tuple(asymmetric), "insufficient completed/missing evidence for promotion-quality bias audit")

    if (
        gap >= block_missing_gap
        or c_rate >= block_absolute_missing_rate
        or worst_stratum_gap >= max_stratum_gap
    ):
        return SelectionBiasAssessment("BLOCK_PROMOTION", i_total, c_total, i_rate, c_rate, gap, worst_stratum_gap, tuple(asymmetric), "missing outcomes are materially asymmetric; challenger promotion is not statistically trustworthy")

    if gap >= watch_missing_gap or asymmetric:
        return SelectionBiasAssessment("WATCH", i_total, c_total, i_rate, c_rate, gap, worst_stratum_gap, tuple(asymmetric), "missing outcome pattern warrants continued SHADOW observation")

    return SelectionBiasAssessment("CLEAR", i_total, c_total, i_rate, c_rate, gap, worst_stratum_gap, tuple(), "outcome completion is sufficiently symmetric across experiment arms")
