"""Post-cost panel diagnostics. CSCV is retrospective and never chooses a forward trade."""

from itertools import combinations, product
from math import e, isfinite, prod, sqrt
from statistics import NormalDist

import numpy as np
from pydantic import Field, model_validator

from .exchange import Strict

NORMAL = NormalDist()
SAMPLE_DDOF = 1


class Sample(Strict):
    decision_ms: int = Field(gt=0)
    features_available_ms: int = Field(gt=0)
    label_available_ms: int = Field(gt=0)
    net_returns: list[float] = Field(min_length=2, max_length=512)

    @model_validator(mode="after")
    def timing(self):
        if not self.features_available_ms <= self.decision_ms < self.label_available_ms:
            raise ValueError("invalid feature or outcome time")
        if any(not -1 <= r <= 100 for r in self.net_returns):
            raise ValueError("returns must be fractions")
        return self


class Experiment(Strict):
    as_of_ms: int = Field(gt=0)
    dataset_id: str = Field(min_length=1, max_length=128)
    axes: dict[str, list[float]]
    samples: list[Sample] = Field(min_length=16, max_length=10000)
    train: int = Field(ge=8)
    test: int = Field(ge=4)
    embargo_ms: int = Field(ge=0)
    blocks: int = Field(ge=4, le=10)
    independent_trials: int = Field(ge=2, le=512)
    initial_choice: int | None = Field(default=None, ge=0)
    threshold: float = Field(default=0.9, gt=0, le=1)

    @model_validator(mode="after")
    def shape(self):
        if len(self.axes) not in (2, 3) or self.blocks % 2:
            raise ValueError("two or three axes and even blocks required")
        # Each return column already has a coordinate. Never reorder axes without its data.
        if list(self.axes) != sorted(self.axes):
            raise ValueError("axis names must be in lexicographic order")
        for name, axis in self.axes.items():
            if not name or len(axis) < 2 or axis != sorted(set(axis)):
                raise ValueError("axes must be named, unique, increasing")
        size = prod(map(len, self.axes.values()))
        if self.initial_choice is not None and self.initial_choice >= size:
            raise ValueError("initial choice outside grid")
        if self.independent_trials > size or size * len(self.samples) > 500000:
            raise ValueError("trial count or panel size")
        if any(len(s.net_returns) != size for s in self.samples):
            raise ValueError("incomplete surface")
        if any(a.decision_ms >= b.decision_ms for a, b in zip(self.samples, self.samples[1:])):
            raise ValueError("nonmonotone decisions")
        return self


def _sample_sd(columns):
    sd = np.std(columns, axis=0, ddof=SAMPLE_DDOF)
    if np.any(sd <= 1e-14):
        raise ValueError("undefined Sharpe: degenerate sample")
    return sd


def sharpe(columns):
    return np.mean(columns, axis=0) / _sample_sd(columns)


def psr(series, benchmark=0.0):
    x = np.asarray(series, dtype=float)
    if x.ndim != 1 or len(x) < 4 or not np.isfinite(x).all() or not np.isfinite(benchmark):
        raise ValueError("invalid sample")
    mean, sd = x.mean(), _sample_sd(x)
    sr = float(mean / sd)
    z = (x - mean) / sd
    skew = float(np.mean(z**3))
    kurt = float(np.mean(z**4))
    variance = 1 - skew * sr + (kurt - 1) * sr**2 / 4
    if variance <= 0:
        raise ValueError("degenerate PSR")
    return NORMAL.cdf((sr - benchmark) * sqrt((len(x) - 1) / variance))


def expected_max(trial_sharpes, n):
    gamma = 0.5772156649015329
    spread = float(np.std(trial_sharpes, ddof=SAMPLE_DDOF))
    return spread * ((1 - gamma) * NORMAL.inv_cdf(1 - 1 / n) + gamma * NORMAL.inv_cdf(1 - 1 / (n * e)))


def pbo(panel, blocks):
    if blocks % 2 or len(panel) % blocks or len(panel) < 2 * blocks or panel.shape[1] < 2:
        raise ValueError("CSCV requires equal contiguous blocks and multiple trials")
    chunks = np.split(panel, blocks)
    bad = []
    for subset in combinations(range(blocks), blocks // 2):
        train = sharpe(np.vstack([chunks[i] for i in subset]))
        test = sharpe(np.vstack([c for i, c in enumerate(chunks) if i not in subset]))
        # Average over tied training winners and use test mid-ranks.
        losses = []
        for winner in np.flatnonzero(train == train.max()):
            rank = (test < test[winner]).sum() + ((test == test[winner]).sum() + 1) / 2
            losses.append(rank / (len(test) + 1) <= 0.5)
        bad.append(float(np.mean(losses)))
    return float(np.mean(bad))


def find_stability(scores, axes, threshold):
    shape = tuple(map(len, axes.values()))
    array = np.asarray(scores).reshape(shape)
    peak = float(array.max())
    eligible = set(map(tuple, np.argwhere(array >= peak * threshold).tolist())) if peak > 0 else set()
    components = []
    while eligible:
        seed = min(eligible)
        stack = [seed]
        eligible.remove(seed)
        group = []
        while stack:
            point = stack.pop()
            group.append(point)
            for axis, delta in product(range(len(shape)), (-1, 1)):
                neighbor = list(point)
                neighbor[axis] += delta
                key = tuple(neighbor)
                if key in eligible:
                    eligible.remove(key)
                    stack.append(key)
        if len(group) >= 3 and all(len({p[d] for p in group}) >= 2 for d in range(len(shape))):
            components.append(sorted(group))
    winner = max(components, key=lambda g: (len(g), sum(array[p] for p in g)), default=[])
    center = None
    if winner:
        mean = np.mean(winner, axis=0)
        center = min(winner, key=lambda p: (sum((mean - p) ** 2), -array[p], p))

    def params(p):
        return {name: values[i] for (name, values), i in zip(axes.items(), p, strict=True)}

    return {
        "peak": peak,
        "plateau": [params(p) for p in winner],
        "center": params(center) if center else None,
        "cells": [{"parameters": params(k), "score": float(array[k])} for k in np.ndindex(shape)],
    }


def walk_forward(rows, train, test, embargo_ms):
    """Rolling left-only purged CV. No future training even outside the embargo."""
    for start in range(train, len(rows) - test + 1, test):
        boundary = rows[start].decision_ms - embargo_ms
        indices = [i for i in range(start - train, start) if rows[i].label_available_ms < boundary]
        if len(indices) < 4:
            raise ValueError("insufficient training data after purge")
        yield indices, list(range(start, start + test))


def count_overlapping_outcomes(rows: list[Sample]) -> int:
    """Count decisions made while at least one earlier outcome was still unknown."""
    max_available_ms = 0
    overlaps = 0
    for row in rows:
        if row.decision_ms < max_available_ms:
            overlaps += 1
        max_available_ms = max(max_available_ms, row.label_available_ms)
    return overlaps


def _equity_curve(rows, selected):
    """Unit initial equity. Plot each result only at its actual label availability."""
    equity = 1.0
    curve = []
    for row, value in zip(rows, selected, strict=True):
        equity *= 1 + float(value)
        if not isfinite(equity):
            raise ValueError("equity outside representable range")
        curve.append({"available_ms": row.label_available_ms, "equity": equity})
    return curve


def block_sign_test(differences):
    """Exact one-sided paired test under sign symmetry of independent block totals.

    Flipping a subset beats or ties the observed total iff the subset sum is <= 0.
    Enumerate the two halves separately to bound memory and include all ties.
    """
    x = np.asarray(differences, dtype=float)
    if x.ndim != 1 or not np.isfinite(x).all():
        raise ValueError("invalid paired sample")
    count = min(16, len(x) // 4)
    if count < 8:
        return None
    totals = [float(np.sum(block)) for block in np.array_split(x, count)]

    def sums(values):
        a = np.zeros(1)
        for value in values:
            a = np.concatenate((a, a + value))
        return a

    left = sums(totals[: count // 2])
    right = np.sort(sums(totals[count // 2 :]))
    tolerance = 32 * np.finfo(float).eps * sum(map(abs, totals))
    extreme = np.searchsorted(right, tolerance - left, side="right").sum()
    return float(extreme / (1 << count))


def plateau_choice(training, axes, threshold, incumbent, look):
    """One decision on purged, mature labels only. Never consult the OOS surface."""
    coords = list(product(*axes.values()))
    if look < 1 or not 0 <= incumbent < len(coords):
        raise ValueError("invalid selection state")
    scores = sharpe(training)
    surface = find_stability(scores, axes, threshold)
    members = [coords.index(tuple(p[k] for k in axes)) for p in surface["plateau"]]
    center = surface["center"]
    proposed = coords.index(tuple(center[k] for k in axes)) if center else None
    size = len(coords)
    alpha = 0.05 / (size * (size - 1) * look * (look + 1))
    p = None
    improvement = None
    choice = incumbent
    if proposed is None:
        reason = "NO_TRAIN_PLATEAU"
    elif incumbent in members:
        reason = "INSIDE_PLATEAU"
    elif scores[proposed] <= scores[incumbent]:
        reason = "NO_SHARPE_GAIN"
    else:
        diff = training[:, proposed] - training[:, incumbent]
        improvement = float(diff.mean())
        p = block_sign_test(diff)
        if p is None:
            reason = "INSUFFICIENT_BLOCKS"
        elif improvement <= 0 or p > alpha:
            reason = "NOT_SIGNIFICANT"
        else:
            reason = "SWITCH_TO_CENTROID"
            choice = proposed
    return {
        "choice": choice,
        "selection": {
            "incumbent": incumbent,
            "center": proposed,
            "plateau": members,
            "reason": reason,
            "mean_gain": improvement,
            "p_value": p,
            "alpha": alpha,
            "blocks": min(16, len(training) // 4),
            "train_scores": scores.tolist(),
        },
    }


def preference(fixed_pct, selected_pct):
    if not isfinite(fixed_pct) or not isfinite(selected_pct):
        raise ValueError("invalid preference inputs")
    return "STATIC_PREFERRED" if selected_pct <= fixed_pct + 1e-10 else "PLATEAU_HYSTERESIS"


def evaluate(spec: Experiment, *, reproduce_1085=False):
    # A delayed label stops the entire prefix. Never compress time across holes.
    rows = []
    for row in spec.samples:
        if row.label_available_ms > spec.as_of_ms:
            break
        rows.append(row)
    matrix = np.array([r.net_returns for r in rows])
    splits = []
    selected = []
    oos = []
    initial = spec.initial_choice
    if initial is None:
        initial = int(
            np.ravel_multi_index(
                tuple((len(v) - 1) // 2 for v in spec.axes.values()), tuple(map(len, spec.axes.values()))
            )
        )
    choice = initial
    for train, test in walk_forward(rows, spec.train, spec.test, spec.embargo_ms):
        if reproduce_1085:
            # Offline replay for the immutable historical attribution in PR 1086 only.
            decision = {"choice": int(np.argmax(sharpe(matrix[train])))}
        else:
            decision = plateau_choice(matrix[train], spec.axes, spec.threshold, choice, len(splits) + 1)
        choice = decision["choice"]
        selected.extend(matrix[test, choice])
        oos.extend(matrix[test])
        splits.append(
            {
                "train_start": train[0],
                "train_end": train[-1],
                "train_count": len(train),
                "purged": spec.train - len(train),
                "last_label_ms": max(rows[i].label_available_ms for i in train),
                "test_start": test[0],
                "test_end": test[-1],
                **decision,
                "mean_net": float(matrix[test, choice].mean()),
            }
        )
    if len(splits) < 2:
        raise ValueError("need two complete forward folds")
    panel = np.array(oos)
    scores = sharpe(panel)
    surface = find_stability(scores, spec.axes, spec.threshold)
    benchmark = expected_max(scores, spec.independent_trials)
    probability = psr(selected)
    deflated = psr(selected, benchmark)
    overfit = pbo(panel, spec.blocks)
    reasons = []
    if np.mean(selected) <= 0:
        reasons.append("NONPOSITIVE_NET")
    if overfit >= 0.5:
        reasons.append("HIGH_PBO")
    reject = bool(reasons)
    if len(selected) < 100:
        reasons.append("SHORT_SAMPLE")
    if deflated < 0.95:
        reasons.append("LOW_DSR")
    if not surface["plateau"]:
        reasons.append("NO_PLATEAU")
    if np.std(scores) < 1e-12:
        reasons.append("NO_TRIAL_DISPERSION")
    if np.linalg.matrix_rank(panel - panel.mean(axis=0)) < spec.independent_trials:
        reasons.append("TRIAL_COUNT_EXCEEDS_RANK")
    overlaps = count_overlapping_outcomes(rows)
    if overlaps:
        reasons.append("OVERLAPPING_OUTCOMES")
    comparison = {}
    if not reproduce_1085:
        comparison = {"selector": "PLATEAU_HYSTERESIS", "initial_choice": initial, "mode": "UNAVAILABLE"}
        if not overlaps:
            fixed = float((np.prod(1 + panel[:, initial]) - 1) * 100)
            adaptive = float((np.prod(1 + np.asarray(selected)) - 1) * 100)
            comparison.update(
                mode=preference(fixed, adaptive),
                fixed_oos_pct=fixed,
                selected_oos_pct=adaptive,
                mode_basis="CONTINUOUS_DIAGNOSTIC",
            )
    return {
        **comparison,
        "dataset_id": spec.dataset_id,
        "as_of_ms": spec.as_of_ms,
        "folds": splits,
        "oos_count": len(selected),
        "overlapping_decisions": overlaps,
        "oos_curve": None
        if overlaps
        else _equity_curve(rows[spec.train : spec.train + len(selected)], selected),
        "oos_sharpe": float(sharpe(np.array(selected))),
        "psr": probability,
        "dsr": deflated,
        "dsr_benchmark": benchmark,
        "pbo": overfit,
        "surface": surface,
        "challenger": "REJECT" if reject else "REVISE" if reasons else "PASS",
        "reasons": reasons,
        "policy": "research-v3" if reproduce_1085 else "research-v3-plateau-v1",
        "execution_authorized": False,
    }
