import unittest
from veto_research.hypothesis_archive import project,STEP

END=1800000000000//STEP*STEP
ORIGIN=END-24*STEP
SCOPE={"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}

class ArchiveTests(unittest.TestCase):
    def run_case(self, indices, winner_at=None, legacy=False, late=False):
        calls=[]
        def verify(row,symbol,cutoff,objects):
            i=row['i'];calls.append(i)
            b={'context':SCOPE,'facts':{'close':111 if i==winner_at else 100},'evidence':{'id':str(i)}}
            if i==0 and not legacy:b['hypothesis_book']={'origin_ms':ORIGIN,'expires_ms':END}
            return {'brief':b,'available_ms':row['observed_ms']+(STEP if late and i==0 else 1)}
        def evaluate(book,path,*,published_ms,as_of_ms):
            if published_ms>=ORIGIN+STEP:return {'state':'INCONCLUSIVE_GAP'}
            for i,r in enumerate(path,1):
                if r['observed_ms']!=ORIGIN+i*STEP:return {'state':'INCONCLUSIVE_GAP'}
                if r['close']>110:return {'state':'RESOLVED','winner':'UP_FIRST'}
            return {'state':'RESOLVED','winner':'NO_EXIT'} if len(path)==24 else {'state':'PENDING'}
        result=project([{'i':i,'observed_ms':ORIGIN+i*STEP} for i in indices],'BTCUSDT',END,END+10,None,verify,evaluate)
        return result,calls
    def test_early_exit_stops_reads(self):
        r,c=self.run_case(range(25),winner_at=2);self.assertEqual(c,[0,1,2]);self.assertEqual(r['evaluated_ms'],ORIGIN+2*STEP)
        self.assertEqual(r['evaluated_close'],111)
    def test_complete_range(self):
        r,c=self.run_case(range(25));self.assertEqual(len(c),25);self.assertEqual(r['outcome']['winner'],'NO_EXIT');self.assertEqual(r['evaluated_ms'],END)
    def test_gap_not_resolved(self):
        r,c=self.run_case([0,2,3],winner_at=2);self.assertEqual(r['outcome']['state'],'INCONCLUSIVE_GAP');self.assertIsNone(r['evaluated_ms']);self.assertEqual(c,[0,2])
    def test_legacy_and_missing_origin(self):
        for indices,legacy in (([1,2],False),([0,1],True)):
            r,c=self.run_case(indices,legacy=legacy);self.assertEqual(r['status'],'UNAVAILABLE')
    def test_late_publication_stops_reads(self):
        r,c=self.run_case(range(25),late=True);self.assertEqual(c,[0]);self.assertEqual(r['outcome']['state'],'INCONCLUSIVE_GAP')
    def test_pending_missing_final(self):
        r,c=self.run_case(range(24));self.assertEqual(r['outcome']['state'],'PENDING');self.assertIsNone(r['evaluated_close'])

if __name__=='__main__':unittest.main()
