from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .strategy_lab import StrategyCandidate


META_CONTROLLER_VERSION = "meta-controller-v1"


class StrategyAuthority(StrEnum):
    BLOCKED = "BLOCKED"
    SIGNAL_ONLY = "SIGNAL_ONLY"
    SHADOW = "SHADOW"
    PAPER = "PAPER"


@dataclass(frozen=True, slots=True)
class MetaControlInput:
    regime: str
    regime_confidence: float
    fio_state: str
    data_quality: float
    source_independence: float
    red_team_disagreement: float
    event_risk: float
    market_safety: str
    kill_switch_engaged: bool = False


@dataclass(frozen=True, slots=True)
class MetaControlDecision:
    authority: StrategyAuthority
    selected_strategy_id: str | None
    selected_family: str | None
    reasons: tuple[str, ...]
    risk_only: bool
    version: str = META_CONTROLLER_VERSION


_RISK_ONLY_REGIMES = {"CRISIS", "EVENT", "LIQUIDITY_STRESS"}
_UNCERTAIN_REGIMES = {"UNKNOWN", "TRANSITION"}
_RISK_ONLY_FIO_STATES = {"PRE_CRISIS", "EVENT"}


def select_strategy_authority(
    ctx: MetaControlInput,
    candidates: tuple[StrategyCandidate, ...],
) -> MetaControlDecision:
    regime = ctx.regime.upper()
    fio_state = ctx.fio_state.upper()
    safety = ctx.market_safety.upper()
    reasons: list[str] = []

    if ctx.kill_switch_engaged:
        return MetaControlDecision(
            StrategyAuthority.BLOCKED,
            None,
            None,
            ("hierarchical or global kill switch is engaged",),
            True,
        )

    if safety not in {"CLEAN", "CAUTION"}:
        reasons.append(f"market safety is {safety}")
    if regime in _RISK_ONLY_REGIMES:
        reasons.append(f"regime {regime} is risk-only for new entries")
    if fio_state in _RISK_ONLY_FIO_STATES:
        reasons.append(f"FIO state {fio_state} is risk-only for new entries")
    if regime in _UNCERTAIN_REGIMES:
        reasons.append(f"regime {regime} does not support strategy authority")
    if ctx.regime_confidence < 0.55:
        reasons.append("regime confidence is too low")
    if ctx.data_quality < 70.0:
        reasons.append("data quality is too low")
    if ctx.source_independence < 0.50:
        reasons.append("source independence is too low")
    if ctx.red_team_disagreement > 0.72:
        reasons.append("red-team disagreement is too high")
    if ctx.event_risk >= 0.75:
        reasons.append("event risk is too high")

    risk_only = regime in _RISK_ONLY_REGIMES or fio_state in _RISK_ONLY_FIO_STATES
    if risk_only:
        return MetaControlDecision(StrategyAuthority.BLOCKED, None, None, tuple(reasons), True)
    if regime in _UNCERTAIN_REGIMES:
        return MetaControlDecision(StrategyAuthority.SIGNAL_ONLY, None, None, tuple(reasons), False)

    eligible = [row for row in candidates if row.state == "ELIGIBLE"]
    shadow = [row for row in candidates if row.state == "SHADOW_ONLY"]
    selected = eligible[0] if eligible else shadow[0] if shadow else None
    if selected is None:
        reasons.append("no strategy is eligible for the current evidence state")
        return MetaControlDecision(StrategyAuthority.SIGNAL_ONLY, None, None, tuple(reasons), False)

    # Conservative authority ladder. The meta-controller never grants live authority.
    if safety != "CLEAN":
        authority = StrategyAuthority.SHADOW
        reasons.append("market safety is not CLEAN; strategy remains shadow-only")
    elif selected.state != "ELIGIBLE":
        authority = StrategyAuthority.SHADOW
        reasons.extend(selected.reasons)
    elif ctx.regime_confidence < 0.65:
        authority = StrategyAuthority.SHADOW
        reasons.append("regime confidence does not clear paper threshold")
    elif ctx.data_quality < 76.0:
        authority = StrategyAuthority.SHADOW
        reasons.append("data quality does not clear paper threshold")
    elif ctx.source_independence < 0.65:
        authority = StrategyAuthority.SHADOW
        reasons.append("independent evidence does not clear paper threshold")
    elif ctx.red_team_disagreement > 0.55:
        authority = StrategyAuthority.SHADOW
        reasons.append("red-team disagreement does not clear paper threshold")
    elif ctx.event_risk > 0.58:
        authority = StrategyAuthority.SHADOW
        reasons.append("event risk does not clear paper threshold")
    else:
        authority = StrategyAuthority.PAPER

    return MetaControlDecision(
        authority,
        selected.strategy_id,
        selected.family.value,
        tuple(dict.fromkeys(reasons)),
        False,
    )
