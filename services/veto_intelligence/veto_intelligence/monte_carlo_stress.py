from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from random import Random
from statistics import mean
from typing import Iterable, Sequence


@dataclass(frozen=True)
class StressTrade:
    net_return_bps: Decimal


@dataclass(frozen=True)
class MonteCarloStressResult:
    simulations: int
    horizon_trades: int
    median_terminal_return_bps: Decimal
    p05_terminal_return_bps: Decimal
    p01_terminal_return_bps: Decimal
    median_max_drawdown_bps: Decimal
    p95_max_drawdown_bps: Decimal
    probability_of_loss: Decimal
    probability_drawdown_breach: Decimal
    stress_pass: bool
    reason: str


def _max_drawdown(path: Sequence[float]) -> float:
    peak = 0.0
    equity = 0.0
    worst = 0.0
    for r in path:
        equity += r
        peak = max(peak, equity)
        worst = min(worst, equity - peak)
    return abs(worst)


def _quantile(values: Sequence[float], q: float) -> float:
    if not values:
        return 0.0
    xs = sorted(values)
    idx = min(len(xs) - 1, max(0, int(round((len(xs) - 1) * q))))
    return xs[idx]


def run_monte_carlo_stress(
    returns_bps: Iterable[Decimal],
    *,
    simulations: int = 2000,
    horizon_trades: int = 100,
    seed: int = 17,
    block_size: int = 5,
    drawdown_limit_bps: Decimal = Decimal("1000"),
) -> MonteCarloStressResult:
    """Bootstrap realized SHADOW returns while preserving short serial dependence.

    This is intentionally a risk validator rather than an optimizer. It never creates
    a positive edge; it only asks whether observed edge survives resampling and clustered
    losing sequences. LIVE promotion should remain fail-closed when stress fails.
    """
    source = [float(x) for x in returns_bps]
    if len(source) < 100:
        return MonteCarloStressResult(
            simulations, horizon_trades, *(Decimal("0"),) * 7,
            False, "INSUFFICIENT_SAMPLE: at least 100 closed shadow outcomes required",
        )
    if simulations <= 0 or horizon_trades <= 0 or block_size <= 0:
        raise ValueError("simulations, horizon_trades and block_size must be positive")

    rng = Random(seed)
    terminals: list[float] = []
    drawdowns: list[float] = []
    loss_count = 0
    breach_count = 0
    limit = float(abs(drawdown_limit_bps))
    n = len(source)

    for _ in range(simulations):
        path: list[float] = []
        while len(path) < horizon_trades:
            start = rng.randrange(0, n)
            for j in range(block_size):
                path.append(source[(start + j) % n])
                if len(path) >= horizon_trades:
                    break
        terminal = sum(path)
        dd = _max_drawdown(path)
        terminals.append(terminal)
        drawdowns.append(dd)
        loss_count += int(terminal < 0)
        breach_count += int(dd >= limit)

    med_terminal = _quantile(terminals, 0.50)
    p05 = _quantile(terminals, 0.05)
    p01 = _quantile(terminals, 0.01)
    med_dd = _quantile(drawdowns, 0.50)
    p95_dd = _quantile(drawdowns, 0.95)
    p_loss = loss_count / simulations
    p_breach = breach_count / simulations

    passed = p05 > 0 and p_breach <= 0.10 and p_loss <= 0.20
    reason = (
        "PASS: edge survives bootstrap stress"
        if passed else
        f"FAIL: p05={p05:.2f}bps loss_prob={p_loss:.3f} drawdown_breach_prob={p_breach:.3f}"
    )
    return MonteCarloStressResult(
        simulations=simulations,
        horizon_trades=horizon_trades,
        median_terminal_return_bps=Decimal(str(med_terminal)),
        p05_terminal_return_bps=Decimal(str(p05)),
        p01_terminal_return_bps=Decimal(str(p01)),
        median_max_drawdown_bps=Decimal(str(med_dd)),
        p95_max_drawdown_bps=Decimal(str(p95_dd)),
        probability_of_loss=Decimal(str(p_loss)),
        probability_drawdown_breach=Decimal(str(p_breach)),
        stress_pass=passed,
        reason=reason,
    )
