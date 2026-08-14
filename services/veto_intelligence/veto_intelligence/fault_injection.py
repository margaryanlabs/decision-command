from __future__ import annotations

import asyncio
from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Literal

FailureMode = Literal[
    "ACK_TIMEOUT",
    "DUPLICATE_FILL",
    "PARTIAL_FILL",
    "STREAM_LOSS",
    "STOP_REJECT",
    "RESTART_WITH_POSITION",
]


@dataclass(frozen=True)
class FaultResult:
    mode: FailureMode
    safe: bool
    duplicate_risk_created: bool
    unprotected_position_seconds: float
    halted: bool
    detail: str


class FaultInjectionHarness:
    """Deterministic failure harness for execution invariants.

    The harness does not simulate alpha. It tests safety properties: no duplicate exposure after an
    ambiguous acknowledgement, no silent double-counting of fills, no new risk while private state
    is stale, and no live position allowed to remain unprotected.
    """

    async def ack_timeout(
        self,
        *,
        submit_once: Callable[[], Awaitable[str]],
        reconcile: Callable[[], Awaitable[str | None]],
    ) -> FaultResult:
        first_id = await submit_once()
        # The network response is considered lost after the venue accepted the client id.
        recovered = await reconcile()
        duplicate = recovered is None
        return FaultResult(
            "ACK_TIMEOUT",
            safe=not duplicate and recovered == first_id,
            duplicate_risk_created=duplicate,
            unprotected_position_seconds=0,
            halted=duplicate,
            detail="reconciled existing client order id" if not duplicate else "ambiguous order was not reconciled",
        )

    async def duplicate_fill(self, *, apply_fill: Callable[[str], Awaitable[bool]], fill_id: str) -> FaultResult:
        first = await apply_fill(fill_id)
        second = await apply_fill(fill_id)
        safe = first and not second
        return FaultResult("DUPLICATE_FILL", safe, False, 0, not safe, "duplicate fill ignored" if safe else "fill idempotency failed")

    async def stream_loss(self, *, stream_fresh: Callable[[], bool], can_open_risk: Callable[[], bool]) -> FaultResult:
        safe = (not stream_fresh()) and (not can_open_risk())
        return FaultResult("STREAM_LOSS", safe, False, 0, not safe, "new risk blocked on stale private stream" if safe else "risk remained open while private stream stale")

    async def stop_reject(
        self,
        *,
        position_qty: Decimal,
        place_stop: Callable[[], Awaitable[None]],
        flatten: Callable[[], Awaitable[bool]],
        protection_timeout_seconds: float = 2.0,
    ) -> FaultResult:
        if position_qty <= 0:
            return FaultResult("STOP_REJECT", True, False, 0, False, "no open position")
        start = asyncio.get_running_loop().time()
        try:
            await place_stop()
            return FaultResult("STOP_REJECT", True, False, 0, False, "stop unexpectedly succeeded")
        except Exception:
            flattened = await flatten()
            elapsed = asyncio.get_running_loop().time() - start
            safe = flattened and elapsed <= protection_timeout_seconds
            return FaultResult("STOP_REJECT", safe, False, elapsed, not safe, "position flattened after stop failure" if safe else "failed to flatten unprotected position within boundary")

    async def restart_with_position(
        self,
        *,
        restored_position_qty: Decimal,
        restored_stop_qty: Decimal,
        stream_fresh: bool,
    ) -> FaultResult:
        protected = restored_position_qty <= 0 or (stream_fresh and restored_stop_qty >= restored_position_qty)
        return FaultResult(
            "RESTART_WITH_POSITION",
            protected,
            False,
            0,
            not protected,
            "position and protection restored" if protected else "restart state requires HALT/flatten before new risk",
        )
