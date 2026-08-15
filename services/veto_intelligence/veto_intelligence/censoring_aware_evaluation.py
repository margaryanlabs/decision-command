from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

Status = Literal["COMPLETE", "UNRESOLVED"]
Decision = Literal["PASS", "WATCH", "BLOCK"]


@dataclass(frozen=True)
class CensoredOutcome:
    status: Status
    realized_return_bps: Decimal | None
    downside_proxy_bps: Decimal


@dataclass(frozen=True)
class CensoringAssessment:
    decision: Decision
    observed_mean_bps: Decimal
    pessimistic_mean_bps: Decimal
    unresolved_rate: Decimal
    sample_size: int
    reason: str


def evaluate_censored_edge(
    outcomes: Iterable[CensoredOutcome],
    *,
    min_sample: int = 50,
    max_watch_unresolved_rate: Decimal = Decimal("0.10"),
    max_block_unresolved_rate: Decimal = Decimal("0.20"),
    min_pessimistic_edge_bps: Decimal = Decimal("0.25"),
) -> CensoringAssessment:
    rows = list(outcomes)
    n = len(rows)
    if n < min_sample:
        return CensoringAssessment("WATCH", Decimal("0"), Decimal("0"), Decimal("0"), n, "insufficient sample for censoring-aware promotion evidence")

    complete = [r.realized_return_bps for r in rows if r.status == "COMPLETE" and r.realized_return_bps is not None]
    unresolved = [r for r in rows if r.status == "UNRESOLVED"]
    observed_mean = sum(complete, Decimal("0")) / Decimal(len(complete)) if complete else Decimal("0")
    pessimistic_total = sum(complete, Decimal("0")) + sum((r.downside_proxy_bps for r in unresolved), Decimal("0"))
    pessimistic_mean = pessimistic_total / Decimal(n)
    unresolved_rate = Decimal(len(unresolved)) / Decimal(n)

    if unresolved_rate >= max_block_unresolved_rate:
        return CensoringAssessment("BLOCK", observed_mean, pessimistic_mean, unresolved_rate, n, "too many unresolved outcomes for trustworthy promotion evidence")
    if pessimistic_mean <= 0:
        return CensoringAssessment("BLOCK", observed_mean, pessimistic_mean, unresolved_rate, n, "edge disappears under pessimistic unresolved-outcome bounds")
    if unresolved_rate >= max_watch_unresolved_rate or pessimistic_mean < min_pessimistic_edge_bps:
        return CensoringAssessment("WATCH", observed_mean, pessimistic_mean, unresolved_rate, n, "edge remains positive but censoring margin is too thin")
    return CensoringAssessment("PASS", observed_mean, pessimistic_mean, unresolved_rate, n, "edge survives pessimistic censoring bounds")
