"""Compare with locally supplied, pinned D06 source. No reference code on the server path."""

import hashlib
import importlib.util
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from .panel import CARRY
from .signals import S1, Active, Carry
from .simulation import metrics

PINS = {
    "veto_sleeve1_pm_carry_engine": "e138669d1a08142dc62b2b96dd835cfb37bd58f87f1163ee0a52e3c139e1b412",
    "veto_sleeve2_active_day_trading_engine": "bbd9313b9bb44be7920181c47b734c19ba65bdfc20cc44ce518967e8bf708411",
}


def load_reference(directory: Path, name: str):
    path = directory / (name + ".py")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != PINS[name]:
        raise ValueError("D06 reference source differs from pinned digest")
    # Do not import sibling files or cached bytecode from the supplied directory.
    with TemporaryDirectory() as tmp:
        verified = Path(tmp) / path.name
        verified.write_bytes(data)
        spec = importlib.util.spec_from_file_location("_reference_" + name, verified)
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        spec.loader.exec_module(module)
    return module


def distance(a, b):
    return max((abs(a.get(s, 0) - b.get(s, 0)) for s in a.keys() | b.keys()), default=0.0)


class Reference:
    def __init__(self, directory):
        self.s1, self.s2 = [load_reference(directory, k) for k in PINS]

    def __call__(self, frames, strategy, gate, cost, run):
        carry = strategy == S1
        if carry:
            baseline = self.s1.VetoSleeve1PMCarryEngine(
                self.s1.CarryEngineConfig(
                    sentinel_single_asset_cap=0.35,
                    max_positions=6,
                    est_maker_rt_cost_bps=2 * (cost.spot_bps + cost.perp_bps),
                )
            )
            port = Carry()
        else:
            baseline = self.s2.VetoSleeve2ActiveEngine(
                self.s2.Sleeve2Config(enable_rv_q75_gate=gate, est_rt_cost_bps=2 * cost.perp_bps)
            )
            port = Active(enable_rv_q75_gate=gate)
        prior, prices = {}, {}
        path = []
        mismatches = divergence = excluded = 0
        worst = 0.0
        first = None
        for i, f in enumerate(frames):
            h = f.hour
            if carry:
                snaps = {}
                for s in CARRY:
                    q = h.quotes[s]
                    x = f.inputs[s]
                    snaps[s] = self.s1.CausalCarrySnapshot(
                        s,
                        h.end,
                        h.available,
                        h.available,
                        q.spot,
                        q.close,
                        x.carry_bps,
                        q.settlement.rate if q.settlement else 0.0,
                        q.settlement is not None,
                        x.avg_volume,
                    )
                _, status, ret = baseline.step(snaps, prices)
                prices = {s: (x.spot_price, x.perp_price) for s, x in snaps.items()}
                target = {s: p.leg_weight_of_equity for s, p in baseline.positions.items()}
                proposal = port.propose(
                    f, frames[i - 1] if i else None, baseline.equity_usd, prior, status.kill_switch_active
                )
                for s in target.keys() - prior.keys():
                    port.entered[s] = h.end
                    port.basis[s] = 0.0
            else:
                snaps = {}
                for s, x in f.inputs.items():
                    q = h.quotes[s]
                    snaps[s] = self.s2.AssetBarSnapshot(
                        s,
                        q.close,
                        q.volume,
                        x.r48,
                        x.r168,
                        x.rv,
                        x.fund72,
                        q.settlement.rate if q.settlement else 0.0,
                    )
                start = baseline.equity_usd
                before_cost = start * (
                    1
                    + sum(
                        w * (snaps[s].close / baseline.last_prices[s] - 1 - snaps[s].funding_settlement)
                        for s, w in prior.items()
                    )
                )
                # Only D06 receives NaN to exercise its own default. Exclude this decision from parity.
                baseline.step(h.end // 1000, snaps, h.btc_dvol or float("nan"), h.eth_dvol or float("nan"))
                target = baseline.cur_weights.copy()
                ret = baseline.equity_usd / start - 1
                proposal = port.propose(f, i, before_cost, prior, baseline.sentinel_halted)
            prior = target
            path.append(ret)
            if i == len(frames) - 1:
                break
            if proposal.unavailable:
                excluded += 1
                continue
            diff = distance(target, proposal.weights)
            worst = max(worst, diff)
            if diff > 1e-9:
                mismatches += 1
                first = first or h.end
            if distance(target, run.audit[i]["accepted"]) > 1e-9:
                divergence += 1
        reference = metrics(path)
        return {
            "reference": reference,
            "source": "D06",
            "comparable": len(run.audit) - excluded,
            "unavailable": excluded,
            "proposal_mismatches": mismatches,
            "first_mismatch_ms": first,
            "max_abs_weight_delta": worst,
            "accepted_path_differences": divergence,
            "net_delta_pp": run.summary["return_pct"] - reference["return_pct"],
            "execution_authorized": False,
        }
