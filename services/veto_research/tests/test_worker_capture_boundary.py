"""Selected actual worker functions; fake object store, DB and replay dependencies."""
import ast
from contextlib import contextmanager
import copy
import hashlib
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import Mock, patch

SOURCE = Path(__file__).resolve().parents[1] / "veto_research" / "continuous_market.py"
STEP = 3600000
HOUR = 1800000000000 // STEP * STEP
FIELDS = ("kind", "version", "mode", "context", "facts", "evidence", "hypothesis", "decision", "timeframe_alignment")


class WorkerCaptureTests(unittest.TestCase):
    def setUp(self):
        self.raw = b"fixture"
        self.digest = lambda raw: hashlib.sha256(raw).hexdigest()
        self.evidence = {"raw_sha256":self.digest(self.raw), "request_time_ms":HOUR+90000,
                         "ingestion_time_ms":HOUR+90100, "id":"a"*64, "bar_count":100,
                         "freshness_ms":90100}
        self.rebuilt = {k:"fixture" for k in FIELDS}
        self.rebuilt.update(evidence=self.evidence, context={"instrument":"BTCUSDT"}, decision="WAIT")
        self.result = {**copy.deepcopy(self.rebuilt), "artifact_id":"b"*64,
                       "evolution":{"status":"NO_PREVIOUS_OBSERVATION"},
                       "financial_memory":{"active":[],"resolved_now":[],"missing_hourly_observations":0}}
        self.store = Mock(); self.store.get.return_value = self.raw
        self.analyze = Mock(return_value=self.rebuilt)
        self.verify = Mock(); self.readback = Mock()
        pkg = ModuleType("_worker_fixture"); pkg.__path__ = []
        modules = {pkg.__name__:pkg}
        for name, attrs in (("market",{"digest":self.digest}), ("activation_receipt",{"verify":self.verify}),
                            ("capture_integrity",{"verify_current_capture":self.readback}),
                            ("scenario_sentinel",{"enabled":lambda:False})):
            mod = ModuleType(pkg.__name__+"."+name); mod.__dict__.update(attrs)
            modules[mod.__name__] = mod; setattr(pkg,name,mod)
        p = patch.dict(sys.modules, modules); p.start(); self.addCleanup(p.stop)
        self.prior = None
        self.complete = Mock(); self.fail = Mock(); self.reserve = Mock(return_value=True)
        self.run = Mock(return_value=self.result)
        @contextmanager
        def session(): yield Mock()
        self.session = session
        env = dict(globals(), __package__=pkg.__name__, db=SimpleNamespace(session=session),
                   mb=SimpleNamespace(MAX_BYTES=1000,STEP=STEP,now_ms=lambda:HOUR+100000,
                                      scope=lambda symbol:None,analyze=self.analyze,run=self.run),
                   monotonic=lambda:0., enabled=lambda:True, target_hour=lambda now:HOUR,
                   reserve=self.reserve, previous=lambda *args:self.prior, complete=self.complete, fail=self.fail,
                   httpx=SimpleNamespace(HTTPError=type("HTTPError",(Exception,),{})), log=Mock())
        nodes = [n for n in ast.parse(SOURCE.read_text()).body if isinstance(n,ast.FunctionDef)
                 and n.name in ("verify_worker_capture","observe_one")]
        self.assertEqual(len(nodes),2)
        exec(compile(ast.Module(body=nodes,type_ignores=[]),str(SOURCE),"exec"),env)
        self.check = env["verify_worker_capture"]; self.observe = env["observe_one"]

    def tick(self):
        return self.observe("BTCUSDT",HOUR,"c"*40,self.store,Mock(),session=self.session,clock=lambda:HOUR+100000)

    def test_valid_first_publication(self):
        self.assertEqual(self.tick(),"COMPLETE")
        self.verify.assert_called_once_with(self.result,self.rebuilt,require_all=True)
        self.readback.assert_called_once_with(self.store,self.result,self.rebuilt,None)
        self.complete.assert_called_once(); self.fail.assert_not_called()

    def test_prior_publication_time_forwarded(self):
        self.prior = {"artifact_id":"d"*64,"evidence_id":"e"*64,"available_ms":HOUR-100}
        self.assertEqual(self.tick(),"COMPLETE")
        self.readback.assert_called_once_with(self.store,self.result,self.rebuilt,{**self.prior,"completed_ms":HOUR-100})

    def test_corrupt_source_never_completes(self):
        self.store.get.return_value = b"corrupt"
        self.assertEqual(self.tick(),"FAILED")
        self.complete.assert_not_called(); self.analyze.assert_not_called()
        self.assertEqual(self.fail.call_args.args[3],"EVIDENCE_REJECTED")

    def test_replayed_facts_mismatch_never_completes(self):
        self.result["facts"] = {"close":999}
        self.assertEqual(self.tick(),"FAILED")
        self.complete.assert_not_called(); self.readback.assert_not_called()

    def test_derived_and_memory_mismatch_never_complete(self):
        for verifier in (self.verify,self.readback):
            with self.subTest(verifier=verifier):
                verifier.side_effect = ValueError("mismatch")
                self.assertEqual(self.tick(),"FAILED")
                self.complete.assert_not_called()
                verifier.side_effect = None

    def test_duplicate_reservation_does_not_acquire(self):
        self.reserve.return_value = False
        self.assertEqual(self.tick(),"ALREADY_RESERVED")
        self.run.assert_not_called(); self.store.get.assert_not_called()


if __name__ == "__main__": unittest.main()
