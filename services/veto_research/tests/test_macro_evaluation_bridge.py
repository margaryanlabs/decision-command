import unittest
from hashlib import sha256
from veto_research.evaluation_protocol import ARMS, digest
from veto_research.evaluation_scoring import score
from veto_research.macro_evaluation_bridge import adapt, from_raw

T = 1800000000000
S = sha256(b'fixture-not-real-archive').hexdigest()


def fixture(provider='bls_cpi'):
    if provider == 'bls_cpi':
        url='https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0'
        domain,metric,unit,target='MACRO','CPI_UNADJUSTED_YOY_PERCENT','percent','5.00'
        obs=[{'period':'2025-01','value':'200'},{'period':'2026-01','value':'210'}]
    elif provider == 'ecb_fx':
        url='https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?format=csvdata'
        domain,metric,unit,target='FX','EUR_REFERENCE_FX_CHANGE_PERCENT','percent','10.00'
        obs=[{'period':'2026-01-02','value':'1.00'},{'period':'2026-01-05','value':'1.10'}]
    else:
        url='https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=2026'
        domain,metric,unit,target='RATES','TREASURY_10Y_MINUS_2Y_BPS','bps','-25.00'
        obs=[{'period':'2026-01-05','ten_year_pct':'4.00'},{'period':'2026-01-05','two_year_pct':'4.25'}]
    receipts=[{'provider':provider,'source_url':url,'source_snapshot_sha256':S,'observation':o,'collected_at_ms':T} for o in obs]
    sources=[{'source_hash':digest(r),'available_at_ms':T,'receipt':r} for r in receipts]
    c=dict(case_id='P3_'+provider,domain=domain,as_of_ms=T,question='Calculate the result.',sources=sources,
           gold_facts=[dict(fact_id=metric+suffix,source_hash=s['source_hash']) for suffix,s in zip(('_PRIOR_OR_10Y','_CURRENT_OR_2Y'),sources)],
           gold_numeric=dict(value=target,unit=unit,absolute_tolerance='0.01'),metric=metric,observation_time=obs[-1]['period'],
           historical_vintage_verified=False,availability_basis='ACTUAL_API_SNAPSHOT_COLLECTION_NOT_HISTORICAL_PUBLICATION')
    return dict(version='veto-official-macro-fx-rates-pit-v1',provider=provider,official_url=url,source_snapshot_sha256=S,
                collected_at_ms=T,as_of_ms=T,case_count=1,cases=[c],cases_sha256=digest([c]),historical_vintage_verified=False,grants_execution_authority=False)


def run(p):
    p['cases_sha256']=digest(p['cases'])
    return adapt(p,expected_pack_hash=digest(p))


class BridgeTests(unittest.TestCase):
    def test_three_sources(self):
        for provider,value,unit in [('bls_cpi','5.00','index_points'),('ecb_fx','10.00','USD_per_EUR'),('treasury_yields','-25.00','percent')]:
            with self.subTest(provider=provider):
                p=run(fixture(provider));g=p['labelled_cases'][0]['gold_facts']
                self.assertEqual(g[2]['numeric']['value'],value);self.assertEqual(g[0]['numeric']['unit'],unit)
                self.assertNotIn('gold_facts',str(p['prompts']));self.assertFalse(p['independent_holdout_verified'])
    def test_real_generic_scorer(self):
        packs=[run(fixture(p)) for p in ('bls_cpi','ecb_fx','treasury_yields')]
        cases,prompts,gold=([x for p in packs for x in p[k]] for k in ('cases','prompts','labelled_cases'))
        policy={'tools':'none'};d=dict(frozen_ms=T+1,cases_hash=digest(cases),gold_hash=digest(gold),dev_groups=[],arms={a:'rev1' for a in ARMS},policy_hash=digest(policy))
        r=score(d,cases,[],prompts,gold,[],policy,expected_design_hash=digest(d),as_of_ms=T+2)
        self.assertEqual(r['state'],'NO_SCOREABLE_RESPONSES');self.assertEqual(r['cases'],3)
    def test_changed_gold(self):
        p=fixture();p['cases'][0]['gold_numeric']['value']='6.00'
        with self.assertRaises(ValueError):run(p)
    def test_future_availability(self):
        p=fixture();p['cases'][0]['sources'][0]['available_at_ms']=T+1
        with self.assertRaises(ValueError):run(p)
    def test_snapshot_tamper(self):
        p=fixture();p['source_snapshot_sha256']='a'*64
        with self.assertRaises(ValueError):run(p)
    def test_receipt_tamper(self):
        p=fixture();p['cases'][0]['sources'][0]['receipt']['observation']['value']='201'
        with self.assertRaises(ValueError):run(p)
    def test_fake_source(self):
        p=fixture();p['official_url']='https://example.com/data'
        with self.assertRaises(ValueError):run(p)
    def test_backdated_pack(self):
        p=fixture();p['as_of_ms']=T-1
        with self.assertRaises(ValueError):run(p)
    def test_raw_hash_rejected_before_import(self):
        with self.assertRaises(ValueError):from_raw('bls_cpi',b'raw',collected_at_ms=T,as_of_ms=T,expected_snapshot_sha256='0'*64)
    def test_wrong_period(self):
        p=fixture();s=p['cases'][0]['sources'][0];s['receipt']['observation']['period']='2025-02';s['source_hash']=digest(s['receipt'])
        with self.assertRaises(ValueError):run(p)
    def test_capture_date_bound(self):
        p=fixture();s=p['cases'][0]['sources'][1];s['receipt']['observation']['period']='2030-01';s['source_hash']=digest(s['receipt']);p['cases'][0]['observation_time']='2030-01'
        with self.assertRaises(ValueError):run(p)
    def test_cluster_stable(self):
        p=fixture();a=run(p)['cases'][0]['cluster_hash'];p['cases'][0]['case_id']='OTHER_CASE'
        self.assertEqual(run(p)['cases'][0]['cluster_hash'],a)

if __name__=='__main__':unittest.main()
