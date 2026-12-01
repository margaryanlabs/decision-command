"""Adapt existing SEC growth cases to the generic evaluator. Candidate-only."""
from hashlib import sha256
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal, localcontext, ROUND_HALF_EVEN
from .evaluation_protocol import digest, require, sha, stamp
from .finance_benchmark import validate_case

VERSION = 'veto-sec-pit-revenue-v1'


def from_raw(raw, *, cik, tag, as_of_ms, collected_at_ms, expected_snapshot_sha256):
    require(type(raw) is bytes and 0 < len(raw) <= 12*1024*1024 and
            sha(expected_snapshot_sha256) and sha256(raw).hexdigest() == expected_snapshot_sha256)
    from .sec_pit_benchmark import build_growth_cases
    pack = build_growth_cases(raw, cik=cik, tag=tag, as_of_ms=as_of_ms, collected_at_ms=collected_at_ms)
    return adapt(pack, expected_pack_hash=digest(pack))


def adapt(pack, *, expected_pack_hash):
    """Accept a pinned candidate pack, not proof of original source or independent labels."""
    require(type(pack) is dict and sha(expected_pack_hash) and digest(pack) == expected_pack_hash and
            pack.get('version') == VERSION and pack.get('source') == 'SEC_EDGAR_COMPANYCONCEPT' and
            sha(pack.get('source_snapshot_sha256')) and stamp(pack.get('as_of_ms')) and
            stamp(pack.get('collected_at_ms')) and pack['as_of_ms'] <= pack['collected_at_ms'] and
            type(pack.get('cik')) is int and 1 <= pack['cik'] <= 9999999999 and
            type(pack.get('concept')) is str and type(pack.get('cases')) is list and
            1 <= len(pack['cases']) <= 250 and pack.get('case_count') == len(pack['cases']) and
            digest(pack['cases']) == pack.get('case_sha256'))
    cases, prompts, labels = [], [], []
    seen = set()
    cluster = digest({'issuer_scheme':'SEC_CIK','issuer':pack['cik']})
    for c in pack['cases']:
        require(c['case_id'] not in seen and c['domain'] == 'EQUITIES' and c['as_of_ms'] == pack['as_of_ms'] and
                c['historical_asof_verified'] is False and type(c['question']) is str and
                type(c['sources']) is list and len(c['sources']) == 2)
        seen.add(c['case_id'])
        sources = []
        amounts, periods = [], []
        for s in c['sources']:
            require(set(s) == {'source_hash','available_at_ms','receipt'} and sha(s['source_hash']) and
                    digest(s['receipt']) == s['source_hash'] and stamp(s['available_at_ms']) and
                    s['available_at_ms'] <= c['as_of_ms'])
            r = s['receipt']
            require(r['cik'] == pack['cik'] and r['tag'] == pack['concept'] and r['unit'] == 'USD' and
                    r['taxonomy'] == 'us-gaap' and r['source_url'] == pack['source_url'] and
                    type(r['value']) is str and r['value'].isdigit() and 1 <= len(r['value']) <= 24)
            start, end, filed = (date.fromisoformat(r[k]) for k in ('start','end','filed'))
            available = int(datetime.combine(filed+timedelta(days=2),time.min,UTC).timestamp()*1000)
            require(330 <= (end-start).days <= 399 and end <= filed and available == s['available_at_ms'] and
                    r['form'] in ('10-K','10-K/A'))
            periods.append((start,end))
            amounts.append(Decimal(r['value']))
            sources.append({'source_hash':s['source_hash'],'available_at_ms':s['available_at_ms'],'payload':r})
        prior, current = sources
        require(periods[0][1] < periods[1][0] and 330 <= (periods[1][1]-periods[0][1]).days <= 399)
        require(prior['source_hash'] != current['source_hash'] and amounts[0] > 0 and amounts[1] >= 0 and
                c['gold_facts'] == [{'fact_id':'PRIOR_FY_VALUE','source_hash':prior['source_hash']},
                                    {'fact_id':'CURRENT_FY_VALUE','source_hash':current['source_hash']}])
        with localcontext() as ctx:
            ctx.prec = 64
            growth = ((amounts[1]-amounts[0])/amounts[0]*100).quantize(Decimal('0.01'), rounding=ROUND_HALF_EVEN)
        require(c['gold_numeric'] == {'value':str(growth),'unit':'percentage_points','absolute_tolerance':'0.01'})
        bundle = {'kind':'SEC_GROWTH_INPUTS','prior_source_hash':prior['source_hash'],
                  'current_source_hash':current['source_hash']}
        sources.append({'source_hash':digest(bundle),'available_at_ms':max(s['available_at_ms'] for s in sources),'payload':bundle})
        fact_specs = [('PRIOR_FY_VALUE',prior['source_hash'],str(amounts[0]),'USD','0'),
                      ('CURRENT_FY_VALUE',current['source_hash'],str(amounts[1]),'USD','0'),
                      ('ANNUAL_GROWTH',digest(bundle),str(growth),'percentage_points','0.01')]
        label = {'case_id':c['case_id'],'domain':'EQUITIES','as_of_ms':c['as_of_ms'],'sources':sources,
                 'gold_facts':[{'fact_id':f,'source_hash':h,'numeric':{'value':v,'unit':u,'abs_tolerance':t}}
                               for f,h,v,u,t in fact_specs], 'expected_action':'RESEARCH'}
        prompt = {'case_id':c['case_id'],'domain':'EQUITIES','as_of_ms':c['as_of_ms'],
                  'question':c['question']+' Report both USD inputs and annual percentage change, citing each indicated source.',
                  'response_schema':{'facts':[{'fact_id':f,'source_hash':h,'unit':u} for f,h,_,u,_ in fact_specs]}}
        validate_case(label)
        cases.append({'case_id':c['case_id'],'cluster_hash':cluster,'prompt_hash':digest(prompt),
                      'source_hash':digest(sources),'as_of_ms':c['as_of_ms']})
        prompts.append(prompt); labels.append(label)
    return {'classification':'SEC_CANDIDATE_ONLY','source_snapshot_sha256':pack['source_snapshot_sha256'],
            'cases':cases,'prompts':prompts,'labelled_cases':labels,'historical_asof_verified':False,
            'independent_holdout_verified':False,'production_release_authorized':False}
