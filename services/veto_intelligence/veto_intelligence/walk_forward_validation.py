from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from typing import Iterable, Literal, Sequence

Role = Literal["CHAMPION", "CHALLENGER", "REJECTED", "INSUFFICIENT"]


@dataclass(frozen=True)
class TradeOutcome:
    net_return_bps: Decimal
    won: bool


@dataclass(frozen=True)
class WindowStats:
    n: int
    wins: int
    win_rate: Decimal
    mean_bps: Decimal
    std_bps: Decimal
    sharpe_like: Decimal
    max_drawdown_bps: Decimal


@dataclass(frozen=True)
class WalkForwardResult:
    role: Role
    train: WindowStats
    evaluation: WindowStats
    stability_ratio: Decimal
    reason: str


def _stats(rows: Sequence[TradeOutcome]) -> WindowStats:
    n = len(rows)
    if n == 0:
        return WindowStats(0, 0, Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"))
    wins = sum(1 for r in rows if r.won)
    mean = sum((r.net_return_bps for r in rows), Decimal("0")) / Decimal(n)
    if n > 1:
        variance = sum(((r.net_return_bps - mean) ** 2 for r in rows), Decimal("0")) / Decimal(n - 1)
        std = Decimal(str(sqrt(float(max(Decimal("0"), variance)))))
    else:
        std = Decimal("0")
    sharpe_like = mean / std if std > 0 else (Decimal("999") if mean > 0 else Decimal("0"))
    equity = Decimal("0")
    peak = Decimal("0")
    max_dd = Decimal("0")
    for row in rows:
        equity += row.net_return_bps
        peak = max(peak, equity)
        max_dd = max(max_dd, peak - equity)
    return WindowStats(n, wins, Decimal(wins) / Decimal(n), mean, std, sharpe_like, max_dd)


def evaluate_walk_forward(
    outcomes: Sequence[TradeOutcome],
    *,
    train_size: int = 300,
    eval_size: int = 100,
    min_eval_mean_bps: Decimal = Decimal("1"),
    min_eval_win_rate: Decimal = Decimal("0.50"),
    min_stability_ratio: Decimal = Decimal("0.35"),
    max_eval_drawdown_bps: Decimal = Decimal("150"),
) -> WalkForwardResult:
    """Evaluate strictly chronological train -> out-of-sample evaluation windows.

    The evaluation segment is never used to define the training statistics. A strategy
    can become a CHALLENGER only if it remains positive out of sample; CHAMPION status
    requires stronger stability. This function is deliberately conservative and never
    increases live risk by itself.
    """
    required = max(1, train_size) + max(1, eval_size)
    if len(outcomes) < required:
        empty = _stats(())
        return WalkForwardResult("INSUFFICIENT", empty, empty, Decimal("0"), "Not enough chronological outcomes for independent train/evaluation windows.")
    train_rows = outcomes[-required:-eval_size]
    eval_rows = outcomes[-eval_size:]
    train = _stats(train_rows)
    evaluation = _stats(eval_rows)
    if train.mean_bps <= 0:
        return WalkForwardResult("REJECTED", train, evaluation, Decimal("0"), "Training edge is non-positive.")
    stability = evaluation.mean_bps / train.mean_bps if train.mean_bps > 0 else Decimal("0")
    if evaluation.mean_bps < min_eval_mean_bps:
        return WalkForwardResult("REJECTED", train, evaluation, stability, "Out-of-sample mean edge is below threshold.")
    if evaluation.win_rate < min_eval_win_rate:
        return WalkForwardResult("REJECTED", train, evaluation, stability, "Out-of-sample hit rate is below threshold.")
    if evaluation.max_drawdown_bps > max_eval_drawdown_bps:
        return WalkForwardResult("REJECTED", train, evaluation, stability, "Out-of-sample drawdown exceeds threshold.")
    if stability < min_stability_ratio:
        return WalkForwardResult("REJECTED", train, evaluation, stability, "Out-of-sample edge is not stable relative to training edge.")
    if stability >= Decimal("0.70") and evaluation.sharpe_like > 0 and evaluation.win_rate >= Decimal("0.53"):
        return WalkForwardResult("CHAMPION", train, evaluation, stability, "Independent evaluation confirms stable positive edge.")
    return WalkForwardResult("CHALLENGER", train, evaluation, stability, "Independent evaluation is positive but evidence remains challenger-grade.")


def controlled_exploration_rate(*, role: Role, environment: str) -> Decimal:
    """Exploration is allowed only in PAPER/SHADOW and is capped aggressively."""
    env = environment.upper()
    if env not in {"PAPER", "SHADOW"}:
        return Decimal("0")
    if role == "CHAMPION":
        return Decimal("0.02")
    if role == "CHALLENGER":
        return Decimal("0.10")
    if role == "INSUFFICIENT":
        return Decimal("0.05")
    return Decimal("0")
