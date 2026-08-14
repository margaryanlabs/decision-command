from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

ExecutionStage = Literal["PAPER", "SHADOW", "TINY_LIVE", "CONTROLLED_LIVE", "LIVE"]


@dataclass(frozen=True)
class LiveExecutionPolicy:
    allow_real_money_execution: bool = False
    reason: str = (
        "Autonomous real-money execution is disabled. VETO may run PAPER/SHADOW, "
        "replay, risk-governance and decision-support workflows only."
    )

    def assert_stage_allowed(self, stage: ExecutionStage) -> None:
        if stage in {"TINY_LIVE", "CONTROLLED_LIVE", "LIVE"} and not self.allow_real_money_execution:
            raise PermissionError(self.reason)


DEFAULT_LIVE_EXECUTION_POLICY = LiveExecutionPolicy()
