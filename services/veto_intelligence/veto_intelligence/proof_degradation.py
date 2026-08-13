from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Literal

DegradationState = Literal["STABLE", "DEGRADING", "BROKEN", "INSUFFICIENT"]


@dataclass(slots=True, frozen=True)
class ProofPoint:
    expectancy_bps: float | None
    profit_factor: float | None
    max_drawdown_bps: float | None
    calibration_error: float | None
    stable_regimes: int
    weak_regimes: tuple[str, ...] = ()


@dataclass(slots=True)
class DegradationReport:
    state: DegradationState
    reasons: list[str] = field(default_factory=list)
    expectancy_change_bps: float | None = None
    profit_factor_change: float | None = None
    drawdown_change_bps: float | None = None
    calibration_change: float | None = None
    regime_loss: int = 0


def _avg(values: list[float]) -> float | None:
    return sum(values) / len(values) if values else None


def assess_degradation(history: Iterable[ProofPoint], *, baseline_points: int = 3) -> DegradationReport:
    rows = list(history)
    if len(rows) < baseline_points + 1:
        return DegradationReport("INSUFFICIENT", ["INSUFFICIENT_PROOF_HISTORY"])

    current = rows[-1]
    baseline = rows[-(baseline_points + 1):-1]

    exp_base = _avg([x.expectancy_bps for x in baseline if x.expectancy_bps is not None])
    pf_base = _avg([x.profit_factor for x in baseline if x.profit_factor is not None])
    dd_base = _avg([x.max_drawdown_bps for x in baseline if x.max_drawdown_bps is not None])
    cal_base = _avg([x.calibration_error for x in baseline if x.calibration_error is not None])
    regimes_base = round(_avg([float(x.stable_regimes) for x in baseline]) or 0.0)

    exp_change = None if exp_base is None or current.expectancy_bps is None else current.expectancy_bps - exp_base
    pf_change = None if pf_base is None or current.profit_factor is None else current.profit_factor - pf_base
    dd_change = None if dd_base is None or current.max_drawdown_bps is None else current.max_drawdown_bps - dd_base
    cal_change = None if cal_base is None or current.calibration_error is None else current.calibration_error - cal_base
    regime_loss = max(0, regimes_base - current.stable_regimes)

    reasons: list[str] = []
    severe = 0
    moderate = 0

    if current.expectancy_bps is not None and current.expectancy_bps <= 0:
        reasons.append("NON_POSITIVE_EXPECTANCY")
        severe += 1
    elif exp_change is not None and exp_change <= -2.0:
        reasons.append("EXPECTANCY_COLLAPSE")
        severe += 1
    elif exp_change is not None and exp_change <= -0.75:
        reasons.append("EXPECTANCY_DECAY")
        moderate += 1

    if current.profit_factor is not None and current.profit_factor < 1.0:
        reasons.append("PROFIT_FACTOR_BELOW_ONE")
        severe += 1
    elif pf_change is not None and pf_change <= -0.25:
        reasons.append("PROFIT_FACTOR_DECAY")
        moderate += 1

    if dd_change is not None and dd_change >= 80.0:
        reasons.append("DRAWDOWN_EXPANSION")
        severe += 1
    elif dd_change is not None and dd_change >= 35.0:
        reasons.append("DRAWDOWN_RISING")
        moderate += 1

    if cal_change is not None and cal_change >= 0.10:
        reasons.append("CALIBRATION_BREAKDOWN")
        severe += 1
    elif cal_change is not None and cal_change >= 0.05:
        reasons.append("CALIBRATION_DRIFT")
        moderate += 1

    if regime_loss >= 2:
        reasons.append("MULTI_REGIME_EDGE_LOSS")
        severe += 1
    elif regime_loss == 1:
        reasons.append("REGIME_EDGE_LOSS")
        moderate += 1

    if severe >= 1 or moderate >= 3:
        state: DegradationState = "BROKEN"
    elif moderate >= 1:
        state = "DEGRADING"
    else:
        state = "STABLE"

    return DegradationReport(
        state=state,
        reasons=reasons,
        expectancy_change_bps=None if exp_change is None else round(exp_change, 4),
        profit_factor_change=None if pf_change is None else round(pf_change, 4),
        drawdown_change_bps=None if dd_change is None else round(dd_change, 4),
        calibration_change=None if cal_change is None else round(cal_change, 4),
        regime_loss=regime_loss,
    )
