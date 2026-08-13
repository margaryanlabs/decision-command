from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from math import exp
from typing import Mapping


CAPITAL_REGIME_VERSION = "capital-regime-v1"


@dataclass(slots=True, frozen=True)
class CapitalRegimeSnapshot:
    primary: str
    probabilities: dict[str, float]
    evidence: dict[str, float]
    confidence: float
    observed_at: datetime
    model_version: str = CAPITAL_REGIME_VERSION


def _sigmoid(value: float) -> float:
    value = max(-20.0, min(20.0, value))
    return 1.0 / (1.0 + exp(-value))


def _value(values: Mapping[str, float | None], key: str) -> float:
    value = values.get(key)
    return float(value) if isinstance(value, (int, float)) else 0.0


def classify_capital_regime(
    values: Mapping[str, float | None],
    *,
    available: Mapping[str, bool] | None = None,
    observed_at: datetime | None = None,
) -> CapitalRegimeSnapshot:
    """Classify cross-asset capital state from normalized signed impulses.

    Expected inputs are z-like impulses: positive means the named asset/series
    increased. Missing inputs are excluded from confidence and never imputed as
    authoritative neutral evidence.
    """
    btc = _value(values, "btc")
    eth = _value(values, "eth")
    sol = _value(values, "sol")
    gold = _value(values, "gold")
    dxy = _value(values, "dxy")
    treasuries = _value(values, "treasuries")
    real_yields = _value(values, "real_yields")
    nasdaq = _value(values, "nasdaq")
    spx = _value(values, "spx")
    volatility = _value(values, "volatility")
    liquidity = _value(values, "liquidity")
    stablecoins = _value(values, "stablecoin_exchange_flow")

    crypto = (btc + eth + sol) / 3.0
    equities = (nasdaq + spx) / 2.0
    raw = {
        "RISK_ON": (crypto + equities + liquidity - dxy - volatility - real_yields) / 6.0,
        "RISK_OFF": (-crypto - equities - liquidity + dxy + volatility + treasuries) / 6.0,
        "MONETARY_HEDGE": (gold + btc - dxy - real_yields + liquidity) / 5.0,
        "USD_LIQUIDITY_STRESS": (dxy + volatility - liquidity - crypto - equities) / 5.0,
        "INFLATION_HEDGE": (gold + crypto - treasuries - real_yields) / 4.0,
        "DEFLATIONARY_STRESS": (treasuries + dxy + volatility - equities - crypto) / 5.0,
        "CRYPTO_EXPANSION": (crypto + stablecoins + liquidity - dxy - volatility) / 5.0,
        "CAPITAL_ROTATION_ETH_TO_SOL": (sol - eth + stablecoins) / 3.0,
    }
    probabilities = {
        name: round(100.0 * _sigmoid(score * 1.8), 1) for name, score in raw.items()
    }
    primary = max(probabilities, key=probabilities.get)
    if available is None:
        support = sum(1 for value in values.values() if value is not None)
        total = max(1, len(values))
    else:
        support = sum(1 for ok in available.values() if ok)
        total = max(1, len(available))
    ordered = sorted(probabilities.values(), reverse=True)
    separation = ordered[0] - ordered[1] if len(ordered) > 1 else ordered[0]
    confidence = min(100.0, 75.0 * support / total + 0.25 * separation)
    return CapitalRegimeSnapshot(
        primary=primary,
        probabilities=probabilities,
        evidence={name: round(score, 4) for name, score in raw.items()},
        confidence=round(confidence, 1),
        observed_at=observed_at or datetime.now(timezone.utc),
    )
