from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Mapping


@dataclass(frozen=True)
class VenueAccountState:
    exchange: str
    equity_usd: Decimal
    available_usd: Decimal
    margin_balance_usd: Decimal


@dataclass(frozen=True)
class VenuePositionState:
    exchange: str
    symbol: str
    side: str
    notional_usd: Decimal
    mark_price: Decimal
    liquidation_price: Decimal | None
    unrealized_pnl_usd: Decimal = Decimal("0")

    @property
    def signed_notional(self) -> Decimal:
        return self.notional_usd if self.side.upper() in {"LONG", "BUY"} else -self.notional_usd

    @property
    def liquidation_distance_fraction(self) -> Decimal | None:
        if self.liquidation_price is None or self.mark_price <= 0:
            return None
        if self.side.upper() in {"LONG", "BUY"}:
            return max(Decimal("0"), (self.mark_price - self.liquidation_price) / self.mark_price)
        return max(Decimal("0"), (self.liquidation_price - self.mark_price) / self.mark_price)


@dataclass(frozen=True)
class CrossVenuePortfolioAssessment:
    total_equity_usd: Decimal
    total_available_usd: Decimal
    gross_exposure_usd: Decimal
    net_exposure_usd: Decimal
    effective_leverage: Decimal
    margin_utilization: Decimal
    min_liquidation_distance_fraction: Decimal | None
    correlated_liquidation_pressure: Decimal
    action: str
    size_multiplier: Decimal
    reasons: tuple[str, ...]


def assess_cross_venue_portfolio(
    *,
    accounts: Iterable[VenueAccountState],
    positions: Iterable[VenuePositionState],
    correlations: Mapping[tuple[str, str], Decimal] | None = None,
    max_effective_leverage: Decimal = Decimal("4"),
    max_margin_utilization: Decimal = Decimal("0.65"),
    min_liquidation_distance_fraction: Decimal = Decimal("0.06"),
    max_correlated_liquidation_pressure: Decimal = Decimal("1.25"),
) -> CrossVenuePortfolioAssessment:
    accounts = tuple(accounts)
    positions = tuple(positions)
    correlations = correlations or {}
    equity = sum((max(Decimal("0"), a.equity_usd) for a in accounts), Decimal("0"))
    available = sum((max(Decimal("0"), a.available_usd) for a in accounts), Decimal("0"))
    margin_balance = sum((max(Decimal("0"), a.margin_balance_usd) for a in accounts), Decimal("0"))
    gross = sum((abs(p.notional_usd) for p in positions), Decimal("0"))
    net = sum((p.signed_notional for p in positions), Decimal("0"))
    effective_leverage = gross / equity if equity > 0 else Decimal("999")
    margin_used = max(Decimal("0"), margin_balance - available)
    margin_utilization = margin_used / margin_balance if margin_balance > 0 else Decimal("0")

    liq_distances = [p.liquidation_distance_fraction for p in positions if p.liquidation_distance_fraction is not None]
    min_liq = min(liq_distances) if liq_distances else None

    pressure = Decimal("0")
    for i, left in enumerate(positions):
        ld = left.liquidation_distance_fraction
        if ld is None or ld <= 0:
            continue
        for right in positions[i + 1:]:
            rd = right.liquidation_distance_fraction
            if rd is None or rd <= 0:
                continue
            key = tuple(sorted((left.symbol, right.symbol)))
            corr = abs(correlations.get(key, Decimal("0")))
            same_direction = left.signed_notional * right.signed_notional > 0
            direction_multiplier = Decimal("1") if same_direction else Decimal("0.35")
            proximity = (Decimal("1") / max(ld, Decimal("0.005")) + Decimal("1") / max(rd, Decimal("0.005"))) / Decimal("2")
            scale = (abs(left.notional_usd) + abs(right.notional_usd)) / max(equity, Decimal("1"))
            pressure += corr * direction_multiplier * proximity * scale * Decimal("0.02")

    reasons: list[str] = []
    multiplier = Decimal("1")
    action = "ALLOW"
    if effective_leverage > max_effective_leverage:
        reasons.append(f"Cross-venue effective leverage {effective_leverage:.2f}x exceeds {max_effective_leverage}x.")
        action = "NO_TRADE"
        multiplier = Decimal("0")
    if margin_utilization > max_margin_utilization:
        reasons.append(f"Cross-venue margin utilization {margin_utilization:.2%} exceeds {max_margin_utilization:.2%}.")
        action = "NO_TRADE"
        multiplier = Decimal("0")
    if min_liq is not None and min_liq < min_liquidation_distance_fraction:
        reasons.append(f"Minimum liquidation distance {min_liq:.2%} is below {min_liquidation_distance_fraction:.2%}.")
        action = "NO_TRADE"
        multiplier = Decimal("0")
    if pressure > max_correlated_liquidation_pressure and action != "NO_TRADE":
        reasons.append(f"Correlated liquidation pressure {pressure:.3f} exceeds {max_correlated_liquidation_pressure}.")
        action = "REDUCE"
        multiplier = min(multiplier, Decimal("0.35"))
    elif pressure > max_correlated_liquidation_pressure * Decimal("0.70") and action == "ALLOW":
        reasons.append("Correlated liquidation pressure is elevated; reduce incremental risk.")
        action = "REDUCE"
        multiplier = min(multiplier, Decimal("0.60"))

    return CrossVenuePortfolioAssessment(
        total_equity_usd=equity,
        total_available_usd=available,
        gross_exposure_usd=gross,
        net_exposure_usd=net,
        effective_leverage=effective_leverage,
        margin_utilization=margin_utilization,
        min_liquidation_distance_fraction=min_liq,
        correlated_liquidation_pressure=pressure,
        action=action,
        size_multiplier=multiplier,
        reasons=tuple(reasons),
    )
