"""E3.10 dependence-aware exploratory paired block-bootstrap diagnostics.

No automatic significance/alpha certification. The block length, statistic,
seed, sampling design and evaluation split MUST be frozen before sealed OOS.
"""
import math
import random


class DependenceError(ValueError):
    pass


def _validate(x, name):
    if not isinstance(x, (list, tuple)) or len(x) < 4:
        raise DependenceError(name + " needs >=4 observations")
    if any(not isinstance(v, (int, float)) or isinstance(v, bool)
           or not math.isfinite(v) for v in x):
        raise DependenceError(name + " contains invalid values")


def paired_moving_block_bootstrap(candidate_losses, baseline_losses, *,
                                  block_length, replications=2000, seed=0,
                                  confidence=.95):
    """Resample contiguous paired loss DIFFERENCES using circular blocks.

    Negative improvement means candidate is worse; positive means candidate
    has lower loss. Percentile interval is exploratory, not a formal p-value.
    Block-length sensitivity, stationarity and effective sample size remain
    unverified. Never tune block length using sealed holdout results.
    """
    _validate(candidate_losses, "candidate_losses")
    _validate(baseline_losses, "baseline_losses")
    n = len(candidate_losses)
    if n != len(baseline_losses):
        raise DependenceError("paired loss lengths differ")
    if type(block_length) is not int or not 2 <= block_length <= n:
        raise DependenceError("invalid block_length")
    if type(replications) is not int or not 100 <= replications <= 100000:
        raise DependenceError("invalid replications")
    if type(seed) is not int:
        raise DependenceError("seed must be integer")
    if (not isinstance(confidence, (int, float)) or isinstance(confidence, bool)
            or not math.isfinite(confidence) or not 0 < confidence < 1):
        raise DependenceError("invalid confidence")
    differences = [float(base) - float(candidate)
                   for candidate, base in zip(candidate_losses, baseline_losses)]
    if not all(math.isfinite(d) for d in differences):
        raise DependenceError("loss difference overflow")
    rng = random.Random(seed)
    estimates = []
    block_count = (n + block_length - 1) // block_length
    for _ in range(replications):
        selected = []
        for _ in range(block_count):
            start = rng.randrange(n)
            selected.extend(differences[(start + k) % n]
                            for k in range(block_length))
        estimates.append(math.fsum(selected[:n]) / n)
    estimates.sort()
    tail = (1 - confidence) / 2
    low = estimates[max(0, math.floor(tail * replications))]
    high = estimates[min(replications - 1, math.ceil((1 - tail) * replications) - 1)]
    return {
        "method": "PAIRED_CIRCULAR_MOVING_BLOCK_BOOTSTRAP_PERCENTILE",
        "n": n, "block_length": block_length,
        "replications": replications, "seed": seed,
        "confidence": confidence,
        "observed_mean_loss_improvement": math.fsum(differences) / n,
        "exploratory_interval": [low, high],
        "lower_is_better_for_losses": True,
        "stationarity_verified": False,
        "block_length_sensitivity_verified": False,
        "independent_oos_verified": False,
        "scientific_discovery": False,
        "status": "EXPLORATORY_ONLY",
    }
