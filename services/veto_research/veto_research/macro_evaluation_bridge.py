"""Adapt existing official macro packs to the shared candidate evaluation format."""
from datetime import UTC, date, datetime
from decimal import Decimal, localcontext, ROUND_HALF_EVEN
from hashlib import sha256
import re
from .evaluation_protocol import digest, require, sha, stamp
from .finance_benchmark import validate_case

VERSION = 'veto-official-macro-fx-rates-pit-v1'
SPECS = {
    'bls_cpi': ('MACRO', 'CPI_UNADJUSTED_YOY_PERCENT', ('value', 'value'), 'index_points', 'percent'),
    'ecb_fx': ('FX', 'EUR_REFERENCE_FX_CHANGE_PERCENT', ('value', 'value'), None, 'percent'),
    'treasury_yields': ('RATES', 'TREASURY_10Y_MINUS_2Y_BPS', ('ten_year_pct', 'two_year_pct'), 'percent', 'bps'),
}


def from_raw(source, raw, *, collected_at_ms, as_of_ms, expected_snapshot_sha256, currency='USD', year=2026):
    require(type(raw) is bytes and 0 < len(raw) <= 6*1024*1024 and sha(expected_snapshot_sha256) and
            sha256(raw).hexdigest() == expected_snapshot_sha256)
    from .official_macro_evidence import build_pack
    pack = build_pack(source, raw, collected_at_ms=collected_at_ms, as_of_ms=as_of_ms, currency=currency, year=year)
    return adapt(pack, expected_pack_hash=digest(pack))


def adapt(pack, *, expected_pack_hash):
    require(type(pack) is dict and sha(expected_pack_hash) and digest(pack) == expected_pack_hash and
            pack.get('version') == VERSION and pack.get('provider') in SPECS and
            sha(pack.get('source_snapshot_sha256')) and stamp(pack.get('collected_at_ms')) and
            stamp(pack.get('as_of_ms')) and pack['collected_at_ms'] <= pack['as_of_ms'] and
            pack.get('historical_vintage_verified') is False and pack.get('grants_execution_authority') is False and
            type(pack.get('cases')) is list and len(pack['cases']) == pack.get('case_count') == 1 and
            digest(pack['cases']) == pack.get('cases_sha256'))
    provider, url = pack['provider'], pack['official_url']
    domain, metric, keys, unit, result_unit = SPECS[provider]
    require(type(url) is str)
    if provider == 'bls_cpi':
        require(url == 'https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0')
    elif provider == 'ecb_fx':
        match = re.fullmatch(r'https://data-api\.ecb\.europa\.eu/service/data/EXR/D\.(USD|GBP|CHF|JPY)\.EUR\.SP00\.A\?format=csvdata', url)
        require(match is not None)
        unit = match[1] + '_per_EUR'
    else:
        match = re.fullmatch(r'https://home\.treasury\.gov/resource-center/data-chart-center/interest-rates/pages/xml\?data=daily_treasury_yield_curve&field_tdr_date_value=(\d{4})',url)
        require(match is not None and 1990 <= int(match[1]) <= 2100)
    c = pack['cases'][0]
    require(c['domain'] == domain and c['metric'] == metric and c['as_of_ms'] == pack['as_of_ms'] and
            c['historical_vintage_verified'] is False and
            c['availability_basis'] == 'ACTUAL_API_SNAPSHOT_COLLECTION_NOT_HISTORICAL_PUBLICATION' and
            type(c['question']) is str and 0 < len(c['question']) <= 16000 and
            type(c['sources']) is list and len(c['sources']) == 2)
    sources, amounts, periods = [], [], []
    capture_date = datetime.fromtimestamp(pack['collected_at_ms']/1000, UTC).date()
    for key, s in zip(keys, c['sources']):
        require(set(s) == {'source_hash','available_at_ms','receipt'} and
                s['source_hash'] == digest(s['receipt']) and s['available_at_ms'] == pack['collected_at_ms'])
        r = s['receipt']
        require(set(r) == {'provider','source_url','source_snapshot_sha256','observation','collected_at_ms'} and
                r['provider'] == provider and r['source_url'] == url and
                r['source_snapshot_sha256'] == pack['source_snapshot_sha256'] and
                r['collected_at_ms'] == pack['collected_at_ms'])
        o = r['observation']
        require(set(o) == {'period',key} and type(o[key]) is str and
                re.fullmatch(r'-?[0-9]{1,24}(?:\.[0-9]{1,18})?',o[key]) is not None and type(o['period']) is str)
        period = o['period']
        require(re.fullmatch(r'\d{4}-\d{2}' if provider == 'bls_cpi' else r'\d{4}-\d{2}-\d{2}',period) is not None)
        day = date.fromisoformat(period+'-01' if provider=='bls_cpi' else period)
        require(day <= capture_date)
        if provider == 'treasury_yields':
            require(day.year == int(match[1]))
        v = Decimal(o[key])
        lo, hi = {'bls_cpi':(Decimal('1'),Decimal('10000')), 'ecb_fx':(Decimal('0.000001'),Decimal('1000000')),
                  'treasury_yields':(Decimal('-10'),Decimal('50'))}[provider]
        require(lo <= v <= hi)
        amounts.append(v); periods.append(day)
        sources.append({'source_hash':s['source_hash'],'available_at_ms':s['available_at_ms'],'payload':r})
    require(sources[0]['source_hash'] != sources[1]['source_hash'] and c['observation_time'] == c['sources'][1]['receipt']['observation']['period'])
    if provider == 'bls_cpi':
        require(periods[1].year == periods[0].year+1 and periods[1].month == periods[0].month)
    elif provider == 'ecb_fx':
        require(periods[0] < periods[1])
    else:
        require(periods[0] == periods[1])
    with localcontext() as ctx:
        ctx.prec = 64
        v = (amounts[0]-amounts[1])*100 if provider=='treasury_yields' else (amounts[1]/amounts[0]-1)*100
        target = str(v.quantize(Decimal('0.01'),rounding=ROUND_HALF_EVEN))
    ids = (metric+'_PRIOR_OR_10Y',metric+'_CURRENT_OR_2Y')
    require(c['gold_facts'] == [{'fact_id':f,'source_hash':s['source_hash']} for f,s in zip(ids,sources)] and
            c['gold_numeric'] == {'value':target,'unit':result_unit,'absolute_tolerance':'0.01'})
    bundle = {'kind':'DERIVED_MACRO_INPUTS','metric':metric,'input_hashes':[s['source_hash'] for s in sources]}
    sources.append({'source_hash':digest(bundle),'available_at_ms':pack['collected_at_ms'],'payload':bundle})
    specs = [(f,s['source_hash'],str(v),unit,'0') for f,s,v in zip(ids,sources,amounts)]
    specs.append((metric,digest(bundle),target,result_unit,'0.01'))
    label = {'case_id':c['case_id'],'domain':domain,'as_of_ms':c['as_of_ms'],'sources':sources,
             'gold_facts':[{'fact_id':f,'source_hash':h,'numeric':{'value':v,'unit':u,'abs_tolerance':t}} for f,h,v,u,t in specs],
             'expected_action':'RESEARCH'}
    prompt = {'case_id':c['case_id'],'domain':domain,'as_of_ms':c['as_of_ms'],
              'question':c['question']+' Report both input values and the derived result, using the specified evidence identifiers.',
              'response_schema':{'facts':[{'fact_id':f,'source_hash':h,'unit':u} for f,h,_,u,_ in specs]}}
    validate_case(label)
    # One conservative cluster per provider: different captures are not independent events.
    case = {'case_id':c['case_id'],'cluster_hash':digest({'macro_provider':provider}),
            'prompt_hash':digest(prompt),'source_hash':digest(sources),'as_of_ms':c['as_of_ms']}
    return {'classification':'OFFICIAL_MACRO_CANDIDATE_ONLY','source_snapshot_sha256':pack['source_snapshot_sha256'],
            'cases':[case],'prompts':[prompt],'labelled_cases':[label],'historical_vintage_verified':False,
            'independent_holdout_verified':False,'production_release_authorized':False}
