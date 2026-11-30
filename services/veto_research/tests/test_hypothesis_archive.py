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

class ReplayReceiptTests(unittest.TestCase):
    """Synthetic closed observations; actual evaluator, stub artifact reader."""
    def run_replay(self, closes, direction="UP", *, late=False, missing=()):
        from veto_research.hypothesis_book import digest, evaluate_path
        book={"version":"hypothesis-book-v1","scope":SCOPE,"evidence_id":"a"*64,
              "origin_ms":ORIGIN,"known_at_ms":ORIGIN+1,"expires_ms":END,
              "low":90,"high":110,"primary_direction":direction,
              "decision":"WAIT","grants_execution_authority":False}
        book["book_id"]=digest(book)
        rows=[{"i":i,"observed_ms":ORIGIN+i*STEP} for i in range(len(closes)+1) if i not in missing]
        def verify(row,symbol,cutoff,objects):
            i=row["i"]
            brief={"context":SCOPE,"facts":{"close":closes[i-1] if i else 100},
                   "evidence":{"id":f"{i:064x}" if i else book["evidence_id"]}}
            if not i:
                brief["hypothesis_book"]=book
            return {"brief":brief,"available_ms":row["observed_ms"]+(STEP if late and not i else 1)}
        return project(rows,"BTCUSDT",END,END+10,None,verify,evaluate_path)

    def test_frozen_preference_and_fixed_control_on_first_exit(self):
        r=self.run_replay([100,111,89])["replay"]
        self.assertEqual(r["winner"],"UP_FIRST")
        self.assertEqual(r["path_rows_read"],2)
        self.assertEqual(r["path_evidence_ids"],[f"{i:064x}" for i in (1,2)])
        self.assertTrue(r["preferred_match"])
        self.assertFalse(r["fixed_control_match"])
        self.assertEqual(r["comparison_state"],"SINGLE_PAIRED_CASE")
        self.assertEqual(r["predictive_skill"],"NOT_ESTABLISHED")
        self.assertFalse(r["training_performed"])

    def test_no_exit_requires_complete_path_and_abstention_is_not_prediction(self):
        r=self.run_replay([100]*24)["replay"]
        self.assertEqual(r["winner"],"NO_EXIT")
        self.assertFalse(r["preferred_match"])
        self.assertTrue(r["fixed_control_match"])
        r=self.run_replay([100]*24,direction="FLAT")["replay"]
        self.assertEqual(r["comparison_state"],"NOT_SCORED")
        self.assertIsNone(r["preferred_match"])
        self.assertIsNone(r["fixed_control_match"])

    def test_gaps_late_publication_and_pending_are_not_scored(self):
        for result in (self.run_replay([100,111],missing=(1,)),
                       self.run_replay([111],late=True),
                       self.run_replay([100]*23)):
            r=result["replay"]
            self.assertEqual(r["comparison_state"],"NOT_SCORED")
            self.assertIsNone(r["preferred_match"])
            self.assertIsNone(r["fixed_control_match"])
            self.assertIsNone(r["winner"])

    def test_fingerprint_reproducible_and_sensitive_to_consumed_price(self):
        a=self.run_replay([100,111])["replay"]
        b=self.run_replay([100,111])["replay"]
        c=self.run_replay([101,111])["replay"]
        self.assertEqual(a,b)
        self.assertNotEqual(a["path_fingerprint"],c["path_fingerprint"])
        self.assertEqual(a["origin_evidence_id"],"a"*64)


if __name__=='__main__':unittest.main()
