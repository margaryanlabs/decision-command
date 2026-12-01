"""ADV-010A: fixed-window lead/lag diagnostics; no causal identification."""
from . import cross_market as cm
from .hypothesis_book import stamp, identity

VERSION = 'causal-diagnostics-v1'


def review(left, right, left_symbol, right_symbol, end, cutoff, objects, *, verify=None):
    """Server-resolved index rows, existing raw replay; not a trade or event study.

    Right lag +1 compares right returns one hour later than left. All three
    lags use the same left window ending end-STEP, entirely known by cutoff.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'windows': [],
            'verdict': 'NOT_CAUSALLY_IDENTIFIED', 'conclusion_allowed': False,
            'decision': 'WAIT', 'grants_execution_authority': False}
    if (left_symbol not in cm.SYMBOLS or right_symbol not in cm.SYMBOLS or left_symbol == right_symbol
            or not stamp(end) or not stamp(cutoff) or end % cm.STEP or not 0 <= cutoff-end < 2*cm.STEP):
        return base
    if verify is None:
        from .contextual_agent import verify_observation as verify
    try:
        series, refs = [], []
        for row, symbol in ((left, left_symbol), (right, right_symbol)):
            if (row['observed_ms'] != end or not stamp(row['available_ms']) or not end <= row['available_ms'] <= cutoff
                    or not all(identity(row[k]) for k in ('artifact_id', 'evidence_id', 'raw_sha256'))):
                return base
            r = verify(row, symbol, cutoff, objects, include_closes=True)
            e = r['brief']['evidence']
            scope = {'instrument': symbol, 'venue': 'binance_us', 'market_type': 'spot', 'quote': 'USDT', 'timeframe': '1h'}
            if (r['fresh'] is not True or r['artifact_id'] != row['artifact_id'] or r['available_ms'] != row['available_ms']
                    or r['brief']['context'] != scope or e['id'] != row['evidence_id'] or e['raw_sha256'] != row['raw_sha256']
                    or e['observation_time_ms'] != end or not stamp(e['ingestion_time_ms'])
                    or not end <= e['ingestion_time_ms'] <= row['available_ms']):
                return base
            closes = r['closes']
            if type(closes) is not dict or len(closes) > 100 or any(not stamp(t) or t % cm.STEP or t > end for t in closes):
                return base
            series.append(closes)
            refs.append({'symbol': symbol, **{k: row[k] for k in ('artifact_id', 'evidence_id', 'raw_sha256', 'available_ms')}})
        if refs[0]['evidence_id'] == refs[1]['evidence_id']:
            return base
        a, b = series
        windows = []
        for hours in cm.WINDOWS:
            lags = []
            for lag in (-1, 0, 1):
                shifted = {t: b[t+lag*cm.STEP] for t in range(end-(hours+1)*cm.STEP, end, cm.STEP)}
                m = cm.metrics(a, shifted, end-cm.STEP, hours)
                lags.append({'right_lag_hours': lag, 'correlation': m['correlation'], 'samples': m['samples'],
                             'left_start_ms': m['start_ms'], 'left_end_ms': m['end_ms'],
                             'right_start_ms': m['start_ms']+lag*cm.STEP, 'right_end_ms': m['end_ms']+lag*cm.STEP})
            windows.append({'hours': hours, 'lags': lags})
        return {**base, 'state': 'DESCRIPTIVE_ASSOCIATION_ONLY', 'windows': windows,
                'evidence': refs, 'as_of_ms': cutoff, 'observed_ms': end,
                'identification_gates': {'synchronized_source_replay': 'CALLER_VERIFIER_REQUIRED',
                    'exogenous_shock': 'MISSING', 'defensible_counterfactual': 'MISSING',
                    'confounder_controls': 'MISSING', 'placebo_and_out_of_sample': 'MISSING'},
                'limitations': ['Fixed overlapping windows; no independent trials or significance claim.',
                                'Lag association is not causal direction or predictive skill.',
                                'Single spot venue; no direct observation of risk transmission.']}
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError, OSError):
        return base
