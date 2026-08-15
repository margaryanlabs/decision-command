from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal, Sequence

PolicyAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class PolicyCandidate:
    name: str
    min_regime_confidence: Decimal
    size_multiplier: Decimal
    stop_scale: Decimal
    target_scale: Decimal
    allow_scalp: bool = True
    allow_intraday: bool = True


@dataclass(frozen=True)
class PolicyEpisode:
    observed_at_index: int
    strategy_mode: str
    regime_confidence: Decimal
    actual_net_return_bps: Decimal
    no_trade_return_bps: Decimal
    half_size_return_bps: Decimal
    tighter_stop_return_bps: Decimal | None = None
    wider_target_return_bps: Decimal | None = None


@dataclass(frozen=True)
class PolicyEvaluation:
    candidate: PolicyCandidate
    train_n: int
    eval_n: int
    train_mean_bps: Decimal
    eval_mean_bps: Decimal
    eval_win_rate: Decimal
    eval_drawdown_bps: Decimal
    stability_ratio: Decimal
    action: PolicyAction
    reason: str


def _max_drawdown(returns: Sequence[Decimal]) -> Decimal:
    equity = Decimal("0")
    peak = Decimal("0")
    worst = Decimal("0")
    for r in returns:
        equity += r
        peak = max(peak, equity)
        worst = min(worst, equity - peak)
    return worst


def _episode_return(candidate: PolicyCandidate, ep: PolicyEpisode) -> Decimal:
    if ep.regime_confidence < candidate.min_regime_confidence:
        return ep.no_trade_return_bps
    if ep.strategy_mode == "SCALP" and not candidate.allow_scalp:
        return ep.no_trade_return_bps
    if ep.strategy_mode == "INTRADAY" and not candidate.allow_intraday:
        return ep.no_trade_return_bps

    # Counterfactual alternatives were computed strictly after the original decision.
    # Policy selection here never receives future-path features as inputs.
    if candidate.size_multiplier <= Decimal("0.55"):
        base = ep.half_size_return_bps
    else:
        base = ep.actual_net_return_bps

    if candidate.stop_scale < Decimal("1") and ep.tighter_stop_return_bps is not None:
        base = ep.tighter_stop_return_bps * min(Decimal("1"), candidate.size_multiplier)
    elif candidate.target_scale > Decimal("1") and ep.wider_target_return_bps is not None:
        base = ep.wider_target_return_bps * min(Decimal("1"), candidate.size_multiplier)
    return base


def evaluate_policy_candidate(
    candidate: PolicyCandidate,
    episodes: Sequence[PolicyEpisode],
    *,
    train_n: int = 300,
    eval_n: int = 100,
    min_eval_mean_bps: Decimal = Decimal("0.5"),
    max_eval_drawdown_bps: Decimal = Decimal("-250"),
    min_stability_ratio: Decimal = Decimal("0.40"),
) -> PolicyEvaluation:
    if len(episodes) < train_n + eval_n:
        return PolicyEvaluation(candidate, min(len(episodes), train_n), max(0, len(episodes)-train_n), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), "NO_TRADE", "insufficient chronological holdout evidence")
    ordered = sorted(episodes, key=lambda x: x.observed_at_index)
    train = ordered[:train_n]
    holdout = ordered[train_n:train_n+eval_n]
    train_returns = [_episode_return(candidate, x) for x in train]
    eval_returns = [_episode_return(candidate, x) for x in holdout]
    train_mean = sum(train_returns, Decimal("0")) / Decimal(len(train_returns))
    eval_mean = sum(eval_returns, Decimal("0")) / Decimal(len(eval_returns))
    wins = sum(1 for r in eval_returns if r > 0)
    win_rate = Decimal(wins) / Decimal(len(eval_returns))
    drawdown = _max_drawdown(eval_returns)
    stability = Decimal("0") if train_mean <= 0 else max(Decimal("0"), eval_mean / train_mean)

    if eval_mean <= 0 or drawdown < max_eval_drawdown_bps:
        return PolicyEvaluation(candidate, train_n, eval_n, train_mean, eval_mean, win_rate, drawdown, stability, "NO_TRADE", "policy failed independent holdout")
    if eval_mean < min_eval_mean_bps or stability < min_stability_ratio:
        return PolicyEvaluation(candidate, train_n, eval_n, train_mean, eval_mean, win_rate, drawdown, stability, "REDUCE", "policy is positive but not stable enough for full shadow allocation")
    return PolicyEvaluation(candidate, train_n, eval_n, train_mean, eval_mean, win_rate, drawdown, stability, "ALLOW", "policy cleared chronological holdout thresholds")


def select_shadow_policy(candidates: Iterable[PolicyCandidate], episodes: Sequence[PolicyEpisode]) -> PolicyEvaluation | None:
    evaluations = [evaluate_policy_candidate(c, episodes) for c in candidates]
    eligible = [e for e in evaluations if e.action in {"ALLOW", "REDUCE"}]
    if not eligible:
        return None
    # Conservative ranking: holdout first, then stability, never training fit alone.
    eligible.sort(key=lambda e: (e.action == "ALLOW", e.eval_mean_bps, e.stability_ratio, e.eval_win_rate), reverse=True)
    return eligible[0]
