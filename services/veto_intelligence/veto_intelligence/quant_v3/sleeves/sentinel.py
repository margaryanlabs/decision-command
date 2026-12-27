"""Independent portfolio checks on the final proposal. No execution permissions."""

from dataclasses import dataclass, field
from math import fsum, isfinite

from ...hierarchical_kill_switch import KillSwitchState, evaluate_kill_switch
from ..risk import SentinelVerdict
from .panel import CARRY, Frame
from .signals import PM, S1, S2, Proposal


@dataclass(frozen=True)
class Review:
    verdict: SentinelVerdict
    reasons: tuple[str, ...]
    execution_authorized: bool = field(default=False, init=False)


def review(
    signal: Proposal,
    f: Frame,
    equity: float,
    peak: float,
    previous: dict,
    switches: KillSwitchState | None,
    halted: bool,
):
    """PASS concerns only a hypothetical rebalance. Missing evidence cannot grant a position."""
    strategy = signal.strategy
    w = signal.weights
    keys = w.keys() | previous.keys()
    if signal.unavailable or not isinstance(switches, KillSwitchState) or strategy not in (S1, S2):
        return Review(SentinelVerdict.UNAVAILABLE, (signal.unavailable or "MISSING_RISK_STATE",))
    if not (isfinite(equity) and isfinite(peak) and 0 < equity <= peak and isfinite(signal.gross_limit)):
        return Review(SentinelVerdict.UNAVAILABLE, ("ACCOUNT",))
    if (
        not keys <= f.inputs.keys()
        or not keys <= f.hour.quotes.keys()
        or not all(map(isfinite, [*w.values(), *previous.values()]))
    ):
        return Review(SentinelVerdict.UNAVAILABLE, ("INCOMPLETE_PORTFOLIO",))
    if strategy == S2 and (not f.hour.btc_dvol or not f.hour.eth_dvol):
        return Review(SentinelVerdict.UNAVAILABLE, ("DVOL",))
    reasons = []
    if halted or equity <= peak * (0.95 if strategy == S1 else 0.85):
        reasons.append("DRAWDOWN_HALT")
    if strategy == S1:
        if not keys <= set(CARRY) or any(v <= 0 for v in w.values()):
            reasons.append("CARRY_DIRECTION")
        if fsum(w.values()) * PM > 1 + 1e-10:
            reasons.append("PM_CAPITAL")
        if any(v * PM > 0.35 + 1e-10 for v in w.values()):
            reasons.append("CONCENTRATION")
    else:
        if abs(fsum(w.values())) > 0.05 + 1e-10:
            reasons.append("NET")
        if w and not min(w.values()) < 0 < max(w.values()):
            reasons.append("ONE_SIDED")
        if fsum(map(abs, w.values())) > min(signal.gross_limit, 1.35) + 1e-10:
            reasons.append("GROSS")
        if any(abs(v) > 0.12 + 1e-10 for v in w.values()):
            reasons.append("CONCENTRATION")
    for s in sorted(keys):
        capacity = f.inputs[s].avg_volume if strategy == S1 else f.hour.quotes[s].volume
        if not isfinite(capacity) or capacity <= 0:
            return Review(SentinelVerdict.UNAVAILABLE, ("VOLUME",))
        if abs(w.get(s, 0)) * equity > 0.02 * capacity + 1e-7:
            reasons.append("LIQUIDITY")
    instruments = {None}
    for s in keys if switches.asset_switches else ():
        instruments.update((s, s + "USDT", s + "-USDT:perpetual"))
        if s in {"SHIB", "PEPE"}:
            instruments.update(("1000" + s, "1000" + s + "USDT", "1000" + s + "-USDT:perpetual"))
        if strategy == S1:
            instruments.add(s + "-USDT:spot")
    for key in sorted(instruments, key=str):
        block = evaluate_kill_switch(
            switches, venue="binance", asset=key, strategy_id=strategy, account_id="REPLAY"
        )
        reasons.extend(block.reasons)
    if strategy == S2 and "deribit" in switches.venue_switches:
        reasons.append("DVOL_QUARANTINE")
    return Review(SentinelVerdict.VETO if reasons else SentinelVerdict.PASS, tuple(dict.fromkeys(reasons)))


def reduce_only(signal, frame, equity, held):
    """Separate risk-off basket. Only trim existing units, never open, add or reverse."""
    weights = {}
    for s, old in held.items():
        desired = signal.weights.get(s, 0.0)
        if desired * old <= 0:
            continue
        cap = 0.02 * frame.hour.quotes[s].volume / equity
        size = min(abs(old), abs(desired), cap, 0.12)
        if size > 1e-6:
            weights[s] = size if old > 0 else -size
    long = fsum(v for v in weights.values() if v > 0)
    short = fsum(-v for v in weights.values() if v < 0)
    side = min(long, short, signal.gross_limit / 2, 1.35 / 2)
    if side <= 1e-6:
        return Proposal(S2, {}, signal.gross_limit)
    return Proposal(
        S2, {s: v * side / (long if v > 0 else short) for s, v in weights.items()}, signal.gross_limit
    )
