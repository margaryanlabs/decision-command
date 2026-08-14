from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

FailureCause = Literal[
    "SIGNAL",
    "REGIME",
    "EXECUTION",
    "COSTS",
    "SIZING",
    "CORRELATION",
    "PROTECTION",
    "NO_FAILURE",
    "UNKNOWN",
]


@dataclass(frozen=True)
class FailureEvidence:
    expected_net_edge_bps: Decimal
    realized_net_return_bps: Decimal
    mfe_bps: Decimal
    mae_bps: Decimal
    realized_slippage_bps: Decimal
    expected_slippage_bps: Decimal
    realized_cost_bps: Decimal
    expected_cost_bps: Decimal
    regime_confidence: Decimal
    regime_changed_during_trade: bool
    portfolio_correlation_surprise: Decimal = Decimal("0")
    risk_budget_fraction: Decimal = Decimal("0")
    realized_loss_fraction: Decimal = Decimal("0")
    protection_incident: bool = False


@dataclass(frozen=True)
class FailureAttribution:
    primary_cause: FailureCause
    secondary_cause: FailureCause | None
    severity: Decimal
    explanation: str


def attribute_failure(e: FailureEvidence) -> FailureAttribution:
    if e.realized_net_return_bps >= 0:
        return FailureAttribution("NO_FAILURE", None, Decimal("0"), "Trade closed non-negative after costs.")

    scores: dict[FailureCause, Decimal] = {
        "SIGNAL": Decimal("0"),
        "REGIME": Decimal("0"),
        "EXECUTION": Decimal("0"),
        "COSTS": Decimal("0"),
        "SIZING": Decimal("0"),
        "CORRELATION": Decimal("0"),
        "PROTECTION": Decimal("0"),
    }

    # Signal failure: thesis never produced meaningful favorable excursion and adverse
    # excursion dominated early. A bad exit alone is not enough to blame the signal.
    if e.mfe_bps < max(Decimal("5"), e.expected_net_edge_bps * Decimal("0.25")):
        scores["SIGNAL"] += Decimal("0.55")
    if abs(e.mae_bps) > max(Decimal("10"), e.mfe_bps * Decimal("1.5")):
        scores["SIGNAL"] += Decimal("0.20")

    if e.regime_changed_during_trade:
        scores["REGIME"] += Decimal("0.60")
    if e.regime_confidence < Decimal("0.55"):
        scores["REGIME"] += Decimal("0.20")

    slip_gap = e.realized_slippage_bps - e.expected_slippage_bps
    if slip_gap > Decimal("3"):
        scores["EXECUTION"] += min(Decimal("0.80"), slip_gap / Decimal("20"))

    cost_gap = e.realized_cost_bps - e.expected_cost_bps
    if cost_gap > Decimal("2"):
        scores["COSTS"] += min(Decimal("0.80"), cost_gap / Decimal("15"))

    if e.risk_budget_fraction > 0 and e.realized_loss_fraction > e.risk_budget_fraction * Decimal("1.20"):
        scores["SIZING"] += Decimal("0.70")

    if e.portfolio_correlation_surprise > Decimal("0.20"):
        scores["CORRELATION"] += min(Decimal("0.80"), e.portfolio_correlation_surprise)

    if e.protection_incident:
        scores["PROTECTION"] += Decimal("1.00")

    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    primary, primary_score = ranked[0]
    secondary, secondary_score = ranked[1]
    if primary_score <= 0:
        return FailureAttribution("UNKNOWN", None, Decimal("0.25"), "Loss observed but available evidence does not isolate a dominant failure mode.")

    secondary_cause = secondary if secondary_score >= Decimal("0.25") else None
    explanation = (
        f"Primary={primary} score={primary_score}; "
        f"secondary={secondary_cause or 'none'}; expected_edge={e.expected_net_edge_bps}bps "
        f"realized={e.realized_net_return_bps}bps mfe={e.mfe_bps}bps mae={e.mae_bps}bps."
    )
    return FailureAttribution(primary, secondary_cause, min(Decimal("1"), primary_score), explanation)
