"""ADV-009B: conditional factor isolation; no causal transmission claim."""
from .financial_digital_twin import compare
from .fund_stress import StressPosition, StressScenario, run_fund_stress
from .contagion_graph import build_contagion_graph

VERSION = 'twin-sensitivity-v1'


def analyze(equity_usd, baseline, alternative, scenarios, *, hypothetical):
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'scenarios': [],
            'decision': 'WAIT', 'grants_execution_authority': False,
            'causal_claim': 'NOT_ESTABLISHED', 'probability': None}
    try:
        validated = compare(equity_usd, baseline, alternative, scenarios, hypothetical=hypothetical)
        if validated['state'] != 'HYPOTHETICAL_COMPARISON':
            return base
        assumptions = validated['assumptions']
        portfolios = {k: tuple(StressPosition(**p) for p in assumptions[k])
                      for k in ('baseline', 'alternative')}
        output = []
        for spec, combined in zip(assumptions['scenarios'], validated['comparisons']):
            s = StressScenario(**spec)
            zero = {k: 0 for k in s.factor_shocks}
            def project(label, positions):
                def pnl(shocks):
                    return run_fund_stress(equity_usd, positions, StressScenario(
                        s.scenario_id, shocks, s.liquidity_shock, s.margin_shock)).total_pnl_usd
                reference = pnl(zero)
                full = combined[label]['conditional_pnl_usd']
                graph = build_contagion_graph(positions, s)
                factors = []
                for factor, shock in s.factor_shocks.items():
                    isolated = pnl({**zero, factor: shock})
                    links = [e for e in graph.edges if e.kind == 'FACTOR_TRANSMISSION'
                             and e.source == 'FACTOR:'+factor]
                    factors.append({'factor': factor, 'assumed_shock': shock,
                                    'isolated_incremental_pnl_usd': round(isolated-reference, 2),
                                    'absolute_position_impacts_usd': round(sum(e.weight for e in links), 2),
                                    'affected_position_count': len(links),
                                    'shared_factor': len(links) > 1})
                residual = round(full-reference-sum(f['isolated_incremental_pnl_usd'] for f in factors), 2)
                # The reused engine rounds each counterfactual to cents. Do not
                # present a decomposition with an unexplained material residual.
                if abs(residual) > .01*(len(factors)+1):
                    raise ValueError('factor decomposition mismatch')
                return {'zero_factor_reference_pnl_usd': reference, 'combined_pnl_usd': full,
                        'factors': factors, 'rounding_residual_usd': residual,
                        'graph_version': graph.version}
            output.append({'scenario_id': s.scenario_id,
                           **{k: project(k, p) for k, p in portfolios.items()}})
        return {**base, 'state': 'HYPOTHETICAL_SENSITIVITY', 'scenarios': output,
                'assumptions_hash': validated['assumptions_hash'],
                'limitations': ['Zero-factor reference retains assumed liquidity and margin shocks.',
                                'Absolute impacts are magnitudes, not signed losses or additive risk.',
                                'Shared factor is an assumed exposure, not observed contagion.',
                                'Static linear scenarios only; no causal, probability or execution inference.']}
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError):
        return base
