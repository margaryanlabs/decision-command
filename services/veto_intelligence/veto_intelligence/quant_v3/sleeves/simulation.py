"""Hourly self-financing shadow ledger. No order client, no exchange keys."""

from collections import Counter
from dataclasses import dataclass, field
from math import isfinite, sqrt

import numpy as np

from ...hierarchical_kill_switch import KillSwitchState
from ..exchange import HOUR
from ..risk import SentinelVerdict
from .panel import Frame
from .sentinel import reduce_only, review
from .signals import PM, S1, S2, Active, Carry

INITIAL = 100_000.0
SIZING_REASONS = frozenset({"LIQUIDITY", "CONCENTRATION", "NET", "GROSS", "ONE_SIDED"})


@dataclass(frozen=True)
class Costs:
    name: str
    perp_bps: float
    spot_bps: float
    slip_bps: float

    def __post_init__(self):
        if not self.name or not all(0 <= v <= 100 for v in (self.perp_bps, self.spot_bps, self.slip_bps)):
            raise ValueError("invalid costs")


MAKER = Costs("maker", 2.0, 5.0, 1.0)
TAKER = Costs("taker", 5.0, 10.0, 2.0)


@dataclass
class Ledger:
    equity: float = INITIAL
    peak: float = INITIAL
    price_pnl: float = 0.0
    funding: float = 0.0
    fees: float = 0.0
    slippage: float = 0.0
    turnover: float = 0.0
    orders: int = 0
    legs: dict = field(default_factory=dict)
    targets: dict = field(default_factory=dict)

    def mark(self, old: Frame, new: Frame):
        for s, (perp, spot) in self.legs.items():
            q, p = new.hour.quotes[s], old.hour.quotes[s]
            price = perp * (q.close - p.close)
            if spot:
                price += spot * (q.spot - p.spot)
            payment = -perp * q.settlement.mark * q.settlement.rate if q.settlement else 0.0
            self.price_pnl += price
            self.funding += payment
            self.equity += price + payment
        self.peak = max(self.peak, self.equity)

    def requires_resize(self, targets, frame, s1, gross_limit):
        """Inspect held units *at decision time* after applying the deadband."""
        projected = {}
        for s, w in targets.items():
            projected[s] = w
            if w != self.targets.get(s):
                continue
            q = frame.hour.quotes[s]
            perp, spot = self.legs[s]
            pv = perp * q.close
            if s1:
                sv = spot * q.spot
                if abs(sv + pv) > 0.015 * max(sv, abs(pv)):
                    return True
                projected[s] = max(sv, abs(pv)) / self.equity
            else:
                projected[s] = pv / self.equity
            volume = frame.inputs[s].avg_volume if s1 else q.volume
            if abs(projected[s]) * self.equity > 0.02 * volume:
                return True
        if s1:
            return sum(projected.values()) * PM > 1 or any(w * PM > 0.35 for w in projected.values())
        return (
            abs(sum(projected.values())) > 0.05
            or sum(map(abs, projected.values())) > gross_limit
            or any(abs(w) > 0.12 for w in projected.values())
        )

    def fill(
        self,
        targets: dict,
        s1: bool,
        decision: Frame,
        fill: Frame,
        cost: Costs,
        *,
        budget,
        resize,
        reducing=False,
    ):
        """Next close proxy. Only explicit trades change units, including protection resizes."""
        before = self.equity
        for s in sorted(self.legs.keys() | targets.keys()):
            q = fill.hour.quotes[s]
            perp, spot = self.legs.get(s, (0.0, 0.0))
            pv, sv = perp * q.close, spot * (q.spot or 0)
            w = targets.get(s, 0.0)
            if w == self.targets.get(s, 0.0) and not resize:
                continue
            perp_value = budget * w * (-1 if s1 else 1)
            if reducing and w:
                # A move between the signal and fill cannot turn a reduction into a buy.
                if pv * perp_value <= 0:
                    raise ValueError("risk-off reversal")
                if abs(perp_value) > abs(pv):
                    perp_value = pv
            spot_value = budget * w if s1 else 0.0
            dp, ds = abs(perp_value - pv), abs(spot_value - sv)
            self.orders += int(dp > 1e-8) + int(ds > 1e-8)
            self.turnover += (dp + ds) / before
            fee = (dp * cost.perp_bps + ds * cost.spot_bps) * 1e-4
            slip = (dp + ds) * cost.slip_bps * 1e-4
            if s1:
                size = max(dp, ds)
                slip += size * 0.00025 * sqrt(min(1.0, size / decision.inputs[s].avg_volume))
            self.fees += fee
            self.slippage += slip
            self.equity -= fee + slip
            if w:
                self.legs[s] = (perp_value / q.close, spot_value / q.spot if s1 else 0.0)
            else:
                self.legs.pop(s, None)
        self.targets = targets.copy()


def metrics(returns):
    x = np.asarray(returns, dtype=float)
    eq = np.cumprod(np.r_[1.0, 1 + x])
    sd = float(x.std(ddof=1)) if len(x) > 1 else 0.0
    return {
        "return_pct": float((eq[-1] - 1) * 100),
        "max_dd_pct": float((1 - eq / np.maximum.accumulate(eq)).max() * 100),
        "hourly_sharpe_annualized": float(x.mean() / sd * sqrt(8760)) if sd > 1e-14 else None,
    }


@dataclass
class Run:
    summary: dict
    returns: list
    audit: list
    # Fill outcomes are separate from the causal decision log.
    units_after_fill: list = field(default_factory=list)


def simulate(
    frames: list[Frame],
    model: Active | Carry,
    cost: Costs,
    *,
    switches: KillSwitchState | None,
    trace=False,
    allow_reductions=True,
    lock_after_veto=False,
    record_units=False,
    forward_intervals: int | None = None,
):
    horizon = len(frames) - 1 if forward_intervals is None else forward_intervals
    if not frames or type(horizon) is not int or horizon < 1 or len(frames) > horizon + 1:
        raise ValueError("empty replay")
    s1 = isinstance(model, Carry)
    if not s1 and not isinstance(model, Active):
        raise ValueError("unknown strategy")
    if lock_after_veto and (s1 or not allow_reductions):
        raise ValueError("sizing lock requires D02B reduction policy")
    ledger = Ledger()
    units = []
    locked = False
    halted = False
    returns, audit = [], []
    checks, reasons = Counter(), Counter()
    reductions = 0
    for i, f in enumerate(frames):
        if i == horizon:
            break
        nxt = frames[i + 1] if i + 1 < len(frames) else None
        if nxt is not None and (not f.hour.available < nxt.hour.end or nxt.hour.end - f.hour.end != HOUR):
            raise ValueError("missing or late execution interval")
        before = ledger.equity
        halted = halted or before <= ledger.peak * (0.95 if s1 else 0.85)
        when = (frames[i - 1] if i else None) if s1 else i
        signal = model.propose(f, when, before, ledger.targets, halted)
        check = review(signal, f, before, ledger.peak, ledger.targets, switches, halted)
        checks[check.verdict.value] += 1
        reasons.update(check.reasons)
        sizing_veto = (
            check.verdict == SentinelVerdict.VETO
            and bool(check.reasons)
            and set(check.reasons) <= SIZING_REASONS
        )
        if lock_after_veto:
            # A fresh scheduled proposal is itself checked and may immediately relock.
            locked = sizing_veto or (locked and i % 48 != 0)
        passed = check.verdict == SentinelVerdict.PASS
        # Predeclared terminal liquidation includes all exit costs.
        terminal = i == horizon - 1
        target = signal.weights if passed and not locked and not terminal else {}
        reducing = False
        if (
            allow_reductions
            and not s1
            and not terminal
            and (sizing_veto or (locked and passed))
            and ledger.legs
        ):
            held = {s: v[0] * f.hour.quotes[s].close / before for s, v in ledger.legs.items()}
            cut = reduce_only(signal, f, before, held)
            second = review(cut, f, before, ledger.peak, held, switches, halted)
            if second.verdict == SentinelVerdict.PASS and cut.weights:
                target = cut.weights
                reducing = True
                reductions += 1
        resize = reducing or ledger.requires_resize(target, f, s1, signal.gross_limit)
        if trace:
            audit.append(
                {
                    "decision_ms": f.hour.available,
                    "fill_proxy_ms": nxt.hour.available if nxt is not None else None,
                    "resize": resize,
                    "reduce_only": reducing,
                    "sizing_veto": sizing_veto,
                    "locked": locked,
                    "proposal": signal.weights,
                    "accepted": target,
                    "verdict": check.verdict.value,
                    "reasons": check.reasons,
                    "terminal": terminal,
                    "execution_authorized": False,
                }
            )
        if nxt is None:
            # A prospective proposal must be sealed before the next mark exists.
            break
        ledger.mark(f, nxt)
        if ledger.equity <= 0 or not isfinite(ledger.equity):
            raise ValueError("insolvent portfolio")
        ledger.fill(target, s1, f, nxt, cost, budget=before, resize=resize, reducing=reducing)
        if record_units:
            units.append({s: leg[0] for s, leg in ledger.legs.items()})
        if ledger.equity <= 0 or not isfinite(ledger.equity):
            raise ValueError("insolvent after costs")
        returns.append(ledger.equity / before - 1)
    if (
        abs(ledger.equity - INITIAL - ledger.price_pnl - ledger.funding + ledger.fees + ledger.slippage)
        > 1e-5
    ):
        raise ArithmeticError("ledger does not reconcile")
    return Run(
        {
            "strategy": S1 if s1 else S2,
            "scenario": cost.name,
            **metrics(returns),
            "orders_simulated": ledger.orders,
            "price_pnl": ledger.price_pnl,
            "funding": ledger.funding,
            "fees": ledger.fees,
            "slippage": ledger.slippage,
            "ending_equity": ledger.equity,
            "turnover": ledger.turnover,
            "sentinel": dict(checks),
            "reasons": dict(reasons),
            "rechecked_reductions": reductions,
            "execution_authorized": False,
        },
        returns,
        audit,
        units,
    )
