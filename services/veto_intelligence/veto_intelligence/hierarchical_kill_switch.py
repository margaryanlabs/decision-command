from __future__ import annotations

from dataclasses import dataclass


KILL_SWITCH_VERSION = "hierarchical-kill-switch-v1"


@dataclass(frozen=True, slots=True)
class KillSwitchState:
    global_switch: bool = False
    data_quality_switch: bool = False
    venue_switches: frozenset[str] = frozenset()
    strategy_switches: frozenset[str] = frozenset()
    asset_switches: frozenset[str] = frozenset()
    account_switches: frozenset[str] = frozenset()
    version: str = KILL_SWITCH_VERSION


@dataclass(frozen=True, slots=True)
class KillSwitchDecision:
    blocked: bool
    reasons: tuple[str, ...]
    quarantined_venue: bool
    version: str = KILL_SWITCH_VERSION


def evaluate_kill_switch(
    state: KillSwitchState,
    *,
    venue: str | None = None,
    strategy_id: str | None = None,
    asset: str | None = None,
    account_id: str | None = None,
) -> KillSwitchDecision:
    reasons: list[str] = []
    if state.global_switch:
        reasons.append("GLOBAL_KILL_SWITCH")
    if state.data_quality_switch:
        reasons.append("DATA_QUALITY_KILL_SWITCH")
    if strategy_id and strategy_id in state.strategy_switches:
        reasons.append(f"STRATEGY_KILL_SWITCH:{strategy_id}")
    if asset and asset in state.asset_switches:
        reasons.append(f"ASSET_KILL_SWITCH:{asset}")
    if account_id and account_id in state.account_switches:
        reasons.append(f"ACCOUNT_KILL_SWITCH:{account_id}")
    venue_blocked = bool(venue and venue in state.venue_switches)
    if venue_blocked:
        reasons.append(f"VENUE_QUARANTINE:{venue}")
    return KillSwitchDecision(bool(reasons), tuple(reasons), venue_blocked)
