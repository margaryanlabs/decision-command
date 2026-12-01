"""Offline custody checks for a frozen evaluation; no independent truth claim."""
import hmac
from hashlib import sha256
from .evaluation_protocol import digest, require, sha, ident, stamp
from .evaluation_scoring import score


def mac(key, statement):
    require(type(key) is bytes and len(key) >= 32)
    return hmac.new(key, digest(statement).encode('ascii'), sha256).hexdigest()


def review(design, cases, prompts, labelled_cases, policy, receipts, *,
           expected_design_hash, as_of_ms, custodian_key, reviewer_key):
    """Keys must be supplied by independently controlled trusted evaluator services.

    A symmetric MAC proves key possession, not real identity, legal rights or gold truth.
    No case contents or secrets in returned report. No execution or release authority.
    """
    require(type(custodian_key) is bytes and type(reviewer_key) is bytes and
            len(custodian_key) >= 32 and len(reviewer_key) >= 32 and
            not hmac.compare_digest(custodian_key, reviewer_key))
    score(design, cases, [], prompts, labelled_cases, [], policy,
          expected_design_hash=expected_design_hash, as_of_ms=as_of_ms)
    require(type(policy) is dict)
    dev_sources, dev_prompts = policy.get('dev_source_hashes'), policy.get('dev_prompt_content_hashes')
    for values in (dev_sources, dev_prompts):
        require(type(values) is list and len(values) <= 100000 and
                all(sha(v) for v in values) and len(set(values)) == len(values))
    dev_sources, dev_prompts = set(dev_sources), set(dev_prompts)
    clusters = {c['case_id']: c['cluster_hash'] for c in cases}
    source_clusters, prompt_clusters = {}, {}
    for c in labelled_cases:
        cluster = clusters[c['case_id']]
        for source in c['sources']:
            key = source['source_hash']
            require(key not in dev_sources and source_clusters.get(key, cluster) == cluster)
            source_clusters[key] = cluster
    for p in prompts:
        key = digest({'question':p['question'], 'response_schema':p['response_schema']})
        cluster = clusters[p['case_id']]
        require(key not in dev_prompts and prompt_clusters.get(key, cluster) == cluster)
        prompt_clusters[key] = cluster
    require(type(receipts) is dict and set(receipts) == {'CUSTODIAN','REVIEWER'})
    actors = set()
    for role, key in (('CUSTODIAN',custodian_key),('REVIEWER',reviewer_key)):
        r = receipts[role]
        require(type(r) is dict and set(r) == {'statement','mac'} and sha(r['mac']))
        s = r['statement']
        require(type(s) is dict and set(s) == {'role','actor','design_hash','signed_ms',
                'rights_reviewed','labels_reviewed','clusters_reviewed'} and
                s['role'] == role and ident(s['actor']) and s['actor'] not in actors and
                s['design_hash'] == expected_design_hash and stamp(s['signed_ms']) and
                s['signed_ms'] <= design['frozen_ms'] and
                all(s[k] is True for k in ('rights_reviewed','labels_reviewed','clusters_reviewed')) and
                hmac.compare_digest(r['mac'],mac(key,s)))
        actors.add(s['actor'])
    return {'schema':'evaluation-custody-v1','design_hash':expected_design_hash,
            'state':'DECLARED_CUSTODY_CHECKS_PASS','cases':len(cases),
            'declared_clusters':len(set(clusters.values())),
            'exact_source_hashes':len(source_clusters),'exact_prompt_content_hashes':len(prompt_clusters),
            'receipt_macs_verified':True,'independent_holdout_verified':False,
            'legal_rights_independently_verified':False,'cluster_independence_verified':False,
            'quality_claim':'NOT_ESTABLISHED','production_release_authorized':False,
            'provider_execution_authorized':False}
