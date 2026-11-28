"""Synthetic first-capture verification; no provider request or actual time claim."""
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import live_sequence_acceptance as ls, market_brief as mb
from veto_research.financial_memory import advance
from veto_research.market import canonical
from veto_research.objects import FilesystemObjects
from test_market_brief import fixture, BASE, STEP

HOUR=BASE+80*STEP
REVISION="a"*40

class LiveSequenceTests(unittest.TestCase):
    def setUp(self):
        self.temp=TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.store=FilesystemObjects(self.temp.name)
        self.report={"version":ls.VERSION,"status":"FIRST_CAPTURED","source_commit":REVISION,
            "observed_ms":HOUR,"source":mb.SOURCE,"previous_receipt":None,"llm_calls":0,
            "training_runs":0,"database_verified":False,"symbols":{}}
        raw=canonical(fixture())
        raw_id=self.store.put(raw)
        for symbol in mb.SYMBOLS:
            b=mb.analyze(symbol,raw,HOUR+100000,HOUR+100100,include_regime=True)
            from veto_research.challenge import evaluate
            from veto_research.hypothesis_book import build
            b["challenge_assessment"]=evaluate(b)
            b["hypothesis_book"]=build(b)
            b["financial_memory"]=advance(b,None)
            b["evolution"]=mb.compare(b,None)
            e=b["evidence"]
            self.report["symbols"][symbol]={"artifact_id":self.store.put(canonical(b)),
                "evidence_id":e["id"],"raw_sha256":raw_id,"completed_ms":HOUR+100200,
                "bar_count":e["bar_count"],"freshness_ms":e["freshness_ms"],
                "memory_counts_now":b["financial_memory"]["counts_now"]}

    def verify(self, hour=HOUR+STEP):
        return ls.verify_first_capture(self.store,self.store.put(canonical(self.report)),REVISION,hour)

    def mutate(self,fn):
        row=self.report["symbols"]["SOLUSDT"]
        b=json.loads(self.store.get(row["artifact_id"]))
        fn(b)
        row["artifact_id"]=self.store.put(canonical(b))

    def test_all_three_complete(self):
        self.assertEqual(self.verify(),self.report)

    def test_rehashed_facts_rejected(self):
        self.mutate(lambda b:b["facts"].update(close=999))
        with self.assertRaisesRegex(ValueError,"computation mismatch"):
            self.verify()

    def test_rehashed_memory_rejected(self):
        self.mutate(lambda b:b["financial_memory"]["active"].clear())
        with self.assertRaisesRegex(ValueError,"memory mismatch"):
            self.verify()

    def test_missing_book_rejected(self):
        self.mutate(lambda b:b.pop("hypothesis_book"))
        with self.assertRaisesRegex(ValueError,"missing activation receipt"):
            self.verify()

    def test_forged_regime_rejected(self):
        self.mutate(lambda b:b["market_regime"].update(trend="FORGED"))
        with self.assertRaisesRegex(ValueError,"activation computation mismatch"):
            self.verify()

    def test_report_metadata_rejected(self):
        self.report["symbols"]["SOLUSDT"]["bar_count"]=99
        with self.assertRaisesRegex(ValueError,"identity mismatch"):
            self.verify()

    def test_not_consecutive_and_late_publication(self):
        with self.assertRaises(ValueError):
            self.verify(HOUR+2*STEP)
        self.report["symbols"]["BTCUSDT"]["completed_ms"]=HOUR+STEP
        with self.assertRaisesRegex(ValueError,"publication"):
            self.verify()

if __name__=="__main__":
    unittest.main()
