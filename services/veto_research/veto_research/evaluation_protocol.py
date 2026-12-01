"""Offline pre-registered evaluation envelope. No provider or promotion authority."""
import hashlib
import json
import re

ARMS = ('VETO_NATIVE', 'VETO_HYBRID', 'MATCHED_BASE', 'OPENAI', 'ANTHROPIC', 'GOOGLE')
STATUS = ('OK', 'TIMEOUT', 'FAILED', 'UNAVAILABLE')


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
        ensure_ascii=False, allow_nan=False).encode()).hexdigest()


def require(condition):
    if not condition:
        raise ValueError('evaluation protocol rejected')


def sha(value):
    return type(value) is str and re.fullmatch(r'[a-f0-9]{64}', value) is not None


def ident(value):
    return type(value) is str and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}', value) is not None


def stamp(value):
    return type(value) is int and 10**12 <= value <= 4102444800000


def audit(design, cases, attempts, *, expected_design_hash, as_of_ms):
    """Trusted evaluator inputs; hash binding is not independent authentication.

    cases are metadata only; no gold labels or source content admitted here.
    Existing finance_benchmark scorer remains a separate evaluator step.
    """
    require(type(design) is dict and set(design) == {'frozen_ms','cases_hash','gold_hash',
        'dev_groups','arms','policy_hash'} and sha(expected_design_hash) and
        digest(design) == expected_design_hash and stamp(as_of_ms) and
        stamp(design['frozen_ms']) and design['frozen_ms'] <= as_of_ms and
        all(sha(design[k]) for k in ('cases_hash','gold_hash','policy_hash')))
    require(type(cases) is list and 1 <= len(cases) <= 5000 and digest(cases) == design['cases_hash'])
    dev = design['dev_groups']
    require(type(dev) is list and len(dev) <= 10000 and all(sha(g) for g in dev) and len(set(dev)) == len(dev))
    arms = design['arms']
    require(type(arms) is dict and set(arms) == set(ARMS) and all(ident(v) for v in arms.values()))
    index = {}
    for c in cases:
        require(type(c) is dict and set(c) == {'case_id','cluster_hash','prompt_hash','source_hash','as_of_ms'} and
                ident(c['case_id']) and all(sha(c[k]) for k in ('cluster_hash','prompt_hash','source_hash')) and
                stamp(c['as_of_ms']) and c['as_of_ms'] <= design['frozen_ms'] and
                c['cluster_hash'] not in dev and c['case_id'] not in index)
        index[c['case_id']] = c
    require(type(attempts) is list and len(attempts) <= len(index)*len(ARMS))
    seen = {}
    for a in attempts:
        require(type(a) is dict and set(a) == {'case_id','arm','revision','design_hash','prompt_hash','source_hash',
            'started_ms','finished_ms','status','output_hash'} and ident(a['case_id']) and
            a['case_id'] in index and a['arm'] in ARMS and a['revision'] == arms[a['arm']] and
            a['design_hash'] == expected_design_hash and a['status'] in STATUS and
            stamp(a['started_ms']) and stamp(a['finished_ms']) and
            design['frozen_ms'] < a['started_ms'] <= a['finished_ms'] <= as_of_ms)
        c = index[a['case_id']]
        require(a['prompt_hash'] == c['prompt_hash'] and a['source_hash'] == c['source_hash'] and
                (sha(a['output_hash']) if a['status'] == 'OK' else a['output_hash'] is None))
        key = (a['arm'],a['case_id'])
        require(key not in seen)
        seen[key] = a['status']
    counts = {}
    for arm in ARMS:
        statuses = [seen.get((arm,cid),'MISSING') for cid in index]
        counts[arm] = {s:statuses.count(s) for s in (*STATUS,'MISSING')}
    return {'schema':'evaluation-protocol-v1','design_hash':expected_design_hash,
            'cases':len(index),'declared_clusters':len({c['cluster_hash'] for c in cases}),
            'attempts_expected':len(index)*len(ARMS),'attempts_recorded':len(seen),
            'by_arm':counts,'state':'RECEIPTS_COMPLETE' if len(seen)==len(index)*len(ARMS) else 'HOLD',
            'independent_holdout_verified':False,'receipt_origin_authenticated':False,
            'quality_claim':'NOT_ESTABLISHED','competitor_scores':None,
            'provider_execution_authorized':False,'production_release_authorized':False}
