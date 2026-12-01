"""Offline native replay acceptance. Never exports data or authorizes release."""
import json
from hashlib import sha256
from .hypothesis_book import SYMBOLS, STEP, stamp, identity, digest

MAX_CASES = 1000
MAX_MANIFEST_BYTES = 1024 * 1024


def read_manifest(path, *, expected_sha256=None):
    with open(path, 'rb') as stream:
        raw = stream.read(MAX_MANIFEST_BYTES + 1)
    if len(raw) > MAX_MANIFEST_BYTES:
        raise ValueError('manifest too large')
    if expected_sha256 is not None and (not identity(expected_sha256) or sha256(raw).hexdigest() != expected_sha256):
        raise ValueError('manifest checksum mismatch')
    def reject_constant(value):
        raise ValueError('nonfinite JSON constant')
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError('duplicate JSON key')
            result[key] = value
        return result
    return json.loads(raw, object_pairs_hook=unique, parse_constant=reject_constant)


def audit(manifest, objects):
    """Explicit archived index rows; their provenance remains independently unverified.

    Use the original production verifier via native plan(), never a substitute
    verifier. Caller must provide an offline object store, not a live connector.
    Every declared case stays in the denominator. No statistical skill claim.
    """
    from .model_gateway import plan
    if type(manifest) is not list or len(manifest) > MAX_CASES:
        raise ValueError('invalid manifest')
    rows = []
    seen = set()
    for case in manifest:
        try:
            if type(case) is not dict or set(case) != {'symbol', 'cutoff_ms', 'row'}:
                raise ValueError('invalid case')
            symbol, cutoff, row = case['symbol'], case['cutoff_ms'], case['row']
            if (symbol not in SYMBOLS or not stamp(cutoff) or type(row) is not dict or
                    set(row) != {'artifact_id','evidence_id','raw_sha256','observed_ms','available_ms'} or
                    not all(identity(row[k]) for k in ('artifact_id','evidence_id','raw_sha256')) or
                    not stamp(row['observed_ms']) or not stamp(row['available_ms']) or
                    not row['observed_ms'] <= row['available_ms'] <= cutoff < row['observed_ms'] + 2*STEP):
                raise ValueError('invalid index')
            key = (symbol, row['evidence_id'])
            if key in seen:
                rows.append({'state':'DUPLICATE'}); continue
            seen.add(key)
            first = plan(row,symbol,cutoff,objects)
            second = plan(row,symbol,cutoff,objects)
            if first['state'] != 'NATIVE_READY' or second['state'] != 'NATIVE_READY':
                rows.append({'state':'REPLAY_UNAVAILABLE'}); continue
            payload = first['native']['payload']
            if (first != second or payload['evidence_id'] != row['evidence_id'] or
                    payload['symbol'] != symbol or payload['as_of_ms'] != cutoff or
                    payload['decision'] != 'WAIT' or digest(payload) != first['native']['payload_hash'] or
                    first['llm_calls_attempted'] != 0 or first['provider_execution_authorized'] is not False or
                    first['grants_execution_authority'] is not False or first['external_plan'] is not None):
                rows.append({'state':'INVARIANT_FAILED'}); continue
            rows.append({'state':'REPLAY_VERIFIED', 'symbol':symbol, 'payload_hash':digest(payload)})
        except (ValueError, TypeError, KeyError, AttributeError, OSError, ArithmeticError, RecursionError):
            rows.append({'state':'INVALID_OR_UNAVAILABLE'})
    passed = sum(r['state']=='REPLAY_VERIFIED' for r in rows)
    return {'schema':'native-gateway-replay-audit-v1','total':len(rows),'verified':passed,
            'state':'ALL_DECLARED_CASES_REPLAYED' if rows and passed == len(rows) else 'HOLD',
            'provenance_verified':False,'production_release_authorized':False,
            'provider_execution_authorized':False,'cases':rows}
