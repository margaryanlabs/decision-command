from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from typing import Literal, Mapping

import asyncpg

Choice = Literal["SCALP", "INTRADAY", "NO_TRADE"]


@dataclass(frozen=True)
class StrategyEvidence:
    strategy_mode: str
    sample_size: int
    wins: int
    win_rate: Decimal
    wilson_lower: Decimal
    avg_net_return_bps: Decimal
    shrunk_edge_bps: Decimal
    return_volatility_bps: Decimal
    avg_mae_bps: Decimal
    recent_avg_bps: Decimal | None
    prior_avg_bps: Decimal | None
    degradation_bps: Decimal
    max_drawdown_bps: Decimal
    calibration_error: Decimal | None
    brier_score: Decimal | None
    score: Decimal


@dataclass(frozen=True)
class StrategyChoice:
    choice: Choice
    reason: str
    sample_size: int
    win_rate: Decimal | None
    avg_net_return_bps: Decimal | None
    confidence: Decimal
    evidence: StrategyEvidence | None = None


def wilson_lower_bound(wins: int, n: int, *, z: float = 1.96) -> Decimal:
    if n <= 0:
        return Decimal("0")
    p = wins / n
    z2 = z * z
    denominator = 1.0 + z2 / n
    center = p + z2 / (2.0 * n)
    margin = z * sqrt((p * (1.0 - p) + z2 / (4.0 * n)) / n)
    return Decimal(str(max(0.0, (center - margin) / denominator)))


def shrink_edge(mean_bps: Decimal, n: int, *, prior_strength: int = 100) -> Decimal:
    if n <= 0:
        return Decimal("0")
    weight = Decimal(n) / Decimal(n + max(1, prior_strength))
    return mean_bps * weight


def _d(value: object | None, default: str = "0") -> Decimal:
    return Decimal(str(value)) if value is not None else Decimal(default)


class AdaptiveStrategySelector:
    """Choose SCALP/INTRADAY only from statistically conservative VETO evidence.

    The selector fails closed on weak sample support, unstable realized edge, excessive
    drawdown, recent degradation or badly calibrated model confidence. Its `confidence`
    is evidence quality, never a promised probability of profit.
    """

    def __init__(
        self,
        pool: asyncpg.Pool,
        *,
        min_sample: int = 150,
        min_wilson_hit_rate: Decimal = Decimal("0.47"),
        min_shrunk_edge_bps: Decimal = Decimal("1.0"),
        max_recent_degradation_bps: Decimal = Decimal("5"),
        max_drawdown_bps: Decimal = Decimal("250"),
        max_calibration_error: Decimal = Decimal("0.25"),
        recent_window: int = 50,
        prior_strength: int = 100,
    ):
        self.pool = pool
        self.min_sample = min_sample
        self.min_wilson_hit_rate = min_wilson_hit_rate
        self.min_shrunk_edge_bps = min_shrunk_edge_bps
        self.max_recent_degradation_bps = max_recent_degradation_bps
        self.max_drawdown_bps = abs(max_drawdown_bps)
        self.max_calibration_error = max_calibration_error
        self.recent_window = max(20, recent_window)
        self.prior_strength = max(1, prior_strength)

    async def choose(self, *, exchange: str, symbol: str, primary_regime: str) -> StrategyChoice:
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select strategy_mode,closed_trades,wins,win_rate,avg_net_return_bps,
                          return_volatility_bps,avg_mae_bps
                   from veto.shadow_regime_strategy_performance
                   where exchange=$1 and symbol=$2 and primary_regime=$3""",
                exchange, symbol, primary_regime,
            )
            rolling = await conn.fetch(
                """with ranked as (
                     select strategy_mode,net_return_bps,closed_at,
                            row_number() over(partition by strategy_mode order by closed_at desc) rn
                     from veto.shadow_trade_results
                     where exchange=$1 and symbol=$2 and closed_at is not null
                       and coalesce(metadata->'regime'->>'primary',metadata->>'primary_regime','UNKNOWN')=$3
                   )
                   select strategy_mode,
                          avg(net_return_bps) filter(where rn <= $4) recent_avg_bps,
                          avg(net_return_bps) filter(where rn > $4 and rn <= $4*3) prior_avg_bps
                   from ranked group by strategy_mode""",
                exchange, symbol, primary_regime, self.recent_window,
            )
            risk_rows = await conn.fetch(
                """select strategy_mode,max_drawdown_bps,avg_return_1d_bps,avg_return_7d_bps,
                          losses_1d,trades_1d
                   from veto.shadow_strategy_risk_memory
                   where exchange=$1 and symbol=$2 and primary_regime=$3""",
                exchange, symbol, primary_regime,
            )
            calibration_rows = await conn.fetch(
                """select strategy_mode,
                          sum(mean_absolute_calibration_error * samples) / nullif(sum(samples),0) calibration_error,
                          sum(brier_score * samples) / nullif(sum(samples),0) brier_score,
                          sum(samples) samples
                   from veto.shadow_confidence_calibration
                   where exchange=$1 and symbol=$2 and primary_regime=$3
                   group by strategy_mode""",
                exchange, symbol, primary_regime,
            )
        rolling_by_mode: dict[str, Mapping[str, object]] = {str(r["strategy_mode"]): r for r in rolling}
        risk_by_mode: dict[str, Mapping[str, object]] = {str(r["strategy_mode"]): r for r in risk_rows}
        calibration_by_mode: dict[str, Mapping[str, object]] = {str(r["strategy_mode"]): r for r in calibration_rows}
        evidence: list[StrategyEvidence] = []
        for row in rows:
            mode = str(row["strategy_mode"])
            n = int(row["closed_trades"] or 0)
            wins = int(row["wins"] or 0)
            if n < self.min_sample:
                continue
            wr = _d(row["win_rate"])
            avg = _d(row["avg_net_return_bps"])
            vol = abs(_d(row["return_volatility_bps"]))
            mae = abs(_d(row["avg_mae_bps"]))
            wilson = wilson_lower_bound(wins, n)
            shrunk = shrink_edge(avg, n, prior_strength=self.prior_strength)
            rr = rolling_by_mode.get(mode)
            recent = _d(rr["recent_avg_bps"]) if rr and rr["recent_avg_bps"] is not None else None
            prior = _d(rr["prior_avg_bps"]) if rr and rr["prior_avg_bps"] is not None else None
            degradation = max(Decimal("0"), prior - recent) if recent is not None and prior is not None else Decimal("0")
            risk = risk_by_mode.get(mode)
            drawdown = _d(risk["max_drawdown_bps"]) if risk and risk["max_drawdown_bps"] is not None else Decimal("0")
            calibration = calibration_by_mode.get(mode)
            calibration_error = _d(calibration["calibration_error"]) if calibration and calibration["calibration_error"] is not None else None
            brier = _d(calibration["brier_score"]) if calibration and calibration["brier_score"] is not None else None

            if wilson < self.min_wilson_hit_rate or shrunk < self.min_shrunk_edge_bps:
                continue
            if degradation > self.max_recent_degradation_bps:
                continue
            if drawdown < -self.max_drawdown_bps:
                continue
            if calibration_error is not None and calibration_error > self.max_calibration_error:
                continue
            if recent is not None and recent <= Decimal("0") and n >= self.min_sample * 2:
                # Enough evidence exists to treat a negative recent window as degradation, not noise.
                continue

            stability_penalty = Decimal("1") + vol / Decimal("25") + mae / Decimal("50") + abs(drawdown) / Decimal("500")
            calibration_factor = Decimal("1")
            if calibration_error is not None:
                calibration_factor = max(Decimal("0.25"), Decimal("1") - calibration_error)
            recency_factor = Decimal("1")
            if recent is not None and prior is not None and recent < prior:
                recency_factor = Decimal("0.75")
            score = shrunk * wilson * calibration_factor * recency_factor / stability_penalty
            evidence.append(StrategyEvidence(
                mode, n, wins, wr, wilson, avg, shrunk, vol, mae, recent, prior,
                degradation, drawdown, calibration_error, brier, score,
            ))

        if not evidence:
            return StrategyChoice(
                "NO_TRADE",
                "No regime-conditioned strategy clears sample, edge, calibration, drawdown and degradation gates.",
                0, None, None, Decimal("0"), None,
            )
        evidence.sort(key=lambda x: x.score, reverse=True)
        best = evidence[0]
        sample_conf = min(Decimal("1"), Decimal(best.sample_size) / Decimal(max(self.min_sample * 4, 1)))
        edge_conf = min(Decimal("1"), max(Decimal("0"), best.shrunk_edge_bps / Decimal("10")))
        calibration_conf = Decimal("1") if best.calibration_error is None else max(Decimal("0"), Decimal("1") - best.calibration_error)
        confidence = min(
            Decimal("1"),
            sample_conf * Decimal("0.35") + best.wilson_lower * Decimal("0.30") +
            edge_conf * Decimal("0.20") + calibration_conf * Decimal("0.15"),
        )
        return StrategyChoice(
            best.strategy_mode,  # type: ignore[arg-type]
            f"Selected from calibrated, drawdown-aware VETO evidence for {primary_regime}; score={best.score:.4f}.",
            best.sample_size, best.win_rate, best.avg_net_return_bps, confidence, best,
        )
