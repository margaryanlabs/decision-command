from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import log
from typing import Mapping, Literal

TransitionAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class RegimeTransitionDecision:
    action: TransitionAction
    risk_multiplier: Decimal
    primary_regime: str
    top_probability: Decimal
    probability_margin: Decimal
    normalized_entropy: Decimal
    changed: bool
    reason: str


def _normalize(probabilities: Mapping[str, object]) -> list[tuple[str, Decimal]]:
    rows: list[tuple[str, Decimal]] = []
    total = Decimal("0")
    for key, value in probabilities.items():
        try:
            p = max(Decimal("0"), Decimal(str(value)))
        except Exception:
            continue
        rows.append((str(key), p)); total += p
    if total <= 0:
        return []
    return [(k, p / total) for k, p in rows]


def _entropy(rows: list[tuple[str, Decimal]]) -> Decimal:
    if len(rows) <= 1:
        return Decimal("0")
    raw = 0.0
    for _, p in rows:
        fp = float(p)
        if fp > 0:
            raw -= fp * log(fp)
    return Decimal(str(raw / log(len(rows))))


def evaluate_regime_transition(
    *,
    probabilities: Mapping[str, object],
    previous_primary: str | None,
    min_top_probability: Decimal = Decimal("0.55"),
    min_margin: Decimal = Decimal("0.15"),
    max_entropy: Decimal = Decimal("0.72"),
) -> RegimeTransitionDecision:
    """Fail closed when regime identity is ambiguous or freshly transitioning.

    `risk_multiplier` can only reduce risk. Callers must rebuild position sizing when it
    is below 1; this function never authorizes higher size or leverage.
    """
    rows = sorted(_normalize(probabilities), key=lambda x: x[1], reverse=True)
    if not rows:
        return RegimeTransitionDecision("NO_TRADE", Decimal("0"), "UNKNOWN", Decimal("0"), Decimal("0"), Decimal("1"), False, "Missing regime probability distribution.")
    primary, top = rows[0]
    second = rows[1][1] if len(rows) > 1 else Decimal("0")
    margin = top - second
    entropy = _entropy(rows)
    changed = previous_primary is not None and previous_primary != primary
    if top < min_top_probability or margin < min_margin or entropy > max_entropy:
        return RegimeTransitionDecision(
            "NO_TRADE", Decimal("0"), primary, top, margin, entropy, changed,
            "Regime classification is too ambiguous for new risk.",
        )
    if changed:
        # Fresh regime transitions receive a half-risk probation even when classification is clear.
        return RegimeTransitionDecision(
            "REDUCE", Decimal("0.50"), primary, top, margin, entropy, True,
            f"Regime changed from {previous_primary} to {primary}; require rebuilt half-risk proposal.",
        )
    if top < Decimal("0.70") or entropy > Decimal("0.55"):
        return RegimeTransitionDecision(
            "REDUCE", Decimal("0.75"), primary, top, margin, entropy, False,
            "Regime is tradable but not concentrated enough for full risk budget.",
        )
    return RegimeTransitionDecision(
        "ALLOW", Decimal("1"), primary, top, margin, entropy, False,
        "Regime classification is stable enough for normal evidence evaluation.",
    )
