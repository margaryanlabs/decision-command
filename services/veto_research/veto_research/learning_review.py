"""ADV-012B: offline candidate review packet, not model promotion."""
from datetime import datetime
from math import fsum, isfinite
from . import learning_manifest, model_development
from .hypothesis_book import digest, identity, stamp

VERSION = 'controlled-learning-review-v1'
FIELDS = {'version', 'candidate_id', 'artifact_hash', 'baseline_artifact_hash', 'manifest_hash',
          'trainer_id', 'reviewer_id', 'frozen_ms', 'reviewed_ms', 'verdict', 'predictions'}
PRED = {'sample_id', 'outcome', 'candidate_probability', 'baseline_probability', 'predicted_ms'}


def _prob(v):
    return type(v) in (int, float) and isfinite(v) and 0 <= v <= 1


def review(row, manifest, manifest_hash, receipt, receipt_hash, cutoff_ms):
    """Trusted offline records only; declared authors and timestamps are not authenticated."""
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'reason_codes': [],
            'training_authorized': False, 'promotion_authorized': False,
            'grants_execution_authority': False, 'independent_review_verified_here': False,
            'artifact_bytes_verified_here': False, 'prospective_predictions_verified_here': False}
    def hold(code):
        return {**base, 'state': 'HOLD', 'reason_codes': [code]}
    try:
        if not stamp(cutoff_ms) or not identity(receipt_hash):
            return base
        candidate = model_development.assess_candidate(row)
        if candidate['status'] in ('REVOKED', 'REJECTED'):
            return {**base, 'state': 'STOP_AND_ARCHIVE', 'reason_codes': [candidate['status']]}
        if candidate['status'] == 'HOLD':
            return {**base, 'state': 'HOLD', 'reason_codes': candidate['reason_codes']}
        created = row['created_at']
        if not isinstance(created, datetime) or created.utcoffset() is None or created.timestamp()*1000 > cutoff_ms:
            return hold('REGISTRY_CLOCK_INVALID')
        checked = learning_manifest.review(manifest, manifest_hash, cutoff_ms)
        if checked['state'] != 'MANIFEST_CONTRACT_CHECKED':
            return hold('MANIFEST_NOT_CLEARED')
        if row['evidence'].get('learning_manifest_hash') != manifest_hash:
            return hold('PASSPORT_MANIFEST_LINK_MISSING')
        if (type(receipt) is not dict or set(receipt) != FIELDS or receipt['version'] != VERSION
                or receipt['candidate_id'] != row['id'] or receipt['artifact_hash'] != row['artifact']
                or receipt['manifest_hash'] != manifest_hash or not identity(receipt['baseline_artifact_hash'])
                or receipt['baseline_artifact_hash'] == row['artifact']
                or not all(identity(receipt[k]) for k in ('trainer_id', 'reviewer_id'))
                or receipt['trainer_id'] == receipt['reviewer_id']
                or not all(stamp(receipt[k]) for k in ('frozen_ms', 'reviewed_ms'))
                or not receipt['frozen_ms'] < receipt['reviewed_ms'] <= cutoff_ms
                or receipt['reviewed_ms'] < created.timestamp()*1000
                or receipt['verdict'] not in ('REVIEW_REQUESTED', 'REJECTED')
                or type(receipt['predictions']) is not list or len(receipt['predictions']) > learning_manifest.MAX_ROWS):
            return hold('RECEIPT_BINDING_INVALID')
        train = [r for r in manifest['rows'] if r['split'] == 'TRAIN']
        development = [r for r in manifest['rows'] if r['split'] == 'DEV']
        holdout = {r['sample_id']: r for r in manifest['rows'] if r['split'] == 'HOLDOUT'}
        metrics = candidate['metrics']
        if (metrics['train_n'] != len(train) or metrics['holdout_n'] != len(holdout)
                or metrics['train_stop_ms'] != max(r['observed_ms'] for r in train)
                or metrics['holdout_start_ms'] != min(r['observed_ms'] for r in holdout.values())
                or metrics['holdout_stop_ms'] != max(r['observed_ms'] for r in holdout.values())
                or not max(r['label_available_ms'] for r in train+development) <= receipt['frozen_ms'] < metrics['holdout_start_ms']
                or receipt['reviewed_ms'] < max(r['label_available_ms'] for r in holdout.values())):
            return hold('SPLIT_OR_FREEZE_MISMATCH')
        if len(receipt['predictions']) != len(holdout):
            return hold('INCOMPLETE_PAIRED_HOLDOUT')
        seen, losses, baseline_losses = set(), [], []
        for p in receipt['predictions']:
            if (type(p) is not dict or set(p) != PRED or not identity(p['sample_id'])
                    or p['sample_id'] in seen or p['sample_id'] not in holdout
                    or type(p['outcome']) is not int or p['outcome'] not in (0, 1)
                    or not all(_prob(p[k]) for k in ('candidate_probability', 'baseline_probability'))
                    or not stamp(p['predicted_ms'])):
                return hold('INVALID_PAIRED_PREDICTION')
            r = holdout[p['sample_id']]
            if (digest({'sample_id': p['sample_id'], 'outcome': p['outcome']}) != r['label_hash']
                    or not max(receipt['frozen_ms'], r['feature_available_ms']) <= p['predicted_ms'] < r['label_observed_ms']):
                return hold('LABEL_OR_PREDICTION_CLOCK_MISMATCH')
            seen.add(p['sample_id'])
            losses.append((p['candidate_probability']-p['outcome'])**2)
            baseline_losses.append((p['baseline_probability']-p['outcome'])**2)
        if digest(receipt) != receipt_hash:
            return hold('RECEIPT_HASH_MISMATCH')
        brier, baseline = fsum(losses)/len(holdout), fsum(baseline_losses)/len(holdout)
        if abs(brier-metrics['brier']) > 1e-8 or abs(baseline-metrics['baseline_brier']) > 1e-8:
            return hold('RECOMPUTED_METRIC_MISMATCH')
        if receipt['verdict'] == 'REJECTED':
            return {**base, 'state': 'STOP_AND_ARCHIVE', 'reason_codes': ['DECLARED_REVIEW_REJECTION']}
        if brier >= baseline:
            return hold('NO_RECOMPUTED_IMPROVEMENT')
        packet = {'candidate_id': row['id'], 'artifact_hash': row['artifact'], 'manifest_hash': manifest_hash,
                  'receipt_hash': receipt_hash, 'baseline_artifact_hash': receipt['baseline_artifact_hash'],
                  'registry_status': candidate['status'], 'holdout_count': len(holdout),
                  'brier': brier, 'baseline_brier': baseline, 'as_of_ms': cutoff_ms}
        return {**base, **packet, 'packet_hash': digest(packet), 'state': 'REVIEW_PACKET_CHECKED',
                'reason_codes': ['INDEPENDENT_AUTHENTICATION_AND_ARTIFACT_AUDIT_REQUIRED']}
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError, OSError, RecursionError):
        return base
