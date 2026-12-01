"""Bind frozen evaluation content to the existing offline financial scorer."""
from .evaluation_protocol import ARMS, audit, digest, require
from .finance_benchmark import validate_case, evaluate_finance_benchmark


def score(design, cases, attempts, prompts, labelled_cases, outputs, policy, *, expected_design_hash, as_of_ms):
    protocol = audit(design, cases, attempts, expected_design_hash=expected_design_hash, as_of_ms=as_of_ms)
    require(digest(policy) == design['policy_hash'])
    require(type(labelled_cases) is list and len(labelled_cases) == len(cases) and
            digest(labelled_cases) == design['gold_hash'])
    require(type(prompts) is list and len(prompts) == len(cases))
    index = {c['case_id']: c for c in cases}
    gold_ids, prompt_ids = set(), set()
    gold_domains = {}
    for case in labelled_cases:
        validated = validate_case(case)
        cid = validated['case_id']
        require(cid in index and cid not in gold_ids and case['as_of_ms'] == index[cid]['as_of_ms'])
        require(set(case) <= {'case_id','domain','as_of_ms','sources','gold_facts','expected_action'})
        gold_ids.add(cid)
        gold_domains[cid] = case['domain']
        require(digest(case['sources']) == index[cid]['source_hash'])
        for source in case['sources']:
            require(set(source) == {'source_hash','available_at_ms','payload'} and
                    digest(source['payload']) == source['source_hash'])
    for prompt in prompts:
        require(type(prompt) is dict and set(prompt) == {'case_id','domain','as_of_ms','question','response_schema'})
        cid = prompt['case_id']
        require(cid in index and cid not in prompt_ids and prompt['domain'] == gold_domains[cid] and
                prompt['as_of_ms'] == index[cid]['as_of_ms'] and digest(prompt) == index[cid]['prompt_hash'] and
                type(prompt['question']) is str and 0 < len(prompt['question']) <= 16000 and
                type(prompt['response_schema']) is dict)
        prompt_ids.add(cid)
    require(gold_ids == prompt_ids == set(index))
    successful = {(a['arm'], a['case_id']): a['output_hash'] for a in attempts if a['status'] == 'OK'}
    require(type(outputs) is list and len(outputs) == len(successful))
    seen = set()
    for output in outputs:
        require(type(output) is dict and set(output) == {'model_id','case_id','action','claims'})
        key = (output['model_id'], output['case_id'])
        require(key in successful and key not in seen and digest(output) == successful[key])
        seen.add(key)
        require(type(output['claims']) is list and all(type(c) is dict and
                set(c) in ({'fact_id','source_hash'}, {'fact_id','source_hash','numeric'}) for c in output['claims']))
    require(seen == set(successful))
    # The original scorer includes absent cases in recall/action denominators.
    # Entirely unanswered arms are represented explicitly, not fabricated as responses.
    scored = evaluate_finance_benchmark(labelled_cases, outputs) if outputs else None
    metrics = {m['model_id']: m for m in scored['models']} if scored else {}
    by_arm = {arm: {'attempts': protocol['by_arm'][arm],
                   'metrics': metrics.get(arm),
                   'response_coverage': protocol['by_arm'][arm]['OK']/len(cases)} for arm in ARMS}
    return {'schema':'bound-finance-scoring-v1','design_hash':expected_design_hash,
            'state':'CONTENT_BOUND_DESCRIPTIVE_ONLY' if outputs else 'NO_SCOREABLE_RESPONSES',
            'cases':len(cases),'by_arm':by_arm,'scorer_version':scored['version'] if scored else None,
            'independent_holdout_verified':False,'receipt_origin_authenticated':False,
            'tool_budget_verified':False,'quality_claim':'NOT_ESTABLISHED',
            'production_release_authorized':False,'provider_execution_authorized':False}
