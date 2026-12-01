import copy
import unittest
from hashlib import sha256
from veto_research.evaluation_protocol import ARMS, digest
from veto_research.evaluation_scoring import score
from veto_research.sec_evaluation_bridge import adapt, from_raw

T=1541548800000


def fixture():
    url='https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/us-gaap/Revenues.json'
    sources=[]
    for start,end,value in [('2016-09-25','2017-09-30','229234000000'),('2017-10-01','2018-09-29','265595000000')]:
        r=dict(cik=320193,taxonomy='us-gaap',tag='Revenues',unit='USD',source_url=url,start=start,end=end,
               filed='2018-11-05',accn='0000320193-18-000145',value=value,form='10-K')
        sources.append(dict(source_hash=digest(r),available_at_ms=T,receipt=r))
    c=dict(case_id='SEC_0000320193_Revenues_2018',domain='EQUITIES',as_of_ms=T,question='Calculate annual growth.',sources=sources,
           gold_facts=[dict(fact_id=f,source_hash=s['source_hash']) for f,s in zip(('PRIOR_FY_VALUE','CURRENT_FY_VALUE'),sources)],
           gold_numeric=dict(value='15.86',unit='percentage_points',absolute_tolerance='0.01'),historical_asof_verified=False)
    return dict(version='veto-sec-pit-revenue-v1',source='SEC_EDGAR_COMPANYCONCEPT',cik=320193,concept='Revenues',source_url=url,
                source_snapshot_sha256=sha256(b'fixture-not-raw').hexdigest(),as_of_ms=T,collected_at_ms=T+1,case_count=1,cases=[c],case_sha256=digest([c]))


class BridgeTests(unittest.TestCase):
    def setUp(self):self.pack=fixture()
    def run_bridge(self):
        self.pack['case_sha256']=digest(self.pack['cases'])
        return adapt(self.pack,expected_pack_hash=digest(self.pack))
    def test_public_fixture(self):
        p=self.run_bridge();g=p['labelled_cases'][0]['gold_facts'];self.assertEqual(g[2]['numeric']['value'],'15.86')
        self.assertEqual(len(g),3);self.assertFalse(p['independent_holdout_verified']);self.assertFalse(p['historical_asof_verified'])
        self.assertNotIn('15.86',str(p['prompts']));self.assertNotIn('gold_facts',str(p['prompts']))
    def test_scoring_integration(self):
        p=self.run_bridge();policy={'tools':'none'};design=dict(frozen_ms=T+1,cases_hash=digest(p['cases']),gold_hash=digest(p['labelled_cases']),dev_groups=[],arms={a:'rev1' for a in ARMS},policy_hash=digest(policy))
        out=score(design,p['cases'],[],p['prompts'],p['labelled_cases'],[],policy,expected_design_hash=digest(design),as_of_ms=T+2)
        self.assertEqual(out['state'],'NO_SCOREABLE_RESPONSES')
    def test_pinned_pack(self):
        h=digest(self.pack);self.pack['concept']='Other'
        with self.assertRaises(ValueError):adapt(self.pack,expected_pack_hash=h)
    def test_numeric_gold_tamper(self):
        self.pack['cases'][0]['gold_numeric']['value']='20.00'
        with self.assertRaises(ValueError):self.run_bridge()
    def test_source_tamper(self):
        self.pack['cases'][0]['sources'][0]['receipt']['value']='1'
        with self.assertRaises(ValueError):self.run_bridge()
    def test_future_source(self):
        self.pack['cases'][0]['sources'][0]['available_at_ms']=T+1
        with self.assertRaises(ValueError):self.run_bridge()
    def test_forged_availability(self):
        self.pack['cases'][0]['sources'][0]['available_at_ms']=T-86400000
        with self.assertRaises(ValueError):self.run_bridge()
    def test_reordered_sources(self):
        self.pack['cases'][0]['sources'].reverse()
        with self.assertRaises(ValueError):self.run_bridge()
    def test_duplicate_case(self):
        self.pack['cases'].append(copy.deepcopy(self.pack['cases'][0]));self.pack['case_count']=2
        with self.assertRaises(ValueError):self.run_bridge()
    def test_raw_checksum_rejected_before_import(self):
        with self.assertRaises(ValueError):from_raw(b'fixture',cik=320193,tag='Revenues',as_of_ms=T,collected_at_ms=T+1,expected_snapshot_sha256='0'*64)
    def test_issuer_cluster_stable(self):
        a=self.run_bridge()['cases'][0]['cluster_hash'];self.pack['cases'][0]['case_id']='SEC_OTHER_YEAR'
        self.assertEqual(self.run_bridge()['cases'][0]['cluster_hash'],a)

if __name__=='__main__':unittest.main()
