from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from math import log
from statistics import median
from typing import Iterable, Mapping, Protocol


DEFI_FEATURE_VERSION = "defi-intelligence-v1"


def _clamp(value: float, low: float = -5.0, high: float = 5.0) -> float:
    return max(low, min(high, value))


@dataclass(slots=True, frozen=True)
class DexPoolObservation:
    provider: str
    protocol: str
    chain: str
    pool_id: str
    base_asset: str
    quote_asset: str
    observed_at: datetime
    price: float
    total_value_locked_usd: float
    active_liquidity_usd: float
    volume_24h_usd: float
    buy_volume_window_usd: float
    sell_volume_window_usd: float
    estimated_buy_impact_bps: float | None
    estimated_sell_impact_bps: float | None
    quality: float
    source_reference: str


@dataclass(slots=True, frozen=True)
class DexSwapObservation:
    provider: str
    protocol: str
    chain: str
    transaction_id: str
    asset: str
    observed_at: datetime
    signed_notional_usd: float
    price_impact_bps: float | None
    source_reference: str
    quality: float


@dataclass(slots=True, frozen=True)
class LendingMarketObservation:
    provider: str
    protocol: str
    chain: str
    market_id: str
    asset: str
    observed_at: datetime
    supplied_usd: float
    borrowed_usd: float
    variable_borrow_apr: float | None
    supply_apr: float | None
    collateral_near_liquidation_usd: float | None
    liquidation_notional_window_usd: float | None
    quality: float
    source_reference: str

    @property
    def utilization(self) -> float | None:
        return None if self.supplied_usd <= 0 else self.borrowed_usd / self.supplied_usd


@dataclass(slots=True, frozen=True)
class StablecoinObservation:
    provider: str
    stablecoin: str
    chain: str
    observed_at: datetime
    supply_usd: float
    supply_change_24h_usd: float | None
    exchange_netflow_24h_usd: float | None
    dex_liquidity_usd: float | None
    lending_borrowed_usd: float | None
    bridge_netflow_24h_usd: float | None
    quality: float
    source_reference: str


@dataclass(slots=True, frozen=True)
class DefiFeature:
    name: str
    value: float | str | None
    quality: float
    source_references: tuple[str, ...]
    calculation_version: str = DEFI_FEATURE_VERSION


class DefiProvider(Protocol):
    provider_id: str

    async def pools(self, assets: tuple[str, ...]) -> Iterable[DexPoolObservation]: ...

    async def lending_markets(
        self, assets: tuple[str, ...]
    ) -> Iterable[LendingMarketObservation]: ...

    async def stablecoins(self) -> Iterable[StablecoinObservation]: ...


def dex_features(
    current: list[DexPoolObservation],
    previous: Mapping[str, DexPoolObservation],
    swaps: Iterable[DexSwapObservation],
) -> dict[str, DefiFeature]:
    if not current:
        return {}
    references = tuple(sorted({row.source_reference for row in current}))
    quality = sum(max(0.0, min(100.0, row.quality)) for row in current) / len(current)
    active = sum(max(0.0, row.active_liquidity_usd) for row in current)
    total = sum(max(0.0, row.total_value_locked_usd) for row in current)
    prior_active = sum(
        max(0.0, previous[row.pool_id].active_liquidity_usd)
        for row in current
        if row.pool_id in previous
    )
    migration = None if prior_active <= 0 else (active - prior_active) / prior_active * 100.0
    buy = sum(max(0.0, row.buy_volume_window_usd) for row in current)
    sell = sum(max(0.0, row.sell_volume_window_usd) for row in current)
    flow = None if buy + sell <= 0 else (buy - sell) / (buy + sell)
    swap_rows = list(swaps)
    swap_notional = [abs(row.signed_notional_usd) for row in swap_rows if row.signed_notional_usd]
    threshold = median(swap_notional) * 10 if len(swap_notional) >= 10 else 1_000_000.0
    large_flow = sum(
        row.signed_notional_usd
        for row in swap_rows
        if abs(row.signed_notional_usd) >= max(100_000.0, threshold)
    )
    impacts = [
        impact
        for row in current
        for impact in (row.estimated_buy_impact_bps, row.estimated_sell_impact_bps)
        if impact is not None
    ]
    return {
        "dex_active_liquidity_usd": DefiFeature(
            "dex_active_liquidity_usd", active, quality, references
        ),
        "dex_active_liquidity_share": DefiFeature(
            "dex_active_liquidity_share",
            None if total <= 0 else active / total,
            quality,
            references,
        ),
        "dex_liquidity_migration_pct": DefiFeature(
            "dex_liquidity_migration_pct", migration, quality, references
        ),
        "dex_flow_imbalance": DefiFeature(
            "dex_flow_imbalance", flow, quality, references
        ),
        "dex_large_swap_netflow_usd": DefiFeature(
            "dex_large_swap_netflow_usd",
            large_flow,
            min(quality, 75.0 if len(swap_notional) < 10 else quality),
            tuple(sorted({row.source_reference for row in swap_rows})),
        ),
        "dex_median_price_impact_bps": DefiFeature(
            "dex_median_price_impact_bps",
            None if not impacts else median(impacts),
            quality,
            references,
        ),
    }


def lending_stress_features(
    rows: list[LendingMarketObservation],
) -> dict[str, DefiFeature]:
    if not rows:
        return {}
    supplied = sum(max(0.0, row.supplied_usd) for row in rows)
    borrowed = sum(max(0.0, row.borrowed_usd) for row in rows)
    near_liquidation = sum(
        max(0.0, row.collateral_near_liquidation_usd or 0.0) for row in rows
    )
    recent_liquidations = sum(
        max(0.0, row.liquidation_notional_window_usd or 0.0) for row in rows
    )
    utilization = None if supplied <= 0 else borrowed / supplied
    collateral_stress = None if supplied <= 0 else near_liquidation / supplied
    stress = _clamp(
        (0.0 if utilization is None else max(0.0, utilization - 0.75) * 8)
        + (0.0 if collateral_stress is None else collateral_stress * 30)
        + log(1 + recent_liquidations / 1_000_000) / 5,
        0.0,
        5.0,
    )
    quality = sum(row.quality for row in rows) / len(rows)
    refs = tuple(sorted({row.source_reference for row in rows}))
    return {
        "defi_credit_utilization": DefiFeature(
            "defi_credit_utilization", utilization, quality, refs
        ),
        "collateral_near_liquidation_share": DefiFeature(
            "collateral_near_liquidation_share", collateral_stress, quality, refs
        ),
        "defi_liquidation_notional_usd": DefiFeature(
            "defi_liquidation_notional_usd", recent_liquidations, quality, refs
        ),
        "defi_credit_stress": DefiFeature("defi_credit_stress", stress, quality, refs),
    }


def stablecoin_features(rows: list[StablecoinObservation]) -> dict[str, DefiFeature]:
    if not rows:
        return {}
    supply = sum(max(0.0, row.supply_usd) for row in rows)
    supply_change = sum(row.supply_change_24h_usd or 0.0 for row in rows)
    exchange_flow = sum(row.exchange_netflow_24h_usd or 0.0 for row in rows)
    bridge_flow = sum(row.bridge_netflow_24h_usd or 0.0 for row in rows)
    dex_liquidity = sum(max(0.0, row.dex_liquidity_usd or 0.0) for row in rows)
    lending = sum(max(0.0, row.lending_borrowed_usd or 0.0) for row in rows)
    quality = sum(row.quality for row in rows) / len(rows)
    refs = tuple(sorted({row.source_reference for row in rows}))
    impulse = None if supply <= 0 else (supply_change + exchange_flow) / supply * 10_000
    return {
        "stablecoin_supply_usd": DefiFeature("stablecoin_supply_usd", supply, quality, refs),
        "stablecoin_supply_change_24h_usd": DefiFeature(
            "stablecoin_supply_change_24h_usd", supply_change, quality, refs
        ),
        "stablecoin_exchange_netflow_24h_usd": DefiFeature(
            "stablecoin_exchange_netflow_24h_usd", exchange_flow, quality, refs
        ),
        "stablecoin_bridge_netflow_24h_usd": DefiFeature(
            "stablecoin_bridge_netflow_24h_usd", bridge_flow, quality, refs
        ),
        "stablecoin_dex_liquidity_usd": DefiFeature(
            "stablecoin_dex_liquidity_usd", dex_liquidity, quality, refs
        ),
        "stablecoin_lending_demand_usd": DefiFeature(
            "stablecoin_lending_demand_usd", lending, quality, refs
        ),
        "stablecoin_liquidity_impulse_bps": DefiFeature(
            "stablecoin_liquidity_impulse_bps", impulse, quality, refs
        ),
    }


def cex_dex_divergence(
    *,
    cex_perp_flow: float | None,
    cex_spot_flow: float | None,
    dex_spot_flow: float | None,
    dex_liquidity_change_pct: float | None,
    stablecoin_impulse_bps: float | None,
) -> DefiFeature:
    available = [
        value
        for value in (
            cex_perp_flow,
            cex_spot_flow,
            dex_spot_flow,
            dex_liquidity_change_pct,
            stablecoin_impulse_bps,
        )
        if value is not None
    ]
    if len(available) < 3 or cex_perp_flow is None:
        return DefiFeature("cex_dex_divergence", None, 0.0, ())
    confirmation = (
        0.35 * (cex_spot_flow or 0.0)
        + 0.35 * (dex_spot_flow or 0.0)
        + 0.15 * _clamp((dex_liquidity_change_pct or 0.0) / 10.0, -1.0, 1.0)
        + 0.15 * _clamp((stablecoin_impulse_bps or 0.0) / 10.0, -1.0, 1.0)
    )
    divergence = _clamp(cex_perp_flow - confirmation, -2.0, 2.0)
    return DefiFeature(
        "cex_dex_divergence",
        divergence,
        min(100.0, 20.0 * len(available)),
        ("cex_perp", "cex_spot", "dex_spot", "stablecoin"),
    )


def chain_rotation_score(
    *,
    source_chain_outflow_usd: float | None,
    destination_chain_inflow_usd: float | None,
    source_dex_volume_change: float | None,
    destination_dex_volume_change: float | None,
    destination_stablecoin_change_usd: float | None,
    destination_perp_oi_change_pct: float | None,
) -> DefiFeature:
    values = (
        source_chain_outflow_usd,
        destination_chain_inflow_usd,
        source_dex_volume_change,
        destination_dex_volume_change,
        destination_stablecoin_change_usd,
        destination_perp_oi_change_pct,
    )
    support = sum(value is not None for value in values)
    if support < 4:
        return DefiFeature("chain_rotation_score", None, support / 6 * 100, ())
    bridge = min(
        max(0.0, source_chain_outflow_usd or 0.0),
        max(0.0, destination_chain_inflow_usd or 0.0),
    )
    bridge_component = log(1 + bridge / 1_000_000) / 6
    volume_component = _clamp(
        (destination_dex_volume_change or 0.0) - (source_dex_volume_change or 0.0),
        -2.0,
        2.0,
    )
    stable_component = _clamp(
        (destination_stablecoin_change_usd or 0.0) / 50_000_000,
        -2.0,
        2.0,
    )
    oi_component = _clamp((destination_perp_oi_change_pct or 0.0) / 10.0, -2.0, 2.0)
    score = _clamp(
        0.35 * bridge_component
        + 0.30 * volume_component
        + 0.20 * stable_component
        + 0.15 * oi_component,
        -2.0,
        2.0,
    )
    return DefiFeature(
        "chain_rotation_score",
        score,
        support / 6 * 100,
        ("bridges", "dex_volume", "stablecoin", "perp_oi"),
    )
