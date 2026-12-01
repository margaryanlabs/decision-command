"""Read-only internal replay report; never export original artifacts or user data."""
from hashlib import sha256
import json
import re

STEP = 3600000
SYMBOLS = ('BTCUSDT', 'ETHUSDT', 'SOLUSDT')
FIELDS = ('artifact_id', 'evidence_id', 'raw_sha256', 'observed_ms', 'available_ms')
STATES = {'REPLAY_VERIFIED', 'DUPLICATE', 'REPLAY_UNAVAILABLE',
          'INVARIANT_FAILED', 'INVALID_OR_UNAVAILABLE'}
QUERY = """SELECT symbol, observed_ms, artifact_id, evidence_id, raw_sha256,
    ceil(extract(epoch from finished_at)*1000)::bigint AS available_ms
    FROM genesis.market_observations
    WHERE symbol = ANY(%s) AND state='complete'
    AND observed_ms >= %s AND observed_ms < %s
    AND finished_at <= to_timestamp(%s/1000.0)
    ORDER BY observed_ms, symbol LIMIT %s"""


def stamp(value):
    return type(value) is int and 10**12 <= value <= 4102444800000


def require(condition):
    if not condition:
        raise ValueError('internal evidence report rejected')


def report(start_ms, end_ms, as_of_ms, *, session, objects, audit_fn=None):
    """Internal trusted operator dependencies; no HTTP endpoint or automatic job."""
    require(all(stamp(t) for t in (start_ms, end_ms, as_of_ms)) and
            start_ms % STEP == end_ms % STEP == 0 and
            0 < end_ms-start_ms <= 24*STEP and end_ms <= as_of_ms)
    expected = [(symbol, hour) for hour in range(start_ms,end_ms,STEP) for symbol in SYMBOLS]
    slots = set(expected)
    with session() as conn:
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
        rows = conn.execute(QUERY, (list(SYMBOLS),start_ms,end_ms,as_of_ms,len(slots)+1)).fetchall()
    require(len(rows) <= len(slots))
    index = {}
    for row in rows:
        require(set(row) == {'symbol', *FIELDS})
        key = (row['symbol'],row['observed_ms'])
        require(key in slots and key not in index)
        index[key] = {k:row[k] for k in FIELDS}
    if audit_fn is None:
        from .gateway_replay_audit import audit as audit_fn
    cases, manifest, positions = [], [], []
    for symbol, hour in expected:
        row = index.get((symbol,hour))
        case = {'symbol':symbol,'observed_ms':hour,'state':'MISSING'}
        if row is not None:
            available = row['available_ms']
            if (not stamp(available) or not hour <= available <= as_of_ms or available >= hour+2*STEP or
                    not all(type(row[k]) is str and re.fullmatch('[a-f0-9]{64}',row[k]) for k in FIELDS[:3])):
                case['state'] = 'INVALID_OR_UNAVAILABLE'
            else:
                positions.append(len(cases))
                manifest.append({'symbol':symbol,'cutoff_ms':available,'row':row})
        cases.append(case)
    if manifest:
        result = audit_fn(manifest,objects)
        require(type(result['cases']) is list and len(result['cases']) == len(manifest))
        for pos, item in zip(positions,result['cases']):
            state = item['state']
            require(state in STATES)
            cases[pos]['state'] = state
    verified = sum(c['state']=='REPLAY_VERIFIED' for c in cases)
    summary = {'schema':'internal-evidence-report-v1','start_ms':start_ms,'end_ms':end_ms,
               'as_of_ms':as_of_ms,'expected':len(cases),'verified':verified,
               'state':'ALL_SLOTS_REPLAYED' if verified==len(cases) else 'HOLD',
               'cases':cases,'raw_exported':False,'provenance_verified':False,
               'provider_execution_authorized':False,'production_release_authorized':False}
    summary['report_sha256'] = sha256(json.dumps(summary,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    return summary
