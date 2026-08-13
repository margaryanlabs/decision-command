from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from math import log, sqrt
from statistics import mean, median, pstdev
from typing import Iterable, Mapping


FEATURE_SCHEMA_VERSION = "feature-store-v1"


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _percentile_rank(values: list[float], value: float) -> float | None:
    clean = sorted(x for x in values if isinstance(x, (int, float)))
    if len(clean) < 20:
        return None
    return 100.0 * sum(x <= value for x in clean) / len(clean)


def _zscore(values: list[float], value: float) -> float | None:
    clean = [x for x in values if isinstance(x, (int, float))]
    if len(clean) < 10:
        return None
    sigma = pstdev(clean)
    return 0.0 if sigma <= 1e-12 else _clamp((value - mean(clean)) / sigma, -8.0, 8.0)


@dataclass(slots=True, frozen=True)
class FeatureDefinition:
    name: str
    family: str
    version: str
    unit: str
    description: str
    default_lookback: str
    required_inputs: tuple[str, ...]
    asset_modules: tuple[str, ...] = ("crypto",)


@dataclass(slots=True, frozen=True)
class FeatureValue:
    name: str
    value: float | str | bool | None
    observed_at: datetime
    lookback: str
    source_inputs: tuple[str, ...]
    calculation_version: str
    quality: float
    lineage_refs: tuple[str, ...] = ()


@dataclass(slots=True)
class FeatureSnapshot:
    instrument_id: str
    observed_at: datetime
    features: dict[str, FeatureValue]
    schema_version: str = FEATURE_SCHEMA_VERSION
    source_observation_ids: tuple[str, ...] = ()
    quality: float = 0.0

    def __post_init__(self) -> None:
        if self.features:
            self.quality = round(
                sum(_clamp(row.quality, 0.0, 100.0) for row in self.features.values())
                / len(self.features),
                2,
            )

    def flat(self) -> dict[str, float | str | bool | None]:
        return {name: row.value for name, row in self.features.items()}


DEFINITIONS: tuple[FeatureDefinition, ...] = (
    FeatureDefinition("return_1", "price_structure", "return-v1", "ratio", "Latest log return", "1 bar", ("close",)),
    FeatureDefinition("realized_volatility", "price_structure", "realized-vol-v1", "annualized", "Realized volatility from log returns", "20 bars", ("close",)),
    FeatureDefinition("atr", "price_structure", "atr-v1", "price", "Average true range", "14 bars", ("high", "low", "close")),
    FeatureDefinition("trend_strength", "price_structure", "trend-strength-v1", "0..1", "Directional displacement divided by path length", "20 bars", ("close",)),
    FeatureDefinition("momentum", "price_structure", "momentum-v1", "ratio", "Lookback close-to-close momentum", "20 bars", ("close",)),
    FeatureDefinition("range_position", "price_structure", "range-position-v1", "0..1", "Close location inside lookback high-low range", "20 bars", ("high", "low", "close")),
    FeatureDefinition("breakout_state", "price_structure", "breakout-v1", "enum", "Breakout, breakdown or inside range", "20 bars", ("high", "low", "close")),
    FeatureDefinition("vwap_distance_bps", "price_structure", "vwap-v1", "bps", "Distance from volume-weighted average price", "session", ("close", "volume")),
    FeatureDefinition("spread_bps", "liquidity", "spread-v1", "bps", "Top-of-book spread", "instant", ("best_bid", "best_ask")),
    FeatureDefinition("depth_imbalance", "liquidity", "depth-imbalance-v1", "-1..1", "Bid/ask notional imbalance", "instant", ("order_book",)),
    FeatureDefinition("estimated_slippage_bps", "liquidity", "slippage-v1", "bps", "Book-walk slippage for requested notional", "instant", ("order_book", "position_size")),
    FeatureDefinition("market_impact_bps", "liquidity", "impact-v1", "bps", "Square-root impact approximation with explicit calibration requirement", "rolling", ("position_size", "volume", "volatility")),
    FeatureDefinition("order_flow_imbalance", "flow", "ofi-v1", "-1..1", "Aggressive buy/sell notional imbalance", "30s", ("trades",)),
    FeatureDefinition("cvd_usd", "flow", "cvd-v1", "USD", "Cumulative aggressive volume delta", "30s", ("trades",)),
    FeatureDefinition("volume_acceleration", "flow", "volume-acceleration-v1", "ratio", "Recent volume versus baseline", "20 bars", ("volume",)),
    FeatureDefinition("spot_perp_divergence", "cross_venue", "spot-perp-divergence-v1", "bps", "Spot return minus perpetual return", "matched window", ("spot_return", "perp_return")),
    FeatureDefinition("funding_z", "derivatives", "funding-z-v1", "z", "Funding relative to versioned baseline", "30 observations", ("funding",)),
    FeatureDefinition("funding_percentile", "derivatives", "funding-percentile-v1", "percentile", "Funding percentile with minimum sample", "90d", ("funding",)),
    FeatureDefinition("funding_dispersion_bps", "cross_venue", "funding-dispersion-v1", "bps", "Cross-venue funding range", "instant", ("venue_funding",)),
    FeatureDefinition("oi_delta_pct", "derivatives", "oi-delta-v1", "percent", "Open-interest change", "matched window", ("open_interest",)),
    FeatureDefinition("basis_bps", "derivatives", "basis-v1", "bps", "Derivative versus index/spot basis", "instant", ("mark", "index")),
    FeatureDefinition("liquidation_intensity", "derivatives", "liquidation-intensity-v1", "USD/s", "Liquidation notional rate", "30s", ("liquidations",)),
    FeatureDefinition("atm_iv", "options", "atm-iv-v1", "vol", "Nearest-expiry at-the-money implied volatility", "surface", ("options_chain",)),
    FeatureDefinition("iv_term_slope", "options", "iv-term-v1", "vol/day", "Back minus front ATM IV slope", "surface", ("options_chain",)),
    FeatureDefinition("risk_reversal_25d", "options", "rr25-v1", "vol", "25-delta call IV minus put IV", "surface", ("options_chain",)),
)


class FeatureRegistry:
    def __init__(self, definitions: Iterable[FeatureDefinition] = DEFINITIONS) -> None:
        self._definitions = {row.name: row for row in definitions}

    def get(self, name: str) -> FeatureDefinition:
        return self._definitions[name]

    def all(self) -> tuple[FeatureDefinition, ...]:
        return tuple(self._definitions.values())


def calculate_price_features(
    *,
    closes: list[float],
    highs: list[float],
    lows: list[float],
    volumes: list[float],
    periods_per_year: float,
    observed_at: datetime | None = None,
    quality: float = 100.0,
) -> dict[str, FeatureValue]:
    if not (len(closes) == len(highs) == len(lows) == len(volumes)):
        raise ValueError("OHLCV arrays must have identical lengths")
    if len(closes) < 2 or any(x <= 0 for x in closes):
        raise ValueError("At least two positive closes are required")
    observed_at = observed_at or datetime.now(timezone.utc)
    returns = [log(b / a) for a, b in zip(closes, closes[1:])]
    realized = pstdev(returns) * sqrt(periods_per_year) if len(returns) >= 2 else 0.0
    true_ranges: list[float] = []
    for index in range(1, len(closes)):
        true_ranges.append(
            max(
                highs[index] - lows[index],
                abs(highs[index] - closes[index - 1]),
                abs(lows[index] - closes[index - 1]),
            )
        )
    atr_window = true_ranges[-14:]
    atr = mean(atr_window) if atr_window else 0.0
    lookback = min(20, len(closes) - 1)
    recent = closes[-(lookback + 1) :]
    path = sum(abs(b - a) for a, b in zip(recent, recent[1:]))
    displacement = abs(recent[-1] - recent[0])
    trend_strength = 0.0 if path <= 0 else displacement / path
    momentum = closes[-1] / closes[-(lookback + 1)] - 1.0
    high = max(highs[-lookback:])
    low = min(lows[-lookback:])
    range_position = 0.5 if high <= low else (closes[-1] - low) / (high - low)
    prior_high = max(highs[-(lookback + 1) : -1])
    prior_low = min(lows[-(lookback + 1) : -1])
    breakout = "BREAKOUT" if closes[-1] > prior_high else "BREAKDOWN" if closes[-1] < prior_low else "RANGE"
    total_volume = sum(max(0.0, v) for v in volumes[-lookback:])
    vwap = (
        sum(c * max(0.0, v) for c, v in zip(closes[-lookback:], volumes[-lookback:])) / total_volume
        if total_volume > 0
        else closes[-1]
    )
    vwap_distance = (closes[-1] - vwap) / vwap * 10_000 if vwap > 0 else 0.0
    recent_volume = mean(volumes[-3:]) if volumes else 0.0
    baseline_volume = mean(volumes[-lookback:]) if volumes else 0.0
    volume_acceleration = recent_volume / baseline_volume if baseline_volume > 0 else 0.0
    values: Mapping[str, tuple[float | str, str, str, tuple[str, ...]]] = {
        "return_1": (returns[-1], "1 bar", "return-v1", ("close",)),
        "realized_volatility": (realized, f"{len(returns)} bars", "realized-vol-v1", ("close",)),
        "atr": (atr, f"{len(atr_window)} bars", "atr-v1", ("high", "low", "close")),
        "trend_strength": (trend_strength, f"{lookback} bars", "trend-strength-v1", ("close",)),
        "momentum": (momentum, f"{lookback} bars", "momentum-v1", ("close",)),
        "range_position": (range_position, f"{lookback} bars", "range-position-v1", ("high", "low", "close")),
        "breakout_state": (breakout, f"{lookback} bars", "breakout-v1", ("high", "low", "close")),
        "vwap_distance_bps": (vwap_distance, f"{lookback} bars", "vwap-v1", ("close", "volume")),
        "volume_acceleration": (volume_acceleration, f"{lookback} bars", "volume-acceleration-v1", ("volume",)),
    }
    return {
        name: FeatureValue(name, value, observed_at, lookback_label, sources, version, quality)
        for name, (value, lookback_label, version, sources) in values.items()
    }


def calculate_derivatives_features(
    *,
    funding_history: list[float],
    current_funding: float,
    venue_funding: Mapping[str, float],
    current_oi: float,
    prior_oi: float,
    mark_price: float,
    index_price: float,
    observed_at: datetime | None = None,
    quality: float = 100.0,
) -> dict[str, FeatureValue]:
    observed_at = observed_at or datetime.now(timezone.utc)
    funding_z = _zscore(funding_history, current_funding)
    funding_percentile = _percentile_rank(funding_history, current_funding)
    dispersion = (
        (max(venue_funding.values()) - min(venue_funding.values())) * 10_000
        if len(venue_funding) >= 2
        else None
    )
    oi_delta = None if prior_oi <= 0 else (current_oi - prior_oi) / prior_oi * 100.0
    basis = None if index_price <= 0 else (mark_price - index_price) / index_price * 10_000
    raw: Mapping[str, tuple[float | None, str, str, tuple[str, ...], float]] = {
        "funding_z": (funding_z, f"{len(funding_history)} observations", "funding-z-v1", ("funding",), quality if funding_z is not None else 0.0),
        "funding_percentile": (funding_percentile, f"{len(funding_history)} observations", "funding-percentile-v1", ("funding",), quality if funding_percentile is not None else 0.0),
        "funding_dispersion_bps": (dispersion, "cross-venue snapshot", "funding-dispersion-v1", tuple(sorted(venue_funding)), quality if dispersion is not None else 0.0),
        "oi_delta_pct": (oi_delta, "matched snapshots", "oi-delta-v1", ("open_interest",), quality if oi_delta is not None else 0.0),
        "basis_bps": (basis, "instant", "basis-v1", ("mark", "index"), quality if basis is not None else 0.0),
    }
    return {
        name: FeatureValue(name, value, observed_at, lookback, sources, version, row_quality)
        for name, (value, lookback, version, sources, row_quality) in raw.items()
    }


def estimate_book_slippage_bps(
    levels: list[tuple[float, float]],
    *,
    notional_usd: float,
    reference_price: float,
) -> float | None:
    if notional_usd <= 0 or reference_price <= 0:
        raise ValueError("notional and reference price must be positive")
    remaining = notional_usd
    quantity = 0.0
    cost = 0.0
    for price, size in levels:
        if price <= 0 or size <= 0:
            continue
        available = price * size
        take = min(remaining, available)
        quantity += take / price
        cost += take
        remaining -= take
        if remaining <= 1e-9:
            break
    if remaining > 1e-6 or quantity <= 0:
        return None
    average_price = cost / quantity
    return abs(average_price - reference_price) / reference_price * 10_000


def estimate_book_slippage(
    levels: list[tuple[float, float]],
    *,
    requested_notional: float,
    reference_price: float,
) -> dict[str, float | bool | None]:
    """Walk a visible book without pretending missing depth can be filled.

    The compact ``estimate_book_slippage_bps`` helper remains backward
    compatible.  This richer execution contract also reports fill ratio and
    unfilled notional so a large order cannot receive the same answer as a
    fully fillable small order.
    """
    if requested_notional <= 0 or reference_price <= 0:
        raise ValueError("requested notional and reference price must be positive")
    remaining = requested_notional
    acquired_quantity = 0.0
    filled_notional = 0.0
    levels_consumed = 0
    for price, size in levels:
        if price <= 0 or size <= 0:
            continue
        available_notional = price * size
        take = min(remaining, available_notional)
        acquired_quantity += take / price
        filled_notional += take
        remaining -= take
        levels_consumed += 1
        if remaining <= 1e-9:
            remaining = 0.0
            break
    average_price = (
        filled_notional / acquired_quantity if acquired_quantity > 0 else None
    )
    slippage = (
        None
        if average_price is None
        else abs(average_price - reference_price) / reference_price * 10_000
    )
    return {
        "requested_notional": requested_notional,
        "filled_notional": round(filled_notional, 8),
        "unfilled_notional": round(max(0.0, remaining), 8),
        "fill_ratio": round(filled_notional / requested_notional, 8),
        "average_price": None if average_price is None else round(average_price, 12),
        "slippage_bps": None if slippage is None else round(slippage, 6),
        "fully_fillable": remaining <= 1e-9,
        "levels_consumed": float(levels_consumed),
    }


def version_legacy_features(
    instrument_id: str,
    values: Mapping[str, float | str | bool | None],
    *,
    observed_at: datetime,
    source_inputs: tuple[str, ...],
    quality: float,
    version: str,
) -> FeatureSnapshot:
    features = {
        name: FeatureValue(
            name=name,
            value=value,
            observed_at=observed_at,
            lookback="legacy-runtime-window",
            source_inputs=source_inputs,
            calculation_version=version,
            quality=quality,
        )
        for name, value in values.items()
        if isinstance(value, (int, float, str, bool, type(None)))
    }
    return FeatureSnapshot(instrument_id, observed_at, features)
