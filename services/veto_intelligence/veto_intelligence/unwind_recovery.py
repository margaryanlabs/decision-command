from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Literal

import asyncpg

from .controlled_unwind import UnwindInstruction, UnwindPlan

RecoveryAction = Literal["RESUME", "COMPLETE", "HALT"]


@dataclass(frozen=True)
class RecoveredStep:
    step_index: int
    status: str
    exchange: str
    symbol: str
    reduce_notional_usd: Decimal
    execution_order_id: str | None


@dataclass(frozen=True)
class UnwindRecoveryDecision:
    action: RecoveryAction
    reason: str
    next_step_index: int | None
    steps: tuple[RecoveredStep, ...]


class UnwindRecoveryManager:
    """Restore an interrupted controlled-unwind sequence without duplicating risk actions."""

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def recover(self, *, session_id: str) -> UnwindRecoveryDecision:
        async with self.pool.acquire() as conn:
            plan = await conn.fetchrow(
                """select unwind_plan_id,status from veto.controlled_unwind_plans
                   where session_id=$1::uuid and status in ('PLANNED','EXECUTING')
                   order by created_at desc limit 1""",
                session_id,
            )
            if not plan:
                return UnwindRecoveryDecision("COMPLETE", "No active unwind plan.", None, ())
            rows = await conn.fetch(
                """select step_index,status,exchange,symbol,planned_reduce_notional_usd,execution_order_id
                   from veto.unwind_execution_steps
                   where unwind_plan_id=$1::uuid order by step_index""",
                plan["unwind_plan_id"],
            )

        steps = tuple(
            RecoveredStep(
                step_index=int(r["step_index"]),
                status=str(r["status"]),
                exchange=str(r["exchange"]),
                symbol=str(r["symbol"]),
                reduce_notional_usd=Decimal(str(r["planned_reduce_notional_usd"])),
                execution_order_id=str(r["execution_order_id"]) if r["execution_order_id"] else None,
            )
            for r in rows
        )
        for step in steps:
            if step.status in {"FAILED","UNKNOWN"}:
                return UnwindRecoveryDecision("HALT", f"Unwind step {step.step_index} is {step.status}; manual/reconciliation review required.", None, steps)
            if step.status in {"PLANNED","EXECUTING"}:
                return UnwindRecoveryDecision("RESUME", "Resume from first unfinished unwind step after venue reconciliation.", step.step_index, steps)
        return UnwindRecoveryDecision("COMPLETE", "All unwind steps are terminal and verified.", None, steps)

    async def mark_plan_complete(self, *, unwind_plan_id: str) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "update veto.controlled_unwind_plans set status='COMPLETE',completed_at=now() where unwind_plan_id=$1::uuid",
                unwind_plan_id,
            )
