from __future__ import annotations

from dataclasses import dataclass


FACTOR_MAP_VERSION = "institutional-factor-map-v1"


@dataclass(slots=True, frozen=True)
class FactorMap:
    instrument_id: str
    exposures: dict[str, float]
    version: str = FACTOR_MAP_VERSION


# Deterministic seed map for institutional risk aggregation.
# Values are risk loadings, not forecasts. Overrides should be reviewed/versioned.
_SEED: dict[str, dict[str, float]] = {
    "BTC": {"BTC_BETA": 1.0, "CRYPTO_BETA": 1.0, "LIQUIDITY_BETA": 0.55},
    "ETH": {"ETH_BETA": 1.0, "CRYPTO_BETA": 0.9, "LIQUIDITY_BETA": 0.5},
    "SOL": {"SOL_BETA": 1.0, "CRYPTO_BETA": 0.85, "LIQUIDITY_BETA": 0.55},
    "MSTR": {"BTC_BETA": 1.25, "CRYPTO_EQUITY_BETA": 1.0, "LIQUIDITY_BETA": 0.6},
    "COIN": {"BTC_BETA": 0.65, "CRYPTO_EQUITY_BETA": 1.0, "REGULATORY_BETA": 0.65},
    "NVDA": {"AI_CAPEX_BETA": 1.0, "SEMICONDUCTOR_BETA": 0.9, "LIQUIDITY_BETA": 0.35},
    "AMD": {"AI_CAPEX_BETA": 0.75, "SEMICONDUCTOR_BETA": 1.0, "LIQUIDITY_BETA": 0.35},
    "TSM": {"AI_CAPEX_BETA": 0.7, "SEMICONDUCTOR_BETA": 1.0, "TAIWAN_GEO_BETA": 0.85},
}


def map_factors(instrument_id: str, *, overrides: dict[str, float] | None = None) -> FactorMap:
    key = instrument_id.upper().split(":")[-1].split("/")[0].replace("USDT", "").replace("USD", "")
    exposures = dict(_SEED.get(key, {}))
    if overrides:
        exposures.update({str(k): float(v) for k, v in overrides.items()})
    return FactorMap(instrument_id=instrument_id, exposures=exposures)
