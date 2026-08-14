from __future__ import annotations

from decimal import Decimal
from typing import Any

import asyncpg

from .failure_attribution import FailureEvidence, attribute_failure
from .monte_carlo_stress import run_monte_carlo_stress


class ShadowDiagnosticsGovernor:
    """Persist post-trade diagnostics and periodic stress evidence from SHADOW outcomes."""

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def diagnose_trade(self, shadow_trade_id: str) -> None:
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """select * from veto.shadow_trade_results where shadow_trade_id=$1::uuid""",
                shadow_trade_id,
            )
        if not row or row['closed_at'] is None:
            return

        expected_edge = Decimal(str(row.get('expected_net_edge_bps') or 0))
        realized = Decimal(str(row.get('net_return_bps') or 0))
        realized_slippage = Decimal(str(row.get('realized_slippage_bps') or 0))
        expected_slippage = Decimal(str(row.get('expected_slippage_bps') or 0))
        realized_cost = Decimal(str((row.get('fees_usd') or 0) + (row.get('funding_usd') or 0)))
        notional = Decimal(str(row.get('entry_notional_usd') or row.get('requested_notional_usd') or 0))
        realized_cost_bps = realized_cost / notional * Decimal('10000') if notional > 0 else Decimal('0')
        expected_cost_bps = Decimal(str(row.get('expected_cost_bps') or 0))

        evidence = FailureEvidence(
            expected_net_edge_bps=expected_edge,
            realized_net_return_bps=realized,
            mfe_bps=Decimal(str(row.get('mfe_bps') or 0)),
            mae_bps=Decimal(str(row.get('mae_bps') or 0)),
            realized_slippage_bps=realized_slippage,
            expected_slippage_bps=expected_slippage,
            realized_cost_bps=realized_cost_bps,
            expected_cost_bps=expected_cost_bps,
            regime_confidence=Decimal(str(row.get('confidence') or 0)),
            regime_changed_during_trade=bool((row.get('metadata') or {}).get('regime_changed_during_trade', False)) if isinstance(row.get('metadata'), dict) else False,
            portfolio_correlation_surprise=Decimal(str((row.get('metadata') or {}).get('portfolio_correlation_surprise', 0))) if isinstance(row.get('metadata'), dict) else Decimal('0'),
        )
        out = attribute_failure(evidence)
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.shadow_failure_diagnostics(
                   session_id,shadow_trade_id,exchange,symbol,strategy_mode,primary_regime,
                   primary_cause,secondary_cause,severity,expected_net_edge_bps,realized_net_return_bps,
                   mfe_bps,mae_bps,expected_slippage_bps,realized_slippage_bps,expected_cost_bps,
                   realized_cost_bps,regime_confidence,regime_changed_during_trade,portfolio_correlation_surprise,explanation)
                   values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
                   on conflict do nothing""",
                row.get('session_id'), shadow_trade_id, row['exchange'], row['symbol'], row['strategy_mode'], row.get('primary_regime'),
                out.primary_cause, out.secondary_cause, out.severity, expected_edge, realized,
                evidence.mfe_bps, evidence.mae_bps, expected_slippage, realized_slippage, expected_cost_bps,
                realized_cost_bps, evidence.regime_confidence, evidence.regime_changed_during_trade,
                evidence.portfolio_correlation_surprise, out.explanation,
            )

    async def evaluate_stress(self, *, exchange: str, symbol: str, strategy_mode: str, primary_regime: str | None) -> bool:
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select net_return_bps,closed_at from veto.shadow_trade_results
                   where exchange=$1 and symbol=$2 and strategy_mode=$3
                     and coalesce(primary_regime,'')=coalesce($4,'')
                     and closed_at is not null and net_return_bps is not null
                   order by closed_at asc limit 2000""",
                exchange, symbol, strategy_mode, primary_regime,
            )
        values = [Decimal(str(r['net_return_bps'])) for r in rows]
        out = run_monte_carlo_stress(values)
        evaluated_through = rows[-1]['closed_at'] if rows else None
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.strategy_monte_carlo_stress(
                   exchange,symbol,strategy_mode,primary_regime,sample_size,simulations,horizon_trades,
                   median_terminal_return_bps,p05_terminal_return_bps,p01_terminal_return_bps,
                   median_max_drawdown_bps,p95_max_drawdown_bps,probability_of_loss,probability_drawdown_breach,
                   stress_pass,reason,evaluated_through)
                   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)""",
                exchange, symbol, strategy_mode, primary_regime, len(values), out.simulations, out.horizon_trades,
                out.median_terminal_return_bps, out.p05_terminal_return_bps, out.p01_terminal_return_bps,
                out.median_max_drawdown_bps, out.p95_max_drawdown_bps, out.probability_of_loss,
                out.probability_drawdown_breach, out.stress_pass, out.reason, evaluated_through,
            )
        return out.stress_pass
