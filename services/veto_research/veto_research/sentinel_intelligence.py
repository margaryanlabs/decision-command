"""ADV-006A: read-only, replay-bound changes between consecutive observations."""
from hashlib import sha256
import json
from . import financial_reasoning as fr, challenge

VERSION = 'sentinel-intelligence-v1'
CORE = ('version', 'mode', 'decision', 'context', 'evidence', 'facts',
        'timeframe_alignment', 'hypothesis', 'market_regime', 'kind')
VOL_STATES = ('EXPANDING', 'CONTRACTING', 'COMPARABLE', 'BASELINE_ZERO')


def review_pair(previous, current, symbol, as_of_ms, objects):
    """Use server-resolved completed index rows, never client claims.

    No provider acquisition, watch mutation, persistence or delivery. The
    existing replay verifier owns raw evidence validation; no liveness claim.
    """
    from . import contextual_agent as ca, market_brief as mb
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'events': [],
            'decision': 'WAIT', 'grants_execution_authority': False,
            'notification_sent': False, 'risk_firewall_status': 'NOT_EVALUATED'}
    if symbol not in ('BTCUSDT', 'ETHUSDT', 'SOLUSDT') or type(as_of_ms) is not int or not 10**12 <= as_of_ms <= 4102444800000:
        raise ValueError('invalid review scope')
    if previous is None or current is None:
        return {**base, 'state': 'MISSING_PAIR'}
    try:
        old, new = previous['observed_ms'], current['observed_ms']
        pa, na = previous['available_ms'], current['available_ms']
        if (any(type(t) is not int for t in (old, new, pa, na))
                or not 10**12 <= old <= pa <= as_of_ms or not 10**12 <= new <= na <= as_of_ms
                or old % fr.STEP or new % fr.STEP):
            return base
        if new <= old:
            return {**base, 'state': 'NO_NEW_OBSERVATION'}
        if new-old != fr.STEP or pa >= new:
            return {**base, 'state': 'INCONCLUSIVE_GAP_OR_LATE_ANCHOR'}
        if as_of_ms >= new+2*fr.STEP:
            return {**base, 'state': 'STALE_CURRENT'}
        a = ca.verify_observation(previous, symbol, pa, objects)
        b = ca.verify_observation(current, symbol, as_of_ms, objects)
        if not a or not b or a['fresh'] is not True or b['fresh'] is not True:
            return base
        cores = []
        for record, row in ((a, previous), (b, current)):
            core = {k: record['brief'][k] for k in CORE}
            e = core['evidence']
            if (record['available_ms'] != row['available_ms'] or record['artifact_id'] != row['artifact_id']
                    or e['id'] != row['evidence_id'] or e['observation_time_ms'] != row['observed_ms']
                    or core['context']['instrument'] != symbol):
                return base
            challenge.evaluate(core)
            cores.append(core)
        x, y = cores
        r0, r1 = fr.synthesize(x, pa), fr.synthesize(y, as_of_ms)
        ids = [r0['evidence_id'], r1['evidence_id']]
        if ids[0] == ids[1]:
            return base
        comparison = mb.compare(y, x, previous_available_ms=pa)
        if comparison['status'] != 'COMPARED' or comparison['previous_evidence_id'] != ids[0]:
            return base
        events = []
        def emit(kind, before, after):
            payload = {'version': VERSION, 'symbol': symbol, 'kind': kind, 'before': before,
                       'after': after, 'evidence_ids': ids, 'observed_ms': new, 'available_ms': na}
            key = sha256(json.dumps(payload, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()
            events.append({**payload, 'event_id': key, 'semantic_scope': 'DESCRIPTIVE_ONLY'})
        for key in sorted(set(r1['contradictions'])-set(r0['contradictions'])):
            emit('CONTRADICTION_OPENED', None, key)
        for key in sorted(set(r0['contradictions'])-set(r1['contradictions'])):
            emit('CONTRADICTION_CLEARED', key, None)
        for field, kind in (('regime', 'REGIME_LABEL_CHANGED'),):
            v0, v1 = r0['facts'].get(field), r1['facts'].get(field)
            if v0 is not None and v1 is not None and v0 != v1:
                emit(kind, v0, v1)
        v0, v1 = x['market_regime'].get('volatility_state'), y['market_regime'].get('volatility_state')
        if r0['facts'].get('regime') and r1['facts'].get('regime') and v0 in VOL_STATES and v1 in VOL_STATES and v0 != v1:
            emit('VOLATILITY_LABEL_CHANGED', v0, v1)
        outcome = comparison['hypothesis_observation']
        if outcome in ('INVALIDATED_AT_OBSERVATION', 'CONFIRMED_CONDITION_AT_OBSERVATION'):
            emit('PRIOR_CONDITION_OBSERVED', 'UNPROVEN', outcome)
        return {**base, 'state': 'CHANGES_OBSERVED' if events else 'NO_CHECKED_CHANGE', 'events': events,
                'anchor_evidence_ids': ids, 'current_available_ms': na, 'as_of_ms': as_of_ms,
                'limitations': ['Consecutive closed hourly spot observations; not a live alert or forecast.',
                                'Condition observation is not proof of a strategy or realized trade.',
                                'Deterministic event identity is not persistent deduplication.']}
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError, OSError):
        return base
