from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from typing import Iterable, Literal

from .experiment_balance_auditor import BalanceAssessment

Arm = Literal["INCUMBENT", "CHALLENGER"]


@dataclass(frozen=True)
class StratumTraffic:
    key: tuple[str, str, str, str, str]
    incumbent: int
    challenger: int


@dataclass(frozen=True)
class StratifiedScheduleDecision:
    arm: Arm
    challenger_id: str | None
    reason: str


def _stable_unit_interval(*parts: str) -> Decimal:
    digest = sha256("|".join(parts).encode("utf-8")).digest()
    n = int.from_bytes(digest[:8], "big")
    return Decimal(n) / Decimal(2**64 - 1)


def choose_stratified_assignment(
    *,
    family_id: str,
    episode_id: str,
    context_key: str,
    stratum_key: tuple[str, str, str, str, str],
    challenger_ids: Iterable[str],
    traffic: Iterable[StratumTraffic],
    balance: BalanceAssessment,
    family_incumbent: int = 0,
    family_challenger: int = 0,
    family_challenger_cap: Decimal = Decimal("0.20"),
) -> StratifiedScheduleDecision:
    if family_challenger_cap < 0 or family_challenger_cap > 1:
        raise ValueError("family_challenger_cap must be between 0 and 1")

    challengers = sorted(set(challenger_ids))
    if not challengers:
        return StratifiedScheduleDecision("INCUMBENT", None, "no active challengers")
    if balance.decision == "PAUSE":
        return StratifiedScheduleDecision("INCUMBENT", None, "experiment paused until stratified imbalance is corrected")

    family_total = family_incumbent + family_challenger
    if family_total > 0:
        challenger_share = Decimal(family_challenger) / Decimal(family_total)
        if challenger_share >= family_challenger_cap:
            return StratifiedScheduleDecision("INCUMBENT", None, "family exploration cap already reached")

    by_key = {row.key: row for row in traffic}
    row = by_key.get(stratum_key, StratumTraffic(stratum_key, 0, 0))
    total = row.incumbent + row.challenger

    # Rebalancing may redirect the *next allowed exploration episode* into an
    # underrepresented stratum, but it may never override the family exploration cap.
    challenger_underrepresented = row.challenger < row.incumbent
    must_rebalance = balance.decision == "REBALANCE" and stratum_key in balance.underrepresented_strata and challenger_underrepresented

    u = _stable_unit_interval(family_id, episode_id, context_key, "/".join(stratum_key))
    if not must_rebalance and u >= family_challenger_cap:
        return StratifiedScheduleDecision("INCUMBENT", None, "control allocation preserved")

    # Use a second deterministic draw so assignment remains replay-stable while
    # distributing paired episodes across active challengers.
    idx_seed = _stable_unit_interval("challenger", family_id, episode_id, context_key, str(total))
    idx = min(len(challengers) - 1, int(idx_seed * Decimal(len(challengers))))
    return StratifiedScheduleDecision("CHALLENGER", challengers[idx], "stratified paired assignment" if not must_rebalance else "targeted stratum rebalancing assignment")
