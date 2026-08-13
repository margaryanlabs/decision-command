from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Iterable


SUPPLY_ENGINE_VERSION = "token-supply-risk-v1"


class SupplyEventType(StrEnum):
    TOKEN_UNLOCK = "TOKEN_UNLOCK"
    VESTING = "VESTING"
    EMISSION = "EMISSION"
    STAKING_UNLOCK = "STAKING_UNLOCK"
    TREASURY_TRANSFER = "TREASURY_TRANSFER"


@dataclass(slots=True, frozen=True)
class SupplyEvent:
    event_id: str
    asset: str
    event_type: SupplyEventType
    scheduled_at: datetime
    token_amount: float
    circulating_supply: float | None
    allocation: str | None
    source: str
    source_reference: str
    confidence: float
    verified_at: datetime
    known_at: datetime
    methodology_version: str

    @property
    def circulating_percent(self) -> float | None:
        if self.circulating_supply is None or self.circulating_supply <= 0:
            return None
        return self.token_amount / self.circulating_supply * 100.0


@dataclass(slots=True, frozen=True)
class SupplyRiskAssessment:
    status: str
    severity: str
    nearest_event_id: str | None
    hours_until: float | None
    circulating_percent: float | None
    events: tuple[SupplyEvent, ...]
    confidence: float
    evidence: tuple[str, ...]
    calculation_version: str = SUPPLY_ENGINE_VERSION


def assess_supply_risk(
    events: Iterable[SupplyEvent],
    *,
    asset: str,
    decision_at: datetime,
    horizon_hours: float = 168.0,
) -> SupplyRiskAssessment:
    visible = [
        row
        for row in events
        if row.asset.upper() == asset.upper()
        and row.known_at <= decision_at
        and decision_at <= row.scheduled_at <= decision_at + timedelta(hours=horizon_hours)
    ]
    if not visible:
        return SupplyRiskAssessment(
            "UNOBSERVED", "UNKNOWN", None, None, None, (), 0.0, ()
        )
    visible.sort(key=lambda row: row.scheduled_at)
    nearest = visible[0]
    percent = nearest.circulating_percent
    confidence = sum(max(0.0, min(1.0, row.confidence)) for row in visible) / len(visible)
    if percent is None:
        severity = "UNQUANTIFIED"
    elif percent >= 5:
        severity = "CRITICAL"
    elif percent >= 2:
        severity = "HIGH"
    elif percent >= 0.5:
        severity = "MEDIUM"
    else:
        severity = "LOW"
    hours = (nearest.scheduled_at - decision_at).total_seconds() / 3600
    evidence = tuple(
        f"{row.event_type.value} {row.circulating_percent:.2f}% of circulating supply in {((row.scheduled_at-decision_at).total_seconds()/3600):.1f}h"
        if row.circulating_percent is not None
        else f"{row.event_type.value} amount is known but circulating-supply denominator is unavailable"
        for row in visible[:5]
    )
    return SupplyRiskAssessment(
        "AVAILABLE",
        severity,
        nearest.event_id,
        round(hours, 2),
        percent,
        tuple(visible),
        round(confidence * 100, 1),
        evidence,
    )
