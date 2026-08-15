from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .cross_asset_conditional_residuals import ConditionalResidualDistribution
from .cross_asset_residual_gate import ResidualAdmissionDecision

Action = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class ConditionalResidualAdmissionDecision:
    action: Action
    size_multiplier: Decimal
    backoff_cap: Decimal
    selected_scope: str
    reason: str


_SCOPE_CAPS: dict[str, Decimal] = {
    "EXACT": Decimal("1.00"),
    "DROP_IMPULSE": Decimal("0.65"),
    "DROP_SESSION_IMPULSE": Decimal("0.40"),
    "DROP_LIQUIDITY_SESSION_IMPULSE": Decimal("0.25"),
    "EVENT_ONLY": Decimal("0.10"),
    "GLOBAL_BACKOFF": Decimal("0.00"),
}


def assess_conditional_residual_admission(
    base: ResidualAdmissionDecision,
    conditional: ConditionalResidualDistribution,
    *,
    min_exact_samples_for_allow: int = 24,
) -> ConditionalResidualAdmissionDecision:
    """Apply a hard SHADOW allocation ceiling based on statistical backoff depth.

    Broader slices can never regain risk that an upstream gate removed. Exact context
    evidence may preserve an existing ALLOW, while parent/event backoffs are exploration
    only. Global backoff is audit-only and fails closed to NO_TRADE.
    """
    if base.action == "NO_TRADE":
        return ConditionalResidualAdmissionDecision(
            "NO_TRADE", Decimal("0"), Decimal("0"), conditional.selected_scope, base.reason
        )

    cap = _SCOPE_CAPS.get(conditional.selected_scope, Decimal("0"))
    if conditional.selected_scope == "GLOBAL_BACKOFF" or cap <= 0:
        return ConditionalResidualAdmissionDecision(
            "NO_TRADE",
            Decimal("0"),
            Decimal("0"),
            conditional.selected_scope,
            "global/unrecognized residual backoff is not precise enough for trade admission",
        )

    # Even an exact label is not promotion-grade unless it actually has enough exact data.
    if conditional.selected_scope == "EXACT" and conditional.exact_sample_size < min_exact_samples_for_allow:
        cap = min(cap, Decimal("0.25"))

    # The selector's confidence penalty is another ceiling; it can only reduce risk.
    cap = min(cap, max(Decimal("0"), min(Decimal("1"), conditional.confidence_penalty)))
    size = min(base.size_multiplier, cap)
    if size <= 0:
        return ConditionalResidualAdmissionDecision(
            "NO_TRADE", Decimal("0"), cap, conditional.selected_scope, "no allocation survives conditional evidence cap"
        )

    can_allow = (
        base.action == "ALLOW"
        and conditional.selected_scope == "EXACT"
        and conditional.exact_sample_size >= min_exact_samples_for_allow
        and size >= Decimal("0.50")
    )
    if can_allow:
        return ConditionalResidualAdmissionDecision(
            "ALLOW",
            size,
            cap,
            conditional.selected_scope,
            "exact conditional residual slice is sufficiently populated; upstream risk allowance preserved",
        )

    return ConditionalResidualAdmissionDecision(
        "REDUCE",
        size,
        cap,
        conditional.selected_scope,
        f"conditional residual evidence uses {conditional.selected_scope.lower()} scope; SHADOW allocation capped",
    )
