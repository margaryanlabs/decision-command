import unittest
from veto_research.hypothesis_cohort import plan, review, DAY, STEP
from veto_research.hypothesis_book import digest

END=1800000000000//DAY*DAY
CUTOFF=END+STEP+100
SCOPE={"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}


def fixtures(days=3):
    p=plan("BTCUSDT",CUTOFF,days)
    rows=[{"observed_ms":t,"available_ms":t+1,"close":100,"direction":"UP"}
          for t in range(p["cases"][0]["origin_ms"],END+STEP,STEP)]
    def verify(row,symbol,cutoff,objects):
        if row.get("bad"):
            raise ValueError("synthetic invalid artifact")
        t=row["observed_ms"]
        eid=f"{t:064x}"
        b={"version":"hypothesis-book-v1","scope":SCOPE,"evidence_id":eid,
           "origin_ms":t,"known_at_ms":t+1,"expires_ms":t+DAY,"low":90,"high":110,
           "primary_direction":row["direction"],"decision":"WAIT","grants_execution_authority":False}
        b["book_id"]=digest(b)
        brief={"context":SCOPE,"facts":{"close":row["close"]},"evidence":{"id":eid}}
        if not row.get("legacy"):
            brief["hypothesis_book"]=b
        return {"brief":brief,"available_ms":row["available_ms"]}
    return p,rows,verify


class CohortTests(unittest.TestCase):
    def test_fixed_plan_and_all_cases_counted(self):
        p,rows,v=fixtures()
        rows[1]["close"]=111
        rows[24]["direction"]="FLAT"
        r=review(p,rows,None,v)
        self.assertEqual(r["scheduled_cases"],3)
        self.assertEqual(r["paired_cases"],2)
        self.assertEqual(r["counts"]["RESOLVED_ABSTAINED"],1)
        self.assertEqual(r["preferred_matches"],1)
        self.assertEqual(r["fixed_control_matches"],1)
        self.assertEqual(r["paired_match_delta"],0)
        self.assertEqual(r["predictive_skill"],"NOT_ESTABLISHED")
        self.assertFalse(r["training_performed"])

    def test_missing_legacy_and_failed_origins_not_dropped(self):
        p,rows,v=fixtures()
        rows[24]["legacy"]=True
        rows[48]["bad"]=True
        r=review(p,rows[1:],None,v)
        self.assertEqual(r["counts"]["MISSING_ORIGIN"],1)
        self.assertEqual(r["counts"]["MISSING_OR_INVALID_BOOK"],1)
        self.assertEqual(r["counts"]["VERIFICATION_FAILED"],1)
        self.assertEqual(r["paired_cases"],0)
        self.assertIsNone(r["paired_match_delta"])

    def test_case_deadline_excludes_later_backfill(self):
        p,rows,v=fixtures(2)
        rows[1]["available_ms"]=p["cases"][0]["cutoff_ms"]+1
        rows[1]["close"]=111
        r=review(p,rows,None,v)
        self.assertEqual(r["results"][0]["state"],"INCONCLUSIVE_GAP")
        self.assertEqual(r["paired_cases"],1)
        self.assertEqual(r["preferred_matches"],0)

    def test_missing_last_close_remains_pending(self):
        p,rows,v=fixtures(1)
        r=review(p,rows[:-1],None,v)
        self.assertEqual(r["counts"]["PENDING"],1)
        self.assertIsNone(r["paired_match_delta"])

    def test_plan_and_index_validation(self):
        p,rows,v=fixtures(1)
        self.assertEqual(review(p,rows,None,v),review(p,list(reversed(rows)),None,v))
        for invalid in (rows+[rows[0]], [{**rows[0],"available_ms":CUTOFF+1}]):
            with self.assertRaises(ValueError):
                review(p,invalid,None,v)
        p["cases"][0]["cutoff_ms"]+=1
        with self.assertRaises(ValueError):
            review(p,rows,None,v)
        for days in (0,8,True):
            with self.assertRaises(ValueError):
                plan("BTCUSDT",CUTOFF,days)


if __name__=="__main__":
    unittest.main()
