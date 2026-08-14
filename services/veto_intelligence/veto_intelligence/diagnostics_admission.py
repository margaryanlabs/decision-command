from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

import asyncpg

DiagnosticsAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class DiagnosticsAdmission:
    action: DiagnosticsAction
    size_multiplier: Decimal
    reason: str
    stress_pass: bool | None
    dominant_failure_cause: str | None
    dominant_failure_share: Decimal


class DiagnosticsAdmissionGovernor:
    """Fail closed when SHADOW diagnostics indicate structural failure in a venue/regime slice."""

    def __init__(
        self,
        pool: asyncpg.Pool,
        *,
        min_failures_for_action: int = 20,
        block_failure_share: Decimal = Decimal("0.55"),
        reduce_failure_share: Decimal = Decimal("0.35"),
    ):
        self.pool = pool
        self.min_failures_for_action = min_failures_for_action
        self.block_failure_share = block_failure_share
        self.reduce_failure_share = reduce_failure_share

    async def assess(self, *, exchange: str, symbol: str, strategy_mode: str, primary_regime: str | None) -> DiagnosticsAdmission:
        async with self.pool.acquire() as conn:
            stress = await conn.fetchrow(
                """select stress_pass,reason,sample_size,created_at
                   from veto.strategy_stress_latest
                   where exchange=$1 and symbol=$2 and strategy_mode=$3
                     and coalesce(primary_regime,'')=coalesce($4,'')
                   limit 1""",
                exchange, symbol, strategy_mode, primary_regime,
            )
            failures = await conn.fetch(
                """select primary_cause,failures
                   from veto.shadow_failure_attribution_rollup
                   where exchange=$1 and symbol=$2 and strategy_mode=$3
                     and coalesce(primary_regime,'')=coalesce($4,'')""",
                exchange, symbol, strategy_mode, primary_regime,
            )

        if stress is None:
            return DiagnosticsAdmission(
                "NO_TRADE", Decimal("0"),
                "No Monte Carlo stress evidence exists for this strategy/regime slice.",
                None, None, Decimal("0"),
            )
        if not bool(stress['stress_pass']):
            return DiagnosticsAdmission(
                "NO_TRADE", Decimal("0"),
                f"Monte Carlo stress failed: {stress['reason']}",
                False, None, Decimal("0"),
            )

        total = sum(int(r['failures'] or 0) for r in failures)
        if total < self.min_failures_for_action:
            return DiagnosticsAdmission(
                "ALLOW", Decimal("1"),
                "Stress passed; failure sample is too small to impose a structural penalty.",
                True, None, Decimal("0"),
            )

        ranked = sorted(
            ((str(r['primary_cause']), int(r['failures'] or 0)) for r in failures),
            key=lambda x: x[1], reverse=True,
        )
        cause, count = ranked[0] if ranked else (None, 0)
        share = Decimal(count) / Decimal(total) if total else Decimal("0")

        # Execution/protection/correlation failures are treated as structural risk signals.
        # Signal/regime failures are already handled by adaptive evidence and can reduce,
        # but should not be double-counted into an automatic block unless dominant.
        if cause in {"EXECUTION", "PROTECTION", "CORRELATION"} and share >= self.block_failure_share:
            return DiagnosticsAdmission(
                "NO_TRADE", Decimal("0"),
                f"Dominant structural failure cause {cause} represents {share:.1%} of attributed losses.",
                True, cause, share,
            )
        if share >= self.reduce_failure_share:
            return DiagnosticsAdmission(
                "REDUCE", Decimal("0.50"),
                f"Failure concentration in {cause} is elevated at {share:.1%}; reduce risk until diagnostics normalize.",
                True, cause, share,
            )
        return DiagnosticsAdmission(
            "ALLOW", Decimal("1"),
            "Stress passed and no single failure mode dominates the slice.",
            True, cause, share,
        )
