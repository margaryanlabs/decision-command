import copy
import unittest
import test_financial_knowledge_graph as f
from veto_research.knowledge_navigation import explore
from veto_research import hypothesis_book as hb


class NavigationTests(unittest.TestCase):
    def setUp(self):
        self.pairs=[f.fixture(0),f.fixture(1,book=False),f.fixture(2,'ETHUSDT',book=False)]
        self.rows=[p[0] for p in self.pairs]; self.records={p[0]['artifact_id']:p[1] for p in self.pairs}
        self.root=self.rows[0]['evidence_id'];self.calls=[]
        self.cutoff=f.END+3*hb.STEP
    def verify(self,row,symbol,cutoff,objects):
        self.calls.append(row['evidence_id']);return self.records[row['artifact_id']]
    def run_case(self,rows=None,root=None,depth=2,cutoff=None):
        return explore(self.rows if rows is None else rows,self.root if root is None else root,
                       self.cutoff if cutoff is None else cutoff,None,depth=depth,verify=self.verify)
    def price(self,p):
        b=self.pairs[1][1]['brief'];b['facts']['close']=p;b['facts']['range_high_24h']=max(110,p)
        b['facts']['range_low_24h']=min(90,p);b['hypothesis']['confirmation']['threshold']=max(110,p)
        b['hypothesis']['invalidation']['threshold']=min(90,p)
    def test_navigation_and_pending(self):
        r=self.run_case();self.assertEqual(r['state'],'NAVIGATED');self.assertEqual(r['outcome_state'],'PENDING')
        self.assertEqual(len(self.calls),3);self.assertIsNone(r['outcome_relation'])
        self.assertFalse(any(n.get('symbol')=='ETHUSDT' for n in r['nodes']))
    def test_resolved_separate(self):
        self.price(111);before=copy.deepcopy(self.records);r=self.run_case()
        self.assertEqual(r['outcome_state'],'RESOLVED');self.assertEqual(r['outcome']['winner'],'UP_FIRST')
        self.assertEqual(r['outcome_relation']['to'],'observation:'+self.rows[1]['evidence_id'])
        self.assertEqual(r['outcome_relation']['available_ms'],self.rows[1]['available_ms'])
        self.assertFalse(r['outcome_relation_in_source_graph']);self.assertEqual(before,self.records)
        self.assertTrue(all(n['status']=='UNPROVEN' for n in r['nodes'] if n['kind']=='SCENARIO'))
    def test_gap_not_resolution(self):
        row,record=f.fixture(2,book=False);self.records[row['artifact_id']]=record
        r=self.run_case([self.rows[0],row]);self.assertEqual(r['outcome_state'],'INCONCLUSIVE_GAP')
        self.assertIsNone(r['outcome_relation'])
    def test_legacy_no_book(self):
        r=self.run_case(root=self.rows[1]['evidence_id']);self.assertEqual(r['outcome_state'],'NO_PUBLISHED_BOOK');self.assertIsNone(r['outcome'])
    def test_order_and_depth(self):
        self.assertEqual(self.run_case(),self.run_case(list(reversed(self.rows))))
        a=self.run_case(depth=1);b=self.run_case(depth=3);self.assertLess(len(a['nodes']),len(b['nodes']))
    def test_invalid_and_future(self):
        self.assertEqual(self.run_case(depth=True)['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(root='f'*64)['state'],'ORIGIN_NOT_FOUND')
        self.assertEqual(self.run_case(cutoff=f.END)['state'],'UNAVAILABLE')
    def test_no_exit_needs_all_24(self):
        pairs=[f.fixture(i,book=False) for i in range(1,25)]
        rows=[self.rows[0]]+[p[0] for p in pairs];self.records.update({p[0]['artifact_id']:p[1] for p in pairs})
        r=self.run_case(rows,cutoff=f.END+25*hb.STEP);self.assertEqual(r['outcome']['winner'],'NO_EXIT')
        self.assertEqual(r['outcome']['path_rows_read'],24)
        r=self.run_case(rows[:-1],cutoff=f.END+27*hb.STEP);self.assertEqual(r['outcome_state'],'INCONCLUSIVE_GAP')
    def test_no_authority_and_subgraph_hash(self):
        r=self.run_case();self.assertEqual(r['subgraph_hash'],hb.digest({'nodes':r['nodes'],'edges':r['edges']}))
        self.assertFalse(r['grants_execution_authority']);self.assertEqual(r['causal_claim'],'NOT_ESTABLISHED')

if __name__=='__main__': unittest.main()
