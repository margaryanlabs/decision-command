import hashlib
import json
import sys
import unittest
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import patch, Mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import veto_research
from veto_research.sentinel_spot_archive import project_indexed_flow, read_index, STEP, SOURCE, load_indexed_flow, ArchiveUnavailable


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.end = 1796464800000
        self.now = self.end+3000
        self.data = {}
        self.raw = self.put([[self.end-STEP,"100","110","90","105","10",self.end-1,"1000",100,"6","600","0"]])
        self.artifact = {"kind":"VETO_MARKET_BRIEF","version":"market-brief-v1","mode":"RULE_BASED",
            "context":{"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","timeframe":"1h","quote":"USDT"},
            "evidence":{"id":"a"*64,"raw_sha256":self.raw,"source":SOURCE,"observation_time_ms":self.end,
                        "request_time_ms":self.end+100,"ingestion_time_ms":self.end+200},
            "facts":{},"hypothesis":{},"decision":"WAIT","timeframe_alignment":"ALIGNED"}
        self.row = {"symbol":"BTCUSDT","state":"complete","source_commit":"b"*40,
            "artifact_id":self.put(self.artifact),"evidence_id":"a"*64,"raw_sha256":self.raw,
            "observed_ms":self.end,"available_ms":self.end+1000}
        self.grant = {"sourceId":SOURCE,"symbol":"BTCUSDT","observationKind":"AGGRESSOR_FLOW_WINDOW",
            "research":True,"rightsReceiptId":"fixture","validFrom":self.end-STEP,"validUntil":self.now+1000}

    def put(self, data):
        raw = json.dumps(data).encode()
        h = hashlib.sha256(raw).hexdigest()
        self.data[h] = raw
        return h

    def get(self, checksum, *, max_bytes):
        return self.data[checksum]

    def run_flow(self, row=None, grant=None, cutoff=None, rebuild=None):
        return project_indexed_flow(self.row if row is None else row, self,
            self.grant if grant is None else grant, "BTCUSDT", self.end,
            self.now if cutoff is None else cutoff, self.now, 5000,
            rebuild=rebuild or (lambda *args: self.artifact))

    def test_verified_inputs_and_clocks(self):
        v = self.run_flow()
        self.assertEqual((v["feature"]["buy"],v["feature"]["sell"]),(600,400))
        self.assertEqual(v["receipt"]["availableAt"],self.row["available_ms"])
        self.assertEqual(v["receipt"]["observedAt"],self.end+200)
        self.assertIsNone(v["sourcePublicationAt"])
        self.assertFalse(v["commercialReady"])
        self.assertFalse(v["tradeAuthorized"])

    def test_reject_bad_index(self):
        for patch in ({"state":"reserved"},{"symbol":"ETHUSDT"},{"available_ms":self.now+1},
                      {"raw_sha256":"not-a-hash"},{"evidence_id":"c"*64},{"observed_ms":self.end-STEP}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.run_flow({**self.row,**patch})

    def test_cutoff_and_grant(self):
        with self.assertRaises(ValueError):
            self.run_flow(cutoff=self.end)
        for patch in ({"sourceId":"binance_usdm"},{"validFrom":self.end-1},
                      {"validUntil":self.now},{"research":False},{"symbol":"ETHUSDT"}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.run_flow(grant={**self.grant,**patch})

    def test_object_and_recomputation(self):
        with self.assertRaises(ValueError):
            self.run_flow(rebuild=lambda *args:{**self.artifact,"facts":{"price":1}})
        self.data[self.raw] = b"tampered"
        with self.assertRaises(ValueError):
            self.run_flow()

    def test_loader_preflight_and_read_only_order(self):
        calls = []
        row = self.row
        class Conn:
            def execute(inner, sql, args=None):
                calls.append((sql.strip().split()[0].upper(), args))
                return inner
            def fetchone(inner):
                return row
        @contextmanager
        def session():
            calls.append(("SESSION", None))
            yield Conn()
        db = SimpleNamespace(session=session)
        store_factory = Mock(return_value=self)
        rebuild = Mock(return_value=self.artifact)
        modules = {"veto_research.db":db,
                   "veto_research.objects":SimpleNamespace(configured_objects=store_factory),
                   "veto_research.market_brief":SimpleNamespace(analyze=rebuild)}
        def load(grant=None):
            return load_indexed_flow("BTCUSDT",self.end,self.now,self.now,5000,
                                     self.grant if grant is None else grant)
        with (patch.dict(sys.modules,modules),
              patch.object(veto_research,"db",db,create=True),
              patch.object(veto_research,"market_brief",modules["veto_research.market_brief"],create=True),
              patch.object(veto_research,"objects",modules["veto_research.objects"],create=True),
              patch.dict("os.environ",{"VETO_MARKET_BRIEF_SOURCE_APPROVED":"true"})):
            with self.assertRaisesRegex(ArchiveUnavailable,"RIGHTS_NOT_ADMITTED"):
                load({**self.grant,"research":False})
            self.assertEqual(calls,[])
            store_factory.assert_not_called()
            row = None
            with self.assertRaisesRegex(ArchiveUnavailable,"NO_COMPLETED_OBSERVATION"):
                load()
            self.assertEqual(calls,[("SESSION",None),("SET",None),("SELECT",("BTCUSDT",self.end))])
            store_factory.assert_not_called()
            row = {**self.row,"available_ms":self.now+1}
            with self.assertRaises(ValueError):
                load()
            store_factory.assert_not_called()
            row = self.row
            v = load()
            self.assertEqual(v["feature"]["buy"],600)
            store_factory.assert_called_once()
            rebuild.assert_called_once()
        with patch.dict("os.environ",{"VETO_MARKET_BRIEF_SOURCE_APPROVED":"false"}):
            with self.assertRaisesRegex(ArchiveUnavailable,"SOURCE_APPROVAL_REQUIRED"):
                load()

    def test_read_index_is_scoped_select(self):
        class Conn:
            def execute(self, sql, args):
                assert "state='complete'" in sql and "where symbol=%s and observed_ms=%s" in sql
                assert sql.lstrip().startswith("select")
                assert args == ("BTCUSDT",1796464800000)
                return self
            def fetchone(self):
                return {"state":"complete"}
        self.assertEqual(read_index(Conn(),"BTCUSDT",self.end),{"state":"complete"})
        with self.assertRaises(ValueError):
            read_index(Conn(),"OTHER",self.end)


if __name__ == "__main__":
    unittest.main()
