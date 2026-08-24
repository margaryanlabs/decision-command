from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable, Literal

DecisionState = Literal["ENTER", "WAIT", "REDUCE", "EXIT", "VETO"]


class ProofVerdict(StrEnum):
    INSUFFICIENT = "INSUFFICIENT"
    WEAK = "WEAK"
    VALID = "VALID"
    STRONG = "STRONG"


@dataclass(frozen=True)
class DecisionOutcome:
    decision_id: str
    decision: DecisionState
    asset: str
    regime: str
    strategy: str
    confidence: Decimal
    realized_return_bps: Decimal
    counterfactual_return_bps: Decimal
    fees_bps: Decimal = Decimal("0")
    slippage_bps: Decimal = Decimal("0")
    funding_bps: Decimal = Decimal("0")

    @property
    def net_return_bps(self) -> Decimal:
        return self.realized_return_bps - self.fees_bps - self.slippage_bps - self.funding_bps

    @property
    def prevented_return_bps(self) -> Decimal:
        if self.decision not in {"WAIT", "VETO"}:
            return Decimal("0")
        return -self.counterfactual_return_bps


@dataclass(frozen=True)
class CalibrationBucket:
    lower: Decimal
    upper: Decimal
    n: int
    mean_confidence: Decimal
    observed_success_rate: Decimal
    absolute_gap: Decimal


@dataclass(frozen=True)
class SlicePerformance:
    key: str
    n: int
    mean_net_bps: Decimal
    win_rate: Decimal
    veto_count: int
    false_veto_rate: Decimal
    prevented_loss_bps: Decimal


@dataclass(frozen=True)
class ProofReport:
    n: int
    mean_net_bps: Decimal
    win_rate: Decimal
    expected_calibration_error: Decimal
    false_veto_rate: Decimal
    prevented_loss_bps: Decimal
    regime_performance: tuple[SlicePerformance, ...]
    strategy_performance: tuple[SlicePerformance, ...]
    calibration: tuple[CalibrationBucket, ...]
    verdict: ProofVerdict
    reasons: tuple[str, ...]


def _mean(values: Iterable[Decimal]) -> Decimal:
    rows = tuple(values)
    return sum(rows, Decimal("0")) / Decimal(len(rows)) if rows else Decimal("0")


def _success(row: DecisionOutcome) -> bool:
    if row.decision in {"WAIT", "VETO"}:
        return row.counterfactual_return_bps <= 0
    return row.net_return_bps > 0


def build_calibration(
    outcomes: Iterable[DecisionOutcome],
    *,
    bucket_width: Decimal = Decimal("0.10"),
) -> tuple[CalibrationBucket, ...]:
    if bucket_width <= 0 or bucket_width > 1:
        raise ValueError("bucket_width must be within (0, 1]")
    rows = tuple(outcomes)
    for row in rows:
        if not Decimal("0") <= row.confidence <= Decimal("1"):
            raise ValueError("confidence must be within 0..1")

    buckets: list[CalibrationBucket] = []
    lower = Decimal("0")
    while lower < 1:
        upper = min(Decimal("1"), lower + bucket_width)
        if upper == 1:
            selected = [r for r in rows if lower <= r.confidence <= upper]
        else:
            selected = [r for r in rows if lower <= r.confidence < upper]
        if selected:
            mean_conf = _mean(r.confidence for r in selected)
            success = Decimal(sum(1 for r in selected if _success(r))) / Decimal(len(selected))
            buckets.append(
                CalibrationBucket(
                    lower,
                    upper,
                    len(selected),
                    mean_conf,
                    success,
                    abs(mean_conf - success),
                )
            )
        lower = upper
    return tuple(buckets)


def _slice(rows: tuple[DecisionOutcome, ...], key: str) -> SlicePerformance:
    vetoes = [r for r in rows if r.decision == "VETO"]
    false_veto = [r for r in vetoes if r.counterfactual_return_bps > 0]
    prevented = sum(
        (max(Decimal("0"), -r.counterfactual_return_bps) for r in vetoes),
        Decimal("0"),
    )
    return SlicePerformance(
        key=key,
        n=len(rows),
        mean_net_bps=_mean(r.net_return_bps for r in rows if r.decision not in {"WAIT", "VETO"}),
        win_rate=(Decimal(sum(1 for r in rows if _success(r))) / Decimal(len(rows))) if rows else Decimal("0"),
        veto_count=len(vetoes),
        false_veto_rate=(Decimal(len(false_veto)) / Decimal(len(vetoes))) if vetoes else Decimal("0"),
        prevented_loss_bps=prevented,
    )


def _group(outcomes: tuple[DecisionOutcome, ...], attr: str) -> tuple[SlicePerformance, ...]:
    keys = sorted({getattr(r, attr) for r in outcomes})
    return tuple(
        _slice(tuple(r for r in outcomes if getattr(r, attr) == key), key)
        for key in keys
    )


def build_proof_report(
    outcomes: Iterable[DecisionOutcome],
    *,
    minimum_n: int = 100,
    strong_n: int = 500,
    minimum_mean_net_bps: Decimal = Decimal("0.50"),
    maximum_ece: Decimal = Decimal("0.10"),
    maximum_false_veto_rate: Decimal = Decimal("0.35"),
) -> ProofReport:
    rows = tuple(outcomes)
    if not rows:
        raise ValueError("at least one outcome is required")
    if minimum_n <= 0 or strong_n < minimum_n:
        raise ValueError("invalid sample thresholds")

    calibration = build_calibration(rows)
    total = Decimal(sum(b.n for b in calibration))
    ece = (
        sum((b.absolute_gap * Decimal(b.n) for b in calibration), Decimal("0")) / total
        if total
        else Decimal("1")
    )
    capital_rows = tuple(r for r in rows if r.decision not in {"WAIT", "VETO"})
    veto_rows = tuple(r for r in rows if r.decision == "VETO")
    mean_net = _mean(r.net_return_bps for r in capital_rows)
    win_rate = Decimal(sum(1 for r in rows if _success(r))) / Decimal(len(rows))
    false_veto_rate = (
        Decimal(sum(1 for r in veto_rows if r.counterfactual_return_bps > 0)) / Decimal(len(veto_rows))
        if veto_rows
        else Decimal("0")
    )
    prevented = sum(
        (max(Decimal("0"), -r.counterfactual_return_bps) for r in veto_rows),
        Decimal("0"),
    )

    reasons: list[str] = []
    if len(rows) < minimum_n:
        reasons.append("INSUFFICIENT_SAMPLE")
    if not capital_rows:
        reasons.append("NO_CAPITAL_DECISIONS")
    elif mean_net < minimum_mean_net_bps:
        reasons.append("NET_EDGE_BELOW_THRESHOLD")
    if ece > maximum_ece:
        reasons.append("CALIBRATION_ERROR_TOO_HIGH")
    if false_veto_rate > maximum_false_veto_rate:
        reasons.append("FALSE_VETO_RATE_TOO_HIGH")

    if len(rows) < minimum_n:
        verdict = ProofVerdict.INSUFFICIENT
    elif reasons:
        verdict = ProofVerdict.WEAK
    elif (
        len(rows) >= strong_n
        and mean_net >= minimum_mean_net_bps * Decimal("2")
        and ece <= maximum_ece / Decimal("2")
    ):
        verdict = ProofVerdict.STRONG
    else:
        verdict = ProofVerdict.VALID

    return ProofReport(
        n=len(rows),
        mean_net_bps=mean_net,
        win_rate=win_rate,
        expected_calibration_error=ece,
        false_veto_rate=false_veto_rate,
        prevented_loss_bps=prevented,
        regime_performance=_group(rows, "regime"),
        strategy_performance=_group(rows, "strategy"),
        calibration=calibration,
        verdict=verdict,
        reasons=tuple(reasons),
    )
