"""E3.11 frozen baseline benchmarking and explicit falsification reporting.

Scores supplied OOS predictions only; this module never trains, selects,
or tunes models and cannot establish that a holdout was genuinely sealed.
"""
import math

from research.financial_frontier_lab.e3_dependence_bootstrap import (
    paired_moving_block_bootstrap,
)


class BenchmarkError(ValueError):
    pass


def _probabilities(values, name):
    if not isinstance(values, (list, tuple)) or not values:
        raise BenchmarkError(name + " must be nonempty")
    if any(not isinstance(x, (int, float)) or isinstance(x, bool)
           or not math.isfinite(x) or not 0 <= x <= 1 for x in values):
        raise BenchmarkError(name + " must contain finite probabilities")


def compare_frozen_predictions(events, candidate, baseline, *,
                               block_length, replications=2000, seed=0):
    """Compare paired Brier losses with predeclared bootstrap settings.

    Falsification is a descriptive rule, not proof of absence of a signal:
    if observed candidate loss is not strictly better, mark NOT_SUPPORTED.
    If better, status remains UNCONFIRMED pending independent replication.
    """
    if not isinstance(events, (list, tuple)) or not events:
        raise BenchmarkError("events required")
    if any(type(event) is not int or event not in (0, 1) for event in events):
        raise BenchmarkError("events must be binary integers")
    _probabilities(candidate, "candidate")
    _probabilities(baseline, "baseline")
    if len(events) != len(candidate) or len(events) != len(baseline):
        raise BenchmarkError("paired lengths must match")
    candidate_losses = [(p - event) ** 2 for p, event in zip(candidate, events)]
    baseline_losses = [(p - event) ** 2 for p, event in zip(baseline, events)]
    n = len(events)
    candidate_brier = math.fsum(candidate_losses) / n
    baseline_brier = math.fsum(baseline_losses) / n
    bootstrap = paired_moving_block_bootstrap(
        candidate_losses, baseline_losses, block_length=block_length,
        replications=replications, seed=seed)
    return {
        "metric": "BRIER_LOSS_LOWER_IS_BETTER",
        "n": n,
        "candidate_brier": candidate_brier,
        "baseline_brier": baseline_brier,
        "loss_improvement": baseline_brier - candidate_brier,
        "falsification_status": (
            "NOT_SUPPORTED_VS_BASELINE" if candidate_brier >= baseline_brier
            else "BETTER_DESCRIPTIVELY_NOT_CONFIRMED"
        ),
        "bootstrap": bootstrap,
        "holdout_seal_verified": False,
        "baseline_pre_registration_verified": False,
        "independent_replication_verified": False,
        "scientific_discovery": False,
    }


def constant_base_rate_baseline(training_events, n_test):
    """Freeze a base-rate forecast using TRAINING labels only."""
    if not isinstance(training_events, (list, tuple)) or not training_events:
        raise BenchmarkError("training labels required")
    if any(type(x) is not int or x not in (0, 1) for x in training_events):
        raise BenchmarkError("training labels must be binary")
    if type(n_test) is not int or n_test < 1:
        raise BenchmarkError("invalid test length")
    rate = math.fsum(training_events) / len(training_events)
    return [rate] * n_test
