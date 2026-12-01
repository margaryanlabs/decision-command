"""ADV-009A: hypothetical same-equity portfolio stress comparison, not a forecast."""
from dataclasses import dataclass
from hashlib import sha256
import json
from math import isfinite
import re
from .fund_stress import StressPosition, StressScenario, run_fund_stress

VERSION = 'financial-digital-twin-v1'


@dataclass(frozen=True, slots=True)
class Position:
    instrument: str
    signed_notional_usd: float
    loadings: dict[str, float]
    liquidity_haircut: float
    margin_multiplier: float


def _num(v, low, high):
    return type(v) in (float, int) and isfinite(v) and low <= v <= high


def _name(v):
    return isinstance(v, str) and re.fullmatch('[A-Z0-9_:-]{1,40}', v) is not None


def _positions(rows, factors):
    if not isinstance(rows, tuple) or len(rows) > 30:
        raise ValueError('invalid portfolio')
    result, seen = [], set()
    for p in rows:
        if (not isinstance(p, Position) or not _name(p.instrument) or p.instrument in seen
                or not _num(p.signed_notional_usd, -1e10, 1e10) or p.signed_notional_usd == 0
                or type(p.loadings) is not dict or set(p.loadings) != factors
                or any(not _num(v, -10, 10) for v in p.loadings.values())
                or not _num(p.liquidity_haircut, 0, .5) or not _num(p.margin_multiplier, 1, 10)):
            raise ValueError('invalid or incomplete position')
        seen.add(p.instrument)
        result.append(StressPosition('HYPOTHETICAL', 'ASSUMED', p.instrument, p.signed_notional_usd,
                                     dict(sorted(p.loadings.items())), p.liquidity_haircut, p.margin_multiplier))
    return tuple(sorted(result, key=lambda p: p.instrument_id))


def compare(equity_usd, baseline, alternative, scenarios, *, hypothetical):
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'comparisons': [], 'assumptions_hash': None,
            'decision': 'WAIT', 'grants_execution_authority': False, 'probability': None}
    try:
        if hypothetical is not True or not _num(equity_usd, 100, 1e12) or not isinstance(scenarios, tuple) or not 1 <= len(scenarios) <= 8:
            return base
        normalized, ids, factors = [], set(), None
        for s in scenarios:
            if (not isinstance(s, StressScenario) or not _name(s.scenario_id) or s.scenario_id in ids
                    or type(s.factor_shocks) is not dict or not 1 <= len(s.factor_shocks) <= 8
                    or any(not _name(k) or not _num(v, -1, 1) for k,v in s.factor_shocks.items())
                    or not _num(s.liquidity_shock, 0, .5) or not _num(s.margin_shock, 0, 1)):
                return base
            keys = set(s.factor_shocks)
            if factors is not None and keys != factors:
                return base
            factors = keys; ids.add(s.scenario_id)
            normalized.append(StressScenario(s.scenario_id, dict(sorted(s.factor_shocks.items())), s.liquidity_shock, s.margin_shock))
        a, b = _positions(baseline, factors), _positions(alternative, factors)
        normalized.sort(key=lambda s:s.scenario_id)
        from dataclasses import asdict
        assumptions = {'equity_usd': equity_usd, 'baseline': [asdict(p) for p in a],
                       'alternative': [asdict(p) for p in b], 'scenarios': [asdict(s) for s in normalized]}
        digest = sha256(json.dumps(assumptions,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()
        def project(positions, scenario):
            r = run_fund_stress(equity_usd, positions, scenario)
            ending = round(equity_usd + r.total_pnl_usd, 2)
            return {'conditional_pnl_usd': r.total_pnl_usd, 'conditional_equity_usd': ending,
                    'loss_pct_initial_equity': r.loss_pct_equity, 'assumed_liquidity_loss_usd': r.liquidity_loss_usd,
                    'separate_margin_pressure_usd': r.margin_pressure_usd,
                    'initial_gross_notional_usd': sum(abs(p.signed_notional_usd) for p in positions),
                    'stressed_constant_notional_leverage': r.stressed_gross_leverage if ending > 1.01 else None,
                    'equity_status': 'NONPOSITIVE_OR_NEAR_ZERO' if ending <= 1.01 else 'POSITIVE_CONDITIONAL',
                    'calculation_version': r.version}
        comparisons = []
        for scenario in normalized:
            x, y = project(a, scenario), project(b, scenario)
            comparisons.append({'scenario_id': scenario.scenario_id, 'baseline': x, 'alternative': y,
                                'conditional_pnl_difference_usd': round(y['conditional_pnl_usd']-x['conditional_pnl_usd'],2)})
        return {**base, 'state': 'HYPOTHETICAL_COMPARISON', 'comparisons': comparisons, 'assumptions_hash': digest,
                'assumptions': assumptions, 'limitations': ['Linear static factor exposures, assumed shocks and haircuts.',
                'Same initial equity; no rebalancing costs, funding, fills, liquidation or feasibility model.',
                'Margin pressure is separate from PnL; leverage holds gross notional constant.',
                'No likelihood, optimization, recommendation or actual portfolio claim.']}
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError):
        return base
