from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

AttributionState = Literal["ATTRIBUTED", "PARTIAL", "CONTAMINATED", "BLOCKED"]


@dataclass(frozen=True)
class ExecutionAttributionObservation:
    fill_id: str
    venue: str
    notional: Decimal
    spread_cost_bps: Decimal
    fee_cost_bps: Decimal
    slippage_cost_bps: Decimal
    impact_cost_bps: Decimal
    latency_cost_bps: Decimal
    routing_effect_bps: Decimal
    recovery_cost_bps: Decimal
    realized_pnl: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class PostTradeExecutionAttribution:
    state: AttributionState
    total_notional: Decimal
    weighted_spread_bps: Decimal
    weighted_fee_bps: Decimal
    weighted_slippage_bps: Decimal
    weighted_impact_bps: Decimal
    weighted_latency_bps: Decimal
    weighted_routing_effect_bps: Decimal
    weighted_recovery_bps: Decimal
    total_execution_cost_bps: Decimal
    total_realized_pnl: Decimal
    dominant_cost_driver: str
    reason: str


def attribute_post_trade_execution(
    observations: Sequence[ExecutionAttributionObservation],
    *,
    closure_provenance_valid: bool = True,
) -> PostTradeExecutionAttribution:
    if not closure_provenance_valid:
        return _blocked("closure provenance is invalid")
    if not observations:
        return PostTradeExecutionAttribution("PARTIAL", Decimal("0"), *(Decimal("0") for _ in range(9)), "NONE", "no terminal fills available for attribution")

    fill_ids = [o.fill_id for o in observations]
    prov = [o.provenance_hash for o in observations]
    if len(fill_ids) != len(set(fill_ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _contaminated("duplicate fill IDs or reused/missing provenance")
    if any(o.notional <= 0 for o in observations):
        return _blocked("non-positive fill notional")

    total_notional = sum((o.notional for o in observations), Decimal("0"))

    def wavg(field: str) -> Decimal:
        return sum((getattr(o, field) * o.notional for o in observations), Decimal("0")) / total_notional

    spread = wavg("spread_cost_bps")
    fee = wavg("fee_cost_bps")
    slip = wavg("slippage_cost_bps")
    impact = wavg("impact_cost_bps")
    latency = wavg("latency_cost_bps")
    routing = wavg("routing_effect_bps")
    recovery = wavg("recovery_cost_bps")
    total_cost = spread + fee + slip + impact + latency + recovery - routing
    pnl = sum((o.realized_pnl for o in observations), Decimal("0"))

    components = {
        "SPREAD": spread,
        "FEES": fee,
        "SLIPPAGE": slip,
        "MARKET_IMPACT": impact,
        "LATENCY": latency,
        "RECOVERY": recovery,
        "ROUTING_BENEFIT": -routing,
    }
    dominant = max(components.items(), key=lambda kv: abs(kv[1]))[0]

    return PostTradeExecutionAttribution(
        "ATTRIBUTED", total_notional, spread, fee, slip, impact, latency,
        routing, recovery, total_cost, pnl, dominant,
        "terminal execution decomposed into spread, fee, slippage, impact, latency, routing and recovery components",
    )


def _blocked(reason: str) -> PostTradeExecutionAttribution:
    return PostTradeExecutionAttribution("BLOCKED", *(Decimal("0") for _ in range(10)), "NONE", reason)


def _contaminated(reason: str) -> PostTradeExecutionAttribution:
    return PostTradeExecutionAttribution("CONTAMINATED", *(Decimal("0") for _ in range(10)), "NONE", reason)
