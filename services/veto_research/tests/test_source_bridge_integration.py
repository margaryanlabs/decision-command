"""Raw-format DEV integration tests; no live HTTP or independent model scoring."""
import json
import unittest
from hashlib import sha256

from veto_research.evaluation_protocol import ARMS, digest
from veto_research.evaluation_scoring import score
from veto_research import macro_evaluation_bridge as macro
from veto_research import sec_evaluation_bridge as sec

T = 1800000000000
SEC_ASOF = 1541548800000


def sec_raw():
    rows = []
    for start, end, value in [('2016-09-25','2017-09-30',229234000000),
                              ('2017-10-01','2018-09-29',265595000000)]:
        rows.append(dict(start=start,end=end,val=value,fp='FY',form='10-K',
                         filed='2018-11-05',accn='0000320193-18-000145'))
    return json.dumps(dict(cik=320193,taxonomy='us-gaap',tag='Revenues',
                           entityName='Apple Inc.',units={'USD':rows})).encode()


def macro_raw(provider):
    if provider == 'bls_cpi':
        return json.dumps({'status':'REQUEST_SUCCEEDED','Results':{'series':[
            {'seriesID':'CUUR0000SA0','data':[{'year':'2025','period':'M01','value':'200'},
                                            {'year':'2026','period':'M01','value':'210'}]}]}}).encode()
    if provider == 'ecb_fx':
        return (b'FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\n'
                b'D,USD,EUR,SP00,A,2026-01-02,1.00\nD,USD,EUR,SP00,A,2026-01-05,1.10\n')
    if provider == 'treasury_yields':
        return (b'<feed><entry><properties><NEW_DATE>2026-01-05T00:00:00</NEW_DATE>'
                b'<BC_10YEAR>4.00</BC_10YEAR><BC_2YEAR>4.25</BC_2YEAR>'
                b'</properties></entry></feed>')
    raise ValueError('unsupported fixture')


def load_sec():
    raw = sec_raw()
    return sec.from_raw(raw,cik=320193,tag='Revenues',as_of_ms=SEC_ASOF,
                        collected_at_ms=T,expected_snapshot_sha256=sha256(raw).hexdigest())


def load_macro(provider, as_of=T):
    raw = macro_raw(provider)
    return macro.from_raw(provider,raw,collected_at_ms=T,as_of_ms=as_of,
                          expected_snapshot_sha256=sha256(raw).hexdigest(),year=2026)


class SourceBridgeIntegrationTests(unittest.TestCase):
    def test_sec_raw(self):
        result = load_sec()
        self.assertEqual(result['labelled_cases'][0]['gold_facts'][2]['numeric']['value'],'15.86')
        self.assertEqual(result['source_snapshot_sha256'],sha256(sec_raw()).hexdigest())
        self.assertFalse(result['historical_asof_verified'])

    def test_bls_raw(self):
        result = load_macro('bls_cpi')
        self.assertEqual(result['labelled_cases'][0]['gold_facts'][2]['numeric']['value'],'5.00')

    def test_ecb_raw(self):
        result = load_macro('ecb_fx')
        self.assertEqual(result['labelled_cases'][0]['gold_facts'][2]['numeric']['value'],'10.00')

    def test_treasury_raw(self):
        result = load_macro('treasury_yields')
        self.assertEqual(result['labelled_cases'][0]['gold_facts'][2]['numeric']['value'],'-25.00')

    def test_macro_backdate(self):
        with self.assertRaises(ValueError):
            load_macro('bls_cpi',T-1)

    def test_sec_early_cutoff(self):
        raw=sec_raw()
        with self.assertRaises(ValueError):
            sec.from_raw(raw,cik=320193,tag='Revenues',as_of_ms=SEC_ASOF-1,
                         collected_at_ms=T,expected_snapshot_sha256=sha256(raw).hexdigest())

    def test_combined_admission(self):
        packets=[load_sec()]+[load_macro(p) for p in ('bls_cpi','ecb_fx','treasury_yields')]
        cases,prompts,gold=([x for p in packets for x in p[k]] for k in ('cases','prompts','labelled_cases'))
        policy={'tools':'none'}
        design=dict(frozen_ms=T+1,cases_hash=digest(cases),gold_hash=digest(gold),dev_groups=[],
                    arms={a:'fixture-revision' for a in ARMS},policy_hash=digest(policy))
        result=score(design,cases,[],prompts,gold,[],policy,expected_design_hash=digest(design),as_of_ms=T+2)
        self.assertEqual(result['cases'],4)
        self.assertEqual(result['state'],'NO_SCOREABLE_RESPONSES')
        self.assertEqual({g['domain'] for g in gold},{'EQUITIES','MACRO','FX','RATES'})
        self.assertTrue(all(a['metrics'] is None for a in result['by_arm'].values()))
        self.assertFalse(result['independent_holdout_verified'])


if __name__=='__main__':
    unittest.main()
