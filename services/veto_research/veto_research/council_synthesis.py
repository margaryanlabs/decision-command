"""ADV-011B: archive-stage-bound reference synthesis; no independent truth claim."""
from .council_admission import review
from .council_memory import report_digest
from .research_council import council_roles

VERSION = 'council-reference-synthesis-v1'
ROLES = frozenset(('analyst', 'challenger', 'investment', 'digital_assets', 'commodities', 'equities'))
FIELDS = {'role', 'run_id', 'report_hash', 'response_id', 'status', 'claims', 'envelope_hash'}


def synthesize(row, actor, cutoff, envelopes, *, report_hash):
    """Only trusted server candidate envelopes and owner-scoped finished rows.

    A hash and response ID bind archive references, not producer authentication
    or proof that the submitted claims were in the original free-text response.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'references': [], 'disagreements': [],
            'roles': [], 'decision': 'WAIT', 'grants_execution_authority': False,
            'source_truth_verified_here': False, 'producer_authenticated_here': False,
            'independent_confirmation': 'NOT_ESTABLISHED', 'prose_reviewed': False,
            'synthesis_authorized': False}
    try:
        initial = review(row, actor, cutoff, [], report_hash=report_hash)
        if initial['state'] != 'CANDIDATES_REVIEWED':
            return {**base, 'state': initial['state']}
        report = row['report']; run = str(row['run_id'])
        expected = ROLES.intersection(council_roles(report['observations'], report.get('geopolitics')))
        if not expected or not isinstance(envelopes, list) or len(envelopes) > len(expected):
            return base
        stages, response_ids = {}, set()
        if not isinstance(report['stages'], list) or len(report['stages']) > 9:
            return base
        for stage in report['stages']:
            role = stage['role']
            if role not in expected:
                continue
            if role in stages or stage['status'] not in ('COMPLETED', 'UNAVAILABLE', 'BLOCKED'):
                return base
            if stage['status'] == 'COMPLETED':
                rid = stage['response_id']
                if not isinstance(rid, str) or not 0 < len(rid) <= 160 or rid in response_ids:
                    return base
                response_ids.add(rid)
            stages[role] = stage
        submitted, claims = {}, []
        for env in envelopes:
            if not isinstance(env, dict) or set(env) != FIELDS or env['role'] not in expected:
                return base
            role = env['role']; stage = stages.get(role)
            if (role in submitted or stage is None or stage['status'] != 'COMPLETED'
                    or env['run_id'] != run or env['report_hash'] != report_hash
                    or env['response_id'] != stage['response_id']
                    or env['status'] not in ('SUBMITTED', 'ABSTAINED')
                    or not isinstance(env['claims'], list) or len(env['claims']) > 120
                    or bool(env['claims']) != (env['status'] == 'SUBMITTED')
                    or any(not isinstance(c, dict) or c.get('role') != role for c in env['claims'])):
                return base
            if len(claims)+len(env['claims']) > 120:
                return base
            sha, _ = report_digest({k: v for k, v in env.items() if k != 'envelope_hash'})
            if sha != env['envelope_hash']:
                return base
            submitted[role] = env['status']; claims.extend(env['claims'])
        checked = review(row, actor, cutoff, claims, report_hash=report_hash)
        if checked['state'] != 'CANDIDATES_REVIEWED':
            return base
        accepted = {}
        for c in checked['admitted']:
            accepted.setdefault(c['observation_id'], []).append(c['role'])
        obs = {o['id']: o for o in report['observations']}
        references = [{'observation_id': oid, 'value': obs[oid]['value'], 'unit': obs[oid]['unit'],
                       'period': obs[oid]['period'], 'matching_roles': sorted(roles),
                       'status': 'ARCHIVE_NUMERIC_ECHO_ONLY'} for oid, roles in sorted(accepted.items())]
        roles = [{'role': role, 'state': submitted.get(role, 'MISSING_ENVELOPE' if stages.get(role, {}).get('status') == 'COMPLETED' else 'STAGE_NOT_COMPLETED'),
                  'admitted_count': sum(c['role'] == role for c in checked['admitted']),
                  'rejected_count': sum(c['role'] == role for c in checked['rejected'])}
                 for role in sorted(expected)]
        incomplete = (any(r['state'] != 'SUBMITTED' for r in roles) or bool(checked['rejected'])
                      or len(references) < checked['eligible_observations'] or report['status'] != 'COMPLETED')
        state = 'NO_ADMITTED_REFERENCES' if not references else 'PARTIAL_REFERENCE_SYNTHESIS' if incomplete else 'REFERENCE_SYNTHESIS'
        payload = {'run_id': run, 'report_hash': report_hash, 'references': references,
                   'disagreements': checked['rejected'], 'roles': roles,
                   'eligible_observations': checked['eligible_observations'],
                   'uncovered_observations': checked['eligible_observations']-len(references),
                   'envelope_hashes': sorted(e['envelope_hash'] for e in envelopes)}
        sha, _ = report_digest(payload)
        return {**base, **payload, 'state': state, 'synthesis_hash': sha,
                'limitations': ['Archive echoes are not independent corroboration.',
                                'Envelope digest and response ID do not authenticate the candidate author.',
                                'No economic inference, free-text synthesis, or automatic approval.']}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, RecursionError):
        return base
