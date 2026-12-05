"""Integration fixture using actual Native Research analysis and object storage.

Run in the existing research QA environment with its installed dependencies:
python -m unittest discover -s services/veto_research/tests -p 'test_sentinel_spot_filesystem.py' -v
No external network, database writes, source approval or real market claim.
"""
import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.market import canonical
from veto_research.market_brief import analyze, STEP, SOURCE
from veto_research.objects import FilesystemObjects
from veto_research.sentinel_spot_archive import project_indexed_flow

END = 1796464800000
NOW = END + 3000


class FilesystemIntegrationTests(unittest.TestCase):
    def test_real_analysis_and_object_readback(self):
        # 80 contiguous closed hourly synthetic bars. One intentionally open
        # bar at END must never enter the historical closed-hour flow.
        bars = []
        for i in range(81):
            start = END - (80-i)*STEP
            price = 100+i
            bars.append([start,str(price),str(price+2),str(price-1),
                         str(price+1),"10",start+STEP-1,"1000",100,"6","600","0"])
        bars[-1][10] = "999"
        raw = json.dumps(bars).encode()
        with TemporaryDirectory() as path:
            objects = FilesystemObjects(path)
            raw_id = objects.put(raw)
            brief = analyze("BTCUSDT",raw,END+100,END+200)
            artifact_id = objects.put(canonical(brief))
            row = {"symbol":"BTCUSDT","state":"complete","source_commit":"b"*40,
                   "artifact_id":artifact_id,"evidence_id":brief["evidence"]["id"],
                   "raw_sha256":raw_id,"observed_ms":END,"available_ms":END+1000}
            grant = {"sourceId":SOURCE,"symbol":"BTCUSDT","observationKind":"AGGRESSOR_FLOW_WINDOW",
                     "research":True,"rightsReceiptId":"fixture-only","validFrom":END-STEP,"validUntil":NOW+1000}
            def run(index=row):
                return project_indexed_flow(index,objects,grant,"BTCUSDT",END,NOW,NOW,5000,rebuild=analyze)
            result = run()
            self.assertEqual((result["feature"]["buy"],result["feature"]["sell"]),(600,400))
            self.assertEqual(result["receipt"]["availableAt"],END+1000)
            self.assertEqual(result["receipt"]["rawDataHash"],raw_id)
            self.assertEqual(brief["evidence"]["bar_count"],80)
            self.assertFalse(result["commercialReady"])
            forged = {**brief,"facts":{**brief["facts"],"close":999}}
            with self.assertRaisesRegex(ValueError,"source recomputation mismatch"):
                run({**row,"artifact_id":objects.put(canonical(forged))})
            (Path(path)/raw_id).write_bytes(b"corrupt synthetic object")
            with self.assertRaises(ValueError):
                run()


if __name__ == "__main__":
    unittest.main()
