from __future__ import annotations

import asyncio
from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Mapping, Protocol

from .controlled_unwind import UnwindInstruction, UnwindPlan
from .execution import ExchangeAdapter, OrderIntent, OrderReceipt


@dataclass(frozen=True)
class LivePositionTruth:
    exchange: str
    symbol: str
    side: str
    quantity: Decimal
    mark_price: Decimal

    @property
    def notional_usd(self) -> Decimal:
        return abs(self.quantity * self.mark_price)


@dataclass(frozen=True)
class PortfolioSafetyState:
    safe: bool
    effective_leverage: Decimal
    margin_utilization: Decimal
    min_liquidation_distance_fraction: Decimal | None
    detail: str = ""


@dataclass(frozen=True)
class ExecutedUnwindStep:
    step_index: int
    exchange: str
    symbol: str
    requested_quantity: Decimal
    receipt: OrderReceipt
    reconciled: bool
    safety_after: PortfolioSafetyState


@dataclass(frozen=True)
class UnwindExecutionResult:
    status: str
    completed_steps: tuple[ExecutedUnwindStep, ...]
    final_safety: PortfolioSafetyState
    stopped_early_safe: bool


PositionResolver = Callable[[str, str], Awaitable[LivePositionTruth | None]]
SafetyResolver = Callable[[], Awaitable[PortfolioSafetyState]]
ReconcileStep = Callable[[str, str, str], Awaitable[bool]]
PersistStep = Callable[[int, UnwindInstruction, str, OrderReceipt | None, str | None], Awaitable[None]]


class UnwindExecutionCoordinator:
    """Execute a controlled deleveraging plan one verified reduce-only step at a time.

    Safety invariants:
    - never opens or flips risk: every order is reduce-only;
    - resolves current venue position immediately before each step;
    - caps requested quantity to the currently open quantity;
    - waits for order reconciliation before proceeding;
    - recomputes global portfolio safety after every completed step;
    - stops immediately once the portfolio returns to the configured safe zone;
    - fails closed on unknown positions, rejected orders, reconciliation failure or timeout.
    """

    def __init__(
        self,
        *,
        adapters: Mapping[str, ExchangeAdapter],
        resolve_position: PositionResolver,
        resolve_safety: SafetyResolver,
        reconcile_step: ReconcileStep,
        persist_step: PersistStep | None = None,
        reconcile_timeout_seconds: float = 20.0,
    ) -> None:
        self.adapters = dict(adapters)
        self.resolve_position = resolve_position
        self.resolve_safety = resolve_safety
        self.reconcile_step = reconcile_step
        self.persist_step = persist_step
        self.reconcile_timeout_seconds = reconcile_timeout_seconds

    async def execute(self, plan: UnwindPlan) -> UnwindExecutionResult:
        initial = await self.resolve_safety()
        if initial.safe:
            return UnwindExecutionResult("SAFE_NO_ACTION", (), initial, True)

        completed: list[ExecutedUnwindStep] = []
        for index, instruction in enumerate(plan.instructions, start=1):
            safety_before = await self.resolve_safety()
            if safety_before.safe:
                return UnwindExecutionResult("SAFE", tuple(completed), safety_before, True)

            adapter = self.adapters.get(instruction.exchange)
            if adapter is None:
                await self._persist(index, instruction, "FAILED", None, "missing exchange adapter")
                return UnwindExecutionResult("FAILED", tuple(completed), safety_before, False)

            truth = await self.resolve_position(instruction.exchange, instruction.symbol)
            if truth is None or truth.quantity <= 0 or truth.mark_price <= 0:
                await self._persist(index, instruction, "FAILED", None, "position truth missing or flat")
                return UnwindExecutionResult("FAILED", tuple(completed), safety_before, False)

            target_notional = min(instruction.reduce_notional_usd, truth.notional_usd)
            quantity = min(truth.quantity, target_notional / truth.mark_price)
            if quantity <= 0:
                await self._persist(index, instruction, "FAILED", None, "computed reduce quantity is non-positive")
                return UnwindExecutionResult("FAILED", tuple(completed), safety_before, False)

            # Closing side is always opposite the currently open position side.
            side = "SELL" if truth.side.upper() in {"LONG", "BUY"} else "BUY"
            intent = OrderIntent(
                symbol=instruction.symbol,
                side=side,
                order_type="MARKET",
                quantity=quantity,
                reduce_only=True,
                leverage=1,
            )
            await self._persist(index, instruction, "EXECUTING", None, None)
            try:
                receipt = await adapter.place_order(intent)
            except Exception as exc:
                await self._persist(index, instruction, "FAILED", None, f"submit failed: {exc}")
                return UnwindExecutionResult("FAILED", tuple(completed), safety_before, False)

            if receipt.status in {"REJECTED", "CANCELLED", "UNKNOWN"}:
                await self._persist(index, instruction, "FAILED", receipt, f"venue status={receipt.status}")
                return UnwindExecutionResult("FAILED", tuple(completed), safety_before, False)

            try:
                reconciled = await asyncio.wait_for(
                    self.reconcile_step(instruction.exchange, instruction.symbol, receipt.client_order_id),
                    timeout=self.reconcile_timeout_seconds,
                )
            except (TimeoutError, asyncio.TimeoutError):
                reconciled = False

            if not reconciled:
                await self._persist(index, instruction, "FAILED", receipt, "reconciliation did not confirm reduction")
                return UnwindExecutionResult("FAILED", tuple(completed), safety_before, False)

            safety_after = await self.resolve_safety()
            completed.append(
                ExecutedUnwindStep(
                    step_index=index,
                    exchange=instruction.exchange,
                    symbol=instruction.symbol,
                    requested_quantity=quantity,
                    receipt=receipt,
                    reconciled=True,
                    safety_after=safety_after,
                )
            )
            await self._persist(index, instruction, "VERIFIED", receipt, safety_after.detail or None)
            if safety_after.safe:
                return UnwindExecutionResult("SAFE", tuple(completed), safety_after, True)

        final = await self.resolve_safety()
        return UnwindExecutionResult("SAFE" if final.safe else "INCOMPLETE", tuple(completed), final, final.safe)

    async def _persist(
        self,
        index: int,
        instruction: UnwindInstruction,
        status: str,
        receipt: OrderReceipt | None,
        detail: str | None,
    ) -> None:
        if self.persist_step is not None:
            await self.persist_step(index, instruction, status, receipt, detail)
