from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


FUND_FACTOR_MAP_VERSION = "fund-factor-map-v1"


@dataclass(frozen=True, slots=True)
class InstrumentFactorProfile:
    instrument_id: str
    exposures: Mapping[str, float]
    version: str = FUND_FACTOR_MAP_VERSION


_DEFAULTS: dict[str, dict[str, float]] = {
    "BTC": {"BTC_BETA": 1.0, "CRYPTO_BETA": 0.9, "LIQUIDITY_BETA": 0.4},
    "ETH": {"ETH_BETA": 1.0, "CRYPTO_BETA": 0.8, "LIQUIDITY_BETA": 0.45},
    "SOL": {"SOL_BETA": 1.0, "CRYPTO_BETA": 0.85, "LIQUIDITY_BETA": 0.55},
    "MSTR": {"BTC_BETA": 1.25, "CRYPTO_BETA": 0.9, "EQUITY_BETA": 0.65, "VOLATILITY_BETA": 0.8},
    "COIN": {"BTC_BETA": 0.65, "CRYPTO_BETA": 1.0, "EQUITY_BETA": 0.75, "REGULATORY_BETA": 0.55},
    "MARA": {"BTC_BETA": 1.10, "CRYPTO_BETA": 0.9, "EQUITY_BETA": 0.7, "ENERGY_BETA": 0.35},
    "RIOT": {"BTC_BETA": 1.05, "CRYPTO_BETA": 0.9, "EQUITY_BETA": 0.7, "ENERGY_BETA": 0.35},
    "NVDA": {"AI_CAPEX_BETA": 1.0, "SEMIS_BETA": 0.9, "EQUITY_BETA": 0.75, "TAIWAN_SUPPLY_BETA": 0.55},
    "TSM": {"AI_CAPEX_BETA": 0.7, "SEMIS_BETA": 1.0, "EQUITY_BETA": 0.65, "TAIWAN_SUPPLY_BETA": 1.0},
    "AMD": {"AI_CAPEX_BETA": 0.75, "SEMIS_BETA": 0.85, "EQUITY_BETA": 0.75},
    "MSFT": {"AI_CAPEX_BETA": 0.45, "EQUITY_BETA": 0.7, "DURATION_BETA": 0.35},
    "META": {"AI_CAPEX_BETA": 0.40, "EQUITY_BETA": 0.75, "DURATION_BETA": 0.30},
    "AMZN": {"AI_CAPEX_BETA": 0.35, "EQUITY_BETA": 0.75, "DURATION_BETA": 0.30},
}


def normalize_instrument_id(instrument_id: str) -> str:
    raw=instrument_id.upper().strip()
    for separator in ("-","/",":"):
        raw=raw.split(separator)[0]
    for quote in ("USDT","USDC","USD","PERP"):
        if raw.endswith(quote) and len(raw)>len(quote):
            raw=raw[:-len(quote)]
            break
    return raw


def factor_profile(
    instrument_id: str,
    *,
    overrides: Mapping[str, Mapping[str, float]] | None = None,
) -> InstrumentFactorProfile:
    symbol=normalize_instrument_id(instrument_id)
    source=(overrides or {}).get(symbol) or _DEFAULTS.get(symbol) or {"UNMAPPED_BETA": 1.0}
    exposures={str(key).upper(): float(value) for key,value in source.items() if abs(float(value))>1e-9}
    return InstrumentFactorProfile(instrument_id=instrument_id,exposures=exposures)
