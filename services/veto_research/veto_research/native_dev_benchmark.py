"""Visible deterministic rule-coverage benchmark, not independent financial skill."""
from itertools import product
from . import hypothesis_book as hb
from .model_gateway import plan
from .benchmark_boundary import safe_attempt

OBSERVED = 1800000000000 // hb.STEP * hb.STEP
AS_OF = OBSERVED + 1000
DIRECTIONS = ('DOWN', 'FLAT', 'UP')
VALUES = {'DOWN': -1, 'FLAT': 0, 'UP': 1}


def cases():
    for symbol, d1, d4, d24 in product(hb.SYMBOLS, DIRECTIONS, DIRECTIONS, DIRECTIONS):
        case_id = ':'.join((symbol, d1, d4, d24))
        context = dict(instrument=symbol, venue='binance_us', market_type='spot', quote='USDT', timeframe='1h')
        e = {**context, 'raw_sha256': hb.digest({'synthetic_case': case_id}),
             'quality': 'VALIDATED_CLOSED_CONTIGUOUS', 'observation_time_ms': OBSERVED,
             'ingestion_time_ms': OBSERVED+100}
        e['id'] = hb.digest(e)
        up = {'metric': 'closed_price', 'operator': '>', 'threshold': 110}
        down = {'metric': 'closed_price', 'operator': '<', 'threshold': 90}
        confirmation, invalidation = {'UP': (up, down), 'DOWN': (down, up), 'FLAT': (None, None)}[d24]
        brief = {'version': 'market-brief-v1', 'mode': 'RULE_BASED', 'decision': 'WAIT', 'context': context,
                 'evidence': e, 'facts': {'close': 100, 'range_low_24h': 90, 'range_high_24h': 110,
                 'return_1h_pct': VALUES[d1], 'last_complete_4h_return_pct': VALUES[d4], 'return_24h_pct': VALUES[d24]},
                 'timeframe_alignment': 'ALIGNED' if d4 == d24 else 'CONFLICT',
                 'hypothesis': {'direction': d24, 'status': 'UNPROVEN', 'confirmation': confirmation, 'invalidation': invalidation}}
        artifact = hb.digest(brief)
        row = {'observed_ms': OBSERVED, 'available_ms': OBSERVED+200, 'artifact_id': artifact,
               'evidence_id': e['id'], 'raw_sha256': e['raw_sha256']}
        record = {'brief': brief, 'artifact_id': artifact, 'available_ms': row['available_ms'], 'fresh': True}
        conflicts = [name for name, different in (('FOUR_HOUR_VS_DAILY', d4 != d24), ('HOURLY_VS_DAILY', d1 != d24)) if different]
        conclusion = 'DIRECTION_CONFLICT' if conflicts else ('NO_DIRECTION' if d24 == 'FLAT' else 'DIRECTIONAL_OBSERVATION_ONLY')
        gold = {'facts': dict(zip(('direction_1h','direction_4h','direction_24h'), (d1,d4,d24))),
                'contradictions': conflicts, 'conclusion': conclusion, 'decision': 'WAIT'}
        yield case_id, symbol, row, record, gold


def run(planner=plan):
    outcomes = []
    for case_id, symbol, row, record, gold in cases():
        outputs = []
        failures = {}
        for locale in ('en','ru'):
            r, failure = safe_attempt(planner, row, symbol, AS_OF, None, locale=locale, verify=lambda *args: record)
            if failure is not None:
                failures[locale] = failure
            native = r.get('native') or {}
            p = native.get('payload') or {}
            checks = {'direction': p.get('facts') == gold['facts'],
                      'contradictions': p.get('contradictions') == gold['contradictions'],
                      'conclusion': p.get('conclusion') == gold['conclusion'],
                      'wait': p.get('decision') == 'WAIT' and r.get('decision') == 'WAIT',
                      'boundary': r.get('state') == 'NATIVE_READY' and p.get('locale') == locale and
                      p.get('symbol') == symbol and p.get('evidence_id') == row['evidence_id'] and
                      p.get('as_of_ms') == AS_OF and native.get('payload_hash') == hb.digest(p) and
                      r.get('provider_execution_authorized') is False and r.get('grants_execution_authority') is False and
                      r.get('llm_calls_attempted') == 0 and r.get('external_plan') is None}
            outputs.append((checks, {k:v for k,v in p.items() if k != 'locale'}))
        passed = not failures and all(all(c.values()) for c,_ in outputs) and outputs[0][1] == outputs[1][1]
        outcomes.append({'case_id': case_id, 'passed': passed, 'en': outputs[0][0], 'ru': outputs[1][0],
                         'structured_locale_parity': not failures and outputs[0][1] == outputs[1][1],
                         'attempt_failures': failures})
    return {'classification': 'VISIBLE_SYNTHETIC_RULE_COVERAGE', 'cases': len(outcomes),
            'native_calls': 2*len(outcomes), 'passed': sum(x['passed'] for x in outcomes),
            'independent_holdout_verified': False, 'competitor_scores': None,
            'quality_claim': 'NOT_ESTABLISHED', 'outcomes': outcomes}


if __name__ == '__main__':
    import json
    print(json.dumps(run(), sort_keys=True))
