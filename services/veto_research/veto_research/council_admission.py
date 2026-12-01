"""ADV-011A: archive-bound structured numeric claim admission, not prose review."""
from datetime import datetime
from decimal import Decimal
from math import isfinite
import re
from uuid import UUID
from .council_memory import verify_report
from .research_council import council_roles, specialist_payload

VERSION = 'council-admission-v1'
FIELDS = {'role', 'observation_id', 'value', 'unit', 'period'}


def _aware(t):
    return isinstance(t, datetime) and t.utcoffset() is not None


def _number(v):
    return type(v) in (int, float) and isfinite(v) and abs(v) <= 1e24


def review(row, actor, cutoff, claims, *, report_hash):
    """Trusted authenticated archive row, separately supplied candidate claims.

    Matches numbers to archived observations, not independent source truth.
    No role authenticity, model execution, prose grading or trade approval.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'admitted': [], 'rejected': [],
            'source_truth_verified_here': False, 'role_identity_verified_here': False,
            'prose_reviewed': False, 'decision': 'WAIT', 'grants_execution_authority': False}
    try:
        if (not isinstance(actor, UUID) or not _aware(cutoff) or UUID(str(row['actor'])) != actor
                or row['status'] != 'finished' or not _aware(row['finished_at']) or row['finished_at'] > cutoff
                or row['report_hash'] != report_hash or not isinstance(claims, list) or len(claims) > 120):
            return base
        report = verify_report(row, row['run_id'])
        start, end = (datetime.fromisoformat(report[k]) for k in ('started_at', 'finished_at'))
        if (report['schema'] != 'veto-research-council/v1' or not _aware(start) or not _aware(end)
                or not start <= end <= row['finished_at'] or report['status'] not in ('COMPLETED', 'INCOMPLETE')
                or not isinstance(report['observations'], list) or len(report['observations']) > 100):
            return base
        observed, seen_ids = {}, set()
        for o in report['observations']:
            oid = o['id']
            if not isinstance(oid, str) or not re.fullmatch('[A-Z0-9_]{1,80}', oid) or oid in seen_ids:
                return base
            seen_ids.add(oid)
            if (o['status'] == 'OBSERVED' and (oid in ('MACRO', 'RATES', 'FX') or oid.startswith(('SEC_', 'CRYPTO_', 'ENERGY_', 'EQUITY_')))
                    and _number(o.get('value')) and all(isinstance(o.get(k), str) and 0 < len(o[k]) <= 128 for k in ('unit', 'period'))):
                observed[oid] = {k: o[k] for k in ('id', 'status', 'value', 'unit', 'period')}
        rows = list(observed.values())
        public = {'locale': 'en', 'observations': rows, 'geopolitics': {'status': 'NOT_REQUESTED', 'headlines': []}}
        allowed = {role: {o['id'] for o in specialist_payload(role, public)['observations']}
                   for role in council_roles(rows)}
        if not allowed:
            return {**base, 'state': 'INSUFFICIENT_EVIDENCE_FAMILIES'}
        results, seen = [], set()
        for c in claims:
            if (not isinstance(c, dict) or set(c) != FIELDS or not isinstance(c['role'], str)
                    or not isinstance(c['observation_id'], str) or len(c['role']) > 40 or len(c['observation_id']) > 80):
                return base
            role, oid = c['role'], c['observation_id']
            key = (role, oid)
            if key in seen:
                return base
            seen.add(key)
            o = observed.get(oid)
            reason = ('ROLE_SCOPE_REJECTED' if oid not in allowed.get(role, set()) else
                      'METADATA_MISMATCH' if c['unit'] != o['unit'] or c['period'] != o['period'] else
                      'NUMERIC_MISMATCH' if not _number(c['value']) or Decimal(str(c['value'])) != Decimal(str(o['value'])) else None)
            results.append((key, reason))
        challenged = {oid for (_, oid), reason in results if reason == 'NUMERIC_MISMATCH' or reason == 'METADATA_MISMATCH'}
        admitted, rejected = [], []
        for (role, oid), reason in sorted(results):
            if reason or oid in challenged:
                rejected.append({'role': role, 'observation_id': oid, 'reason': reason or 'CONFLICTING_CANDIDATE'})
            else:
                admitted.append({'role': role, 'observation_id': oid, 'match': 'ARCHIVE_NUMERIC_ECHO_ONLY'})
        return {**base, 'state': 'CANDIDATES_REVIEWED', 'admitted': admitted, 'rejected': rejected,
                'report_hash': report_hash, 'run_id': str(row['run_id']),
                'eligible_observations': len(observed), 'claims_reviewed': len(claims),
                'synthesis_authorized': False, 'independent_confirmation': 'NOT_ESTABLISHED'}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, RecursionError):
        return base
