from dataclasses import asdict, replace
import unittest
from test_causal_diagnostics import END, NOW, STEP, fixture
from veto_research.causal_falsification import Design, H, review
from veto_research.hypothesis_book import digest


class FalsificationTests(unittest.TestCase):
    def setUp(self):
        self.a,x=fixture('BTCUSDT','a');self.b,y=fixture('ETHUSDT','b')
        self.records={'a'*64:x,'b'*64:y};self.calls=[]
        self.design=Design('e'*64,END-H,'BTCUSDT','ETHUSDT',1.,END-3*H-STEP)
        for k in self.records:
            self.records[k]['closes']={END+i*STEP:100. for i in range(-80,1)}
    def verify(self,row,symbol,cutoff,objects,*,include_closes):
        self.calls.append((symbol,cutoff));return self.records[row['artifact_id']]
    def run_case(self,d=None,sha=None,cutoff=NOW):
        d=self.design if d is None else d
        return review(d,digest(asdict(d)) if sha is None else sha,self.a,self.b,cutoff,None,verify=self.verify)
    def test_fixed_windows_and_clean_controls(self):
        r=self.run_case();self.assertEqual(r['state'],'NO_CHECKED_CONTROL_WARNING')
        self.assertEqual([w['end_ms'] for w in r['windows']],[END-2*H,END-H,END]);self.assertEqual(r['post_minus_pre_relative_return_pp'],0)
        self.assertEqual(len(self.calls),2)
    def test_known_post_contrast(self):
        self.records['a'*64]['closes'][END]=110.
        r=self.run_case();self.assertAlmostEqual(r['post_minus_pre_relative_return_pp'],10);self.assertEqual(r['warning_codes'],[])
        self.assertFalse(r['conclusion_allowed'])
    def test_pre_and_placebo_warning(self):
        self.records['a'*64]['closes'][END-H]=110.
        r=self.run_case();self.assertEqual(r['state'],'CONTROL_WARNING');self.assertEqual(r['warning_codes'],['PRE_EVENT_RELATIVE_MOVE','PLACEBO_CONTRAST'])
    def test_pending_without_read(self):
        self.assertEqual(self.run_case(cutoff=END-1)['state'],'PENDING_WINDOW');self.assertEqual(self.calls,[])
    def test_late_design_or_hash(self):
        self.assertEqual(self.run_case(replace(self.design,declared_committed_ms=END-2*H))['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(sha='f'*64)['state'],'UNAVAILABLE');self.assertEqual(self.calls,[])
    def test_missing_earlier_window(self):
        self.records['a'*64]['closes'].pop(END-70*STEP)
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')
    def test_invalid_tolerance(self):
        for v in (True,0,float('inf'),21):
            d=replace(self.design,tolerance_pp=v)
            self.assertEqual(self.run_case(d,sha='a'*64)['state'],'UNAVAILABLE')
    def test_no_causal_authority(self):
        r=self.run_case();self.assertEqual(r['verdict'],'NOT_CAUSALLY_IDENTIFIED');self.assertFalse(r['prospective_commitment_verified_here']);self.assertFalse(r['grants_execution_authority'])
    def test_source_mismatch(self):
        self.records['b'*64]['brief']['evidence']['raw_sha256']='f'*64
        self.assertEqual(self.run_case()['state'],'UNAVAILABLE')

if __name__=='__main__':unittest.main()
