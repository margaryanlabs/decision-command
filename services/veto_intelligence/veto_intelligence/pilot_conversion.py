from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


CONVERSION_VERSION = "pilot-conversion-v1"


@dataclass(frozen=True, slots=True)
class PilotSuccessCriteria:
    minimum_verified_outcomes: int = 30
    maximum_false_veto_rate: float = 0.35
    minimum_positive_net_edge_rate: float = 0.50
    minimum_mean_net_edge_bps: float = 0.0
    require_attributed_report: bool = True


@dataclass(frozen=True, slots=True)
class PilotCommercialInputs:
    verified_24h_outcomes: int
    attribution_status: str
    false_veto_count: int
    true_veto_count: int
    mean_realized_net_edge_bps: float | None
    positive_net_edge_rate: float | None
    active_users: int
    requested_assets: int
    requested_accounts: int
    requested_modules: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class PilotCommercialRecommendation:
    status: str
    criteria_passed: bool
    annual_price_usd: int | None
    pricing_tier: str | None
    reasons: tuple[str, ...]
    evidence: Mapping[str, object]
    methodology_version: str = CONVERSION_VERSION


def recommend_commercial_contract(
    inputs: PilotCommercialInputs,
    criteria: PilotSuccessCriteria = PilotSuccessCriteria(),
) -> PilotCommercialRecommendation:
    reasons: list[str] = []
    veto_total = inputs.false_veto_count + inputs.true_veto_count
    false_veto_rate = (inputs.false_veto_count / veto_total) if veto_total else None

    if criteria.require_attributed_report and inputs.attribution_status != "ATTRIBUTED":
        reasons.append("pilot outcome report is not fully attributed")
    if inputs.verified_24h_outcomes < criteria.minimum_verified_outcomes:
        reasons.append("insufficient verified 24h outcomes")
    if false_veto_rate is not None and false_veto_rate > criteria.maximum_false_veto_rate:
        reasons.append("false-veto rate exceeds pilot success criterion")
    if inputs.mean_realized_net_edge_bps is None or inputs.mean_realized_net_edge_bps < criteria.minimum_mean_net_edge_bps:
        reasons.append("mean realized net edge does not clear criterion")
    if inputs.positive_net_edge_rate is None or inputs.positive_net_edge_rate < criteria.minimum_positive_net_edge_rate:
        reasons.append("positive net-edge rate does not clear criterion")

    passed = not reasons
    if not passed:
        return PilotCommercialRecommendation(
            status="HOLD",
            criteria_passed=False,
            annual_price_usd=None,
            pricing_tier=None,
            reasons=tuple(reasons),
            evidence={
                "verified_24h_outcomes": inputs.verified_24h_outcomes,
                "false_veto_rate": false_veto_rate,
                "mean_realized_net_edge_bps": inputs.mean_realized_net_edge_bps,
                "positive_net_edge_rate": inputs.positive_net_edge_rate,
            },
        )

    modules = max(1, len(inputs.requested_modules))
    complexity = max(1, inputs.requested_assets) + max(1, inputs.requested_accounts)
    if inputs.active_users <= 3 and complexity <= 6 and modules <= 3:
        tier, base = "INSTITUTIONAL_STARTER", 36000
    elif inputs.active_users <= 10 and complexity <= 20 and modules <= 6:
        tier, base = "INSTITUTIONAL_CORE", 90000
    else:
        tier, base = "INSTITUTIONAL_ENTERPRISE", 180000

    seat_uplift = max(0, inputs.active_users - 3) * 3000
    account_uplift = max(0, inputs.requested_accounts - 3) * 2500
    module_uplift = max(0, modules - 3) * 7500
    annual = int(base + seat_uplift + account_uplift + module_uplift)

    return PilotCommercialRecommendation(
        status="READY_FOR_COMMERCIAL_REVIEW",
        criteria_passed=True,
        annual_price_usd=annual,
        pricing_tier=tier,
        reasons=("pilot success criteria cleared", "pricing is scope-based, not performance-fee based"),
        evidence={
            "verified_24h_outcomes": inputs.verified_24h_outcomes,
            "false_veto_rate": false_veto_rate,
            "mean_realized_net_edge_bps": inputs.mean_realized_net_edge_bps,
            "positive_net_edge_rate": inputs.positive_net_edge_rate,
            "active_users": inputs.active_users,
            "requested_assets": inputs.requested_assets,
            "requested_accounts": inputs.requested_accounts,
            "requested_modules": list(inputs.requested_modules),
        },
    )
