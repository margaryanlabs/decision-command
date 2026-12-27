"""Deterministic, stateful proposals. All weights are fractions of equity per leg."""

from dataclasses import dataclass, field
from math import fsum
from statistics import median

import numpy as np

from ..exchange import HOUR
from .panel import CARRY, Frame

S1 = "PM_LONG_ONLY"
S2 = "D02B_ENSEMBLE_50_50"
PM = 1.08


@dataclass(frozen=True)
class Proposal:
    strategy: str
    weights: dict[str, float]
    gross_limit: float
    unavailable: str | None = None
    execution_authorized: bool = field(default=False, init=False)


def rank_book(scores, previous, scale):
    if len(scores) < 24:
        return None
    ranked = sorted(scores, key=lambda s: (scores[s], s))

    def side(order, sign):
        held = [s for s in order[:12] if previous.get(s, 0) * sign > 0]
        chosen = (held + [s for s in order if s not in held])[:6]
        return {s: sign * 0.5 * scale / 6 for s in chosen}

    return side(ranked[::-1], 1) | side(ranked, -1)


def balance(weights, frame, equity, limit):
    # Reproduce D06 pre-deadband sizing. Independent post-filter limits use actual volume.
    clipped = {}
    for s, w in weights.items():
        cap = min(0.12, 0.02 * max(frame.hour.quotes[s].volume, 10_000) / equity)
        bounded = max(-cap, min(w, cap))
        if abs(bounded) > 1e-6:
            clipped[s] = bounded
    longs = fsum(w for w in clipped.values() if w > 0)
    shorts = fsum(-w for w in clipped.values() if w < 0)
    if min(longs, shorts) <= 1e-6:
        return {}
    side = min(longs, shorts, limit / 2)
    return {s: w * side / (longs if w > 0 else shorts) for s, w in clipped.items()}


@dataclass
class Active:
    rebal_deadband: float = 0.030
    enable_rv_q75_gate: bool = False
    dvol_target: float = 55.0
    books: dict = field(default_factory=dict, init=False)
    history: list = field(default_factory=list, init=False)
    gate: float = field(default=1.0, init=False)

    def __post_init__(self):
        if (
            not 0 <= self.rebal_deadband < 1
            or not 10 < self.dvol_target < 200
            or type(self.enable_rv_q75_gate) is not bool
        ):
            raise ValueError("invalid active settings")

    def propose(self, f: Frame, i: int, equity: float, old: dict, halted: bool):
        h = f.hour
        if halted:
            return Proposal(S2, {}, 1.0)
        if h.btc_dvol is None or h.eth_dvol is None:
            return Proposal(S2, {}, 1.0, "MISSING_DVOL")
        vt = min(1.35, max(0.45, 2 * self.dvol_target / (h.btc_dvol + h.eth_dvol)))
        for period, coefficient, scale in ((48, 80, 1.0), (96, 150, vt)):
            if i % period:
                continue
            scores = {
                s: -(x.r48 if period == 48 else x.r168) / max(x.rv / 100, 0.25) - coefficient * x.fund72
                for s, x in f.inputs.items()
                if h.quotes[s].volume > 150000
            }
            chosen = rank_book(scores, self.books.get(period, {}), scale)
            if chosen is None:
                self.books.pop(period, None)
                return Proposal(S2, {}, 1.0, "TOO_FEW_LIQUID_NAMES")
            self.books[period] = chosen
        if i % 48 == 0:
            values = [x.rv for x in f.inputs.values() if x.rv > 0]
            if not values:
                return Proposal(S2, {}, 1.0, "MISSING_RV")
            rv = median(values)
            reduce = (
                self.enable_rv_q75_gate and len(self.history) >= 30 and rv > np.quantile(self.history, 0.75)
            )
            self.gate = 0.5 if reduce else 1.0
            self.history.append(rv)
        if len(self.books) != 2:
            return Proposal(S2, {}, 1.0, "MISSING_REBALANCE")
        a, b = self.books[48], self.books[96]
        raw = {s: 0.5 * self.gate * (a.get(s, 0) + b.get(s, 0)) for s in sorted(a.keys() | b.keys())}
        safe = balance(raw, f, equity, max(1.0, vt))
        weights = {}
        for s in sorted(old.keys() | safe.keys()):
            was, target = old.get(s, 0), safe.get(s, 0)
            w = target if abs(target - was) >= self.rebal_deadband else was
            if abs(w) > 1e-6:
                weights[s] = w
        return Proposal(S2, weights, max(1.0, vt))


@dataclass
class Carry:
    entry_bps: float = 1.2
    min_hold_hours: int = 240
    entered: dict = field(default_factory=dict, init=False)
    basis: dict = field(default_factory=dict, init=False)
    cooldown: dict = field(default_factory=dict, init=False)

    def __post_init__(self):
        if not 0 < self.entry_bps <= 100 or not 1 <= self.min_hold_hours <= 8760:
            raise ValueError("invalid carry settings")

    def sync(self, f: Frame, previous: Frame | None, old: dict):
        for s in self.entered.keys() - old.keys():
            self.entered.pop(s)
            self.basis.pop(s)
        for s in old:
            if s not in self.entered:
                self.entered[s] = f.hour.end
                self.basis[s] = 0.0
            elif previous:
                q, p = f.hour.quotes[s], previous.hour.quotes[s]
                self.basis[s] += q.spot / p.spot - q.close / p.close

    def propose(self, f: Frame, previous: Frame | None, equity: float, old: dict, halted: bool):
        self.sync(f, previous, old)
        h = f.hour
        if halted:
            return Proposal(S1, {}, 1.0)
        keep = set(old)
        for s in old:
            rate = f.inputs[s].carry_bps
            emergency = self.basis[s] <= -0.03 or rate <= -2.0
            if emergency or (h.end - self.entered[s] >= self.min_hold_hours * HOUR and rate <= -0.2):
                keep.remove(s)
                if emergency:
                    self.cooldown[s] = h.available + 24 * HOUR
        ranking = {}
        for s in CARRY:
            if s in old or h.available < self.cooldown.get(s, 0):
                continue
            q, x = h.quotes[s], f.inputs[s]
            basis = (q.close - q.spot) / q.spot * 10000
            if x.avg_volume >= 50000 and x.carry_bps >= self.entry_bps and basis >= -5:
                ranking[s] = x.carry_bps + 0.15 * basis
        names = sorted(keep | set(sorted(ranking, key=ranking.get, reverse=True)[: 6 - len(keep)]))
        if not names:
            return Proposal(S1, {}, 1.0)
        if set(names) == set(old):
            return Proposal(S1, old.copy(), 1.0)
        cap = min(0.35, 1 / len(names)) / PM
        target = {s: min(cap, 0.02 * f.inputs[s].avg_volume / equity) for s in names}
        projected = {
            s: old[s] if s in old and abs(target[s] - old[s]) * PM < 0.05 else target[s] for s in names
        }
        return Proposal(S1, target if fsum(projected.values()) * PM > 1 - 1e-6 else projected, 1.0)
