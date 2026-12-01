"""Descriptive paired grounded-fact F1 with declared cluster resampling."""
from random import Random
from collections import defaultdict
from math import fsum
from .evaluation_protocol import ARMS, require
from .evaluation_scoring import score
from .finance_benchmark import evaluate_finance_benchmark

REPLICATIONS = 2000
MIN_CLUSTERS = 20


def compare(design, cases, attempts, prompts, labelled_cases, outputs, policy, *, expected_design_hash, as_of_ms):
    bound = score(design, cases, attempts, prompts, labelled_cases, outputs, policy,
                  expected_design_hash=expected_design_hash, as_of_ms=as_of_ms)
    require(type(policy) is dict and type(policy.get('comparisons')) is list and
            1 <= len(policy['comparisons']) <= 15 and type(policy.get('bootstrap_seed')) is int and
            0 <= policy['bootstrap_seed'] < 2**32)
    pairs = []
    for pair in policy['comparisons']:
        require(type(pair) is list and len(pair) == 2 and all(a in ARMS for a in pair) and pair[0] != pair[1])
        require(not any(set(pair) == set(p) for p in pairs))
        pairs.append(pair)
    grouped = defaultdict(list)
    for o in outputs:
        grouped[o['case_id']].append(o)
    values = {}
    for c in labelled_cases:
        cid = c['case_id']
        if grouped[cid]:
            for m in evaluate_finance_benchmark([c], grouped[cid])['models']:
                v = m['metrics']; correct = v['gold_facts'] - v['missing_gold_facts']
                submitted = correct + v['unsupported_claims']
                values[m['model_id'], cid] = 2*correct/(v['gold_facts']+submitted)
    family = len(pairs)
    results = []
    for left, right in pairs:
        counts = [bound['by_arm'][a]['attempts'] for a in (left,right)]
        result = {'challenger':left,'baseline':right,'cases':len(cases),'mean_delta':None,
                  'cluster_interval':None,'state':'HOLD','paired_ok_cases':0}
        result['paired_ok_cases'] = sum((left,c['case_id']) in values and (right,c['case_id']) in values for c in cases)
        if any(x['MISSING'] or not x['OK'] for x in counts):
            results.append(result); continue
        clusters = defaultdict(list)
        for c in cases:
            cid = c['case_id']
            clusters[c['cluster_hash']].append(values.get((left,cid),0.0)-values.get((right,cid),0.0))
        groups = [(fsum(clusters[k]),len(clusters[k])) for k in sorted(clusters)]
        n = len(groups)
        result.update(mean_delta=fsum(s for s,_ in groups)/len(cases), clusters=n,
                      state='DESCRIPTIVE_ONLY' if n >= MIN_CLUSTERS else 'INSUFFICIENT_CLUSTERS')
        if n >= MIN_CLUSTERS:
            rng = Random(policy['bootstrap_seed'])
            draws = []
            for _ in range(REPLICATIONS):
                sample = [groups[rng.randrange(n)] for _ in range(n)]
                draws.append(fsum(s for s,_ in sample)/sum(k for _,k in sample))
            draws.sort()
            tail = .05/(2*family)
            result['cluster_interval'] = [draws[int(tail*REPLICATIONS)],draws[min(REPLICATIONS-1,int((1-tail)*REPLICATIONS))]]
        results.append(result)
    return {'schema':'paired-cluster-descriptive-v1','design_hash':expected_design_hash,
            'endpoint':'CASE_WEIGHTED_GROUNDED_FACT_F1','family_size':family,
            'interval_method':'BONFERRONI_PERCENTILE_CLUSTER_BOOTSTRAP_DESCRIPTIVE',
            'replications':REPLICATIONS,'minimum_declared_clusters':MIN_CLUSTERS,
            'comparisons':results,'quality_claim':'NOT_ESTABLISHED',
            'independent_holdout_verified':False,'cluster_independence_verified':False,
            'production_release_authorized':False,'provider_execution_authorized':False}
