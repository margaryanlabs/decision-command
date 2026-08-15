from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

MigrationState = Literal["STABLE", "IMPROVED", "MIGRATED", "INSUFFICIENT"]


@dataclass(frozen=True)
class StressLossPoint:
    scenario_id: str
    risk_weight_loss_fraction: Decimal


@dataclass(frozen=True)
class RiskMigrationAssessment:
    state: MigrationState
    before_hhi: Decimal
    after_hhi: Decimal
    before_dominant_scenario: str | None
    after_dominant_scenario: str | None
    after_dominant_share: Decimal
    reason: str


def _clamp_nonnegative(v: Decimal) -> Decimal:
    return max(Decimal("0"), Decimal(v))


def _distribution(points: Sequence[StressLossPoint]) -> tuple[dict[str, Decimal], Decimal]:
    if not points:
        return {}, Decimal("0")
    ids = [p.scenario_id for p in points]
    if len(ids) != len(set(ids)):
        return {}, Decimal("-1")
    vals = {p.scenario_id: _clamp_nonnegative(p.risk_weight_loss_fraction) for p in points}
    total = sum(vals.values(), Decimal("0"))
    if total <= 0:
        return {k: Decimal("0") for k in vals}, Decimal("0")
    shares = {k: v / total for k, v in vals.items()}
    hhi = sum((s * s for s in shares.values()), Decimal("0"))
    return shares, hhi


def assess_risk_migration(
    before: Sequence[StressLossPoint],
    after: Sequence[StressLossPoint],
    *,
    max_hhi_increase: Decimal = Decimal("0.10"),
    max_dominant_share: Decimal = Decimal("0.55"),
) -> RiskMigrationAssessment:
    bshares, bhhi = _distribution(before)
    ashares, ahhi = _distribution(after)
    if bhhi < 0 or ahhi < 0:
        return RiskMigrationAssessment("INSUFFICIENT", Decimal("0"), Decimal("0"), None, None, Decimal("0"), "duplicate scenario IDs")
    if set(bshares) != set(ashares) or not bshares:
        return RiskMigrationAssessment("INSUFFICIENT", max(bhhi, Decimal("0")), max(ahhi, Decimal("0")), None, None, Decimal("0"), "stress scenario universe must be identical before and after")

    bdom = max(bshares, key=bshares.get)
    adom = max(ashares, key=ashares.get)
    adom_share = ashares[adom]

    if ahhi > bhhi + Decimal(max_hhi_increase) or adom_share > Decimal(max_dominant_share):
        return RiskMigrationAssessment("MIGRATED", bhhi, ahhi, bdom, adom, adom_share, "post-redesign stress loss became materially more concentrated")

    before_total = sum((_clamp_nonnegative(p.risk_weight_loss_fraction) for p in before), Decimal("0"))
    after_total = sum((_clamp_nonnegative(p.risk_weight_loss_fraction) for p in after), Decimal("0"))
    if after_total < before_total and ahhi <= bhhi:
        return RiskMigrationAssessment("IMPROVED", bhhi, ahhi, bdom, adom, adom_share, "total stress loss fell without increasing concentration")
    return RiskMigrationAssessment("STABLE", bhhi, ahhi, bdom, adom, adom_share, "no material concentration migration detected")
