from __future__ import annotations

from dataclasses import replace
from decimal import Decimal
from typing import Awaitable, Callable

from .account_reconciliation import ReconciliationGate
from .adaptive_admission import AdaptiveAdmission
from .cross_venue_execution_gate import CrossVenueExecutionAdmission, assert_venue_route_matches
from .execution import ExchangeAdapter, ExecutionCredentials, ExecutionEnvironment, ExecutionGate, OrderIntent, OrderReceipt
from .execution_accounting import CostBudget
from .execution_store import ExecutionStore
from .instrument_registry import InstrumentRegistry, validate_and_quantize
from .portfolio_risk_engine import PortfolioAssessment
from .protective_orders import build_protective_plan
from .venue_router import VenueRoute

ReferencePriceProvider = Callable[[str], Awaitable[Decimal]]


class ExecutionSupervisor:
    """Single admission point for all order submissions.

    No caller should invoke ExchangeAdapter.place_order directly in production.
    The supervisor forces decision, adaptive-strategy, walk-forward/portfolio,
    cross-venue, venue-routing, reconciliation, instrument, economics and
    protective-geometry checks to pass before reserving risk.
    """

    def __init__(self, *, adapter: ExchangeAdapter, store: ExecutionStore, registry: InstrumentRegistry):
        self.adapter = adapter
        self.store = store
        self.registry = registry

    async def submit(
        self,
        *,
        session_id: str,
        environment: ExecutionEnvironment,
        credentials: ExecutionCredentials,
        gate: ExecutionGate,
        reconciliation: ReconciliationGate,
        intent: OrderIntent,
        reference_price: Decimal,
        cost_budget: CostBudget,
        minimum_net_edge_bps: Decimal,
        adaptive_admission: AdaptiveAdmission | None = None,
        portfolio_assessment: PortfolioAssessment | None = None,
        cross_venue_admission: CrossVenueExecutionAdmission | None = None,
        venue_route: VenueRoute | None = None,
        expected_liquidation_price: Decimal | None = None,
    ) -> tuple[str, OrderReceipt]:
        gate.assert_can_submit(intent, environment)
        reconciliation.assert_new_risk_allowed()

        if adaptive_admission is not None:
            adaptive_admission.assert_new_risk_allowed(environment=environment)
            if adaptive_admission.action == "MODIFY":
                raise PermissionError(
                    f"Adaptive evidence requires {adaptive_admission.recommended_mode}; rebuild proposal before execution."
                )
        elif environment == "LIVE":
            raise PermissionError("LIVE execution requires adaptive strategy admission evidence.")

        if portfolio_assessment is not None:
            portfolio_assessment.assert_new_risk_allowed()
            if portfolio_assessment.action == "REDUCE":
                raise PermissionError(
                    f"Portfolio risk requires size multiplier {portfolio_assessment.size_multiplier}; rebuild proposal before execution."
                )
        elif environment == "LIVE":
            raise PermissionError("LIVE execution requires portfolio risk assessment.")

        if cross_venue_admission is not None:
            cross_venue_admission.assert_new_risk_allowed()
        elif environment == "LIVE":
            raise PermissionError("LIVE execution requires cross-venue portfolio admission.")

        if venue_route is not None:
            assert_venue_route_matches(route=venue_route, adapter_name=str(self.adapter.name))
        elif environment == "LIVE":
            raise PermissionError("LIVE execution requires an auditable venue route decision.")

        if environment == "LIVE":
            credentials.assert_live_safe()
        cost_budget.assert_tradeable(minimum_net_edge_bps)

        snapshot = await self.registry.get(self.adapter.name, intent.symbol)
        if snapshot.max_leverage is not None and Decimal(intent.leverage) > snapshot.max_leverage:
            raise PermissionError(f"requested leverage {intent.leverage}x exceeds venue max {snapshot.max_leverage}x")
        qty, price = validate_and_quantize(
            snapshot,
            quantity=intent.quantity,
            price=intent.price,
            reference_price=reference_price,
        )
        normalized = replace(intent, quantity=qty, price=price)

        if normalized.stop_loss is None or normalized.take_profit is None:
            raise PermissionError("autopilot order requires server-validated stop loss and take profit")
        build_protective_plan(
            entry_side=normalized.side,
            quantity=normalized.quantity,
            entry_price=normalized.price or reference_price,
            stop_price=normalized.stop_loss,
            take_profit_price=normalized.take_profit,
            liquidation_price=expected_liquidation_price,
        )

        execution_order_id = await self.store.reserve_order(session_id, self.adapter.name, normalized)
        try:
            await self.adapter.set_leverage(normalized.symbol, normalized.leverage)
            receipt = await self.adapter.place_order(normalized)
        except Exception as exc:
            await self.store.mark_rejected(execution_order_id, str(exc), {"phase": "submit"})
            raise
        await self.store.mark_submitted(execution_order_id, receipt)
        return execution_order_id, receipt
