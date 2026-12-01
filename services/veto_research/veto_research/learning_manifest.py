"""ADV-012A: offline split-lineage admission, not a training or promotion engine."""
from .hypothesis_book import digest, identity, stamp

VERSION = 'controlled-learning-manifest-v1'
SPLITS = ('TRAIN', 'DEV', 'HOLDOUT')
FIELDS = {'sample_id', 'cluster_id', 'split', 'observed_ms', 'feature_available_ms',
          'label_observed_ms', 'label_available_ms', 'source_hashes', 'label_hash'}
MAX_ROWS = 5000


def review(manifest, expected_hash, cutoff_ms):
    """Trusted offline manifest, public research data only; no raw sample contents.

    The manifest can describe a split but cannot establish the origin, privacy,
    or accuracy of its labels or completeness of its source lineage.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'reason_codes': [],
            'training_authorized': False, 'promotion_authorized': False,
            'grants_execution_authority': False, 'independent_holdout_verified': False}
    try:
        if (not stamp(cutoff_ms) or not identity(expected_hash) or type(manifest) is not dict
                or set(manifest) != {'version', 'scope', 'embargo_ms', 'rows'}
                or manifest['version'] != VERSION or manifest['scope'] != 'PUBLIC_RESEARCH_ONLY'
                or type(manifest['embargo_ms']) is not int or not 3600000 <= manifest['embargo_ms'] <= 30*86400000
                or type(manifest['rows']) is not list or not 1 <= len(manifest['rows']) <= MAX_ROWS):
            return base
        rows = manifest['rows']; seen = set(); groups = {s: set() for s in SPLITS}
        sources = {s: set() for s in SPLITS}; parts = {s: [] for s in SPLITS}
        for r in rows:
            if (type(r) is not dict or set(r) != FIELDS or r['split'] not in SPLITS
                    or not all(identity(r[k]) for k in ('sample_id', 'cluster_id', 'label_hash'))
                    or r['sample_id'] in seen or type(r['source_hashes']) is not list
                    or not 1 <= len(r['source_hashes']) <= 16
                    or not all(identity(x) for x in r['source_hashes'])
                    or len(set(r['source_hashes'])) != len(r['source_hashes'])):
                return base
            times = [r[k] for k in ('observed_ms', 'feature_available_ms', 'label_observed_ms', 'label_available_ms')]
            if not all(stamp(t) for t in times) or not times[0] <= times[1] < times[2] <= times[3] <= cutoff_ms:
                return {**base, 'state': 'QUARANTINED', 'reason_codes': ['INVALID_SAMPLE_CHRONOLOGY']}
            seen.add(r['sample_id']); s = r['split']; parts[s].append(r)
            groups[s].add(r['cluster_id']); sources[s].update([*r['source_hashes'], r['label_hash']])
        if digest(manifest) != expected_hash:
            return base
        reasons = []
        if any(not parts[s] for s in SPLITS): reasons.append('MISSING_SPLIT')
        for i, s in enumerate(SPLITS):
            for t in SPLITS[i+1:]:
                if groups[s] & groups[t] and 'CLUSTER_OVERLAP' not in reasons: reasons.append('CLUSTER_OVERLAP')
                if sources[s] & sources[t] and 'SOURCE_OR_LABEL_OVERLAP' not in reasons: reasons.append('SOURCE_OR_LABEL_OVERLAP')
                if parts[s] and parts[t] and max(r['label_available_ms'] for r in parts[s])+manifest['embargo_ms'] > min(r['observed_ms'] for r in parts[t]):
                    if 'TEMPORAL_EMBARGO_VIOLATION' not in reasons: reasons.append('TEMPORAL_EMBARGO_VIOLATION')
        return {**base, 'state': 'QUARANTINED' if reasons else 'MANIFEST_CONTRACT_CHECKED',
                'reason_codes': reasons, 'manifest_hash': expected_hash,
                'split_counts': {s: len(parts[s]) for s in SPLITS},
                'cluster_counts': {s: len(groups[s]) for s in SPLITS},
                'as_of_ms': cutoff_ms, 'source_truth_verified_here': False,
                'privacy_verified_here': False, 'sample_sufficiency_verified_here': False,
                'next_step': 'REPAIR_MANIFEST' if reasons else 'INDEPENDENT_LINEAGE_AND_LABEL_AUDIT'}
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError, RecursionError):
        return base
