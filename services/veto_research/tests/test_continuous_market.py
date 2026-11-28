import json
import os
from contextlib import contextmanager
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import httpx
from veto_research import continuous_market as cm, market_brief as mb
from veto_research.objects import FilesystemObjects
from test_market_brief import BASE, fixture


class FakeDB:
    """Simulated SQL responses; not a Postgres/RLS certification."""
    def __init__(self):
        self.rows = {}
    @contextmanager
    def session(self):
        yield self
    def execute(self, sql, args):
        sql = " ".join(sql.split())
        result = None
        if sql.startswith("insert into genesis.market_observations"):
            symbol, hour, revision = args
            key = (symbol,hour)
            if key not in self.rows:
                self.rows[key] = {"state":"reserved","revision":revision}
                result = {"observed_ms":hour}
        elif sql.startswith("select artifact_id"):
            symbol,hour = args
            matches = [(t,r) for (s,t),r in self.rows.items()
                       if s==symbol and t<hour and r["state"]=="complete"]
            if matches:
                stamp, record = max(matches,key=lambda x:x[0])
                result = {"artifact_id":record["artifact_id"], "available_ms":stamp+cm.SETTLE_MS}
        elif "set state='complete'" in sql:
            artifact, evidence, raw, elapsed, symbol, hour = args
            row = self.rows[(symbol,hour)]
            if row["state"]=="reserved":
                row.update(state="complete",artifact_id=artifact,evidence_id=evidence)
                result = {"observed_ms":hour}
        elif "set state='failed'" in sql:
            code, elapsed, symbol, hour = args
            row = self.rows[(symbol,hour)]
            if row["state"]=="reserved":
                row.update(state="failed",failure_code=code)
        else:
            raise AssertionError(sql)
        return type("Cursor",(),{"fetchone":lambda self:result})()


class ContinuousTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"VETO_CONTINUOUS_MARKET_ENABLED":"true",
                                          "VETO_MARKET_BRIEF_SOURCE_APPROVED":"true"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.db = FakeDB()
        self.hour = BASE+80*mb.STEP
        self.now = self.hour+cm.SETTLE_MS
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.objects = FilesystemObjects(self.temp.name)
        self.calls = 0

    def client(self, offset=0, status=200):
        def handle(request):
            self.calls += 1
            return httpx.Response(status,content=json.dumps(fixture(offset=offset)).encode())
        return httpx.Client(transport=httpx.MockTransport(handle))

    def observe(self, symbol="BTCUSDT", offset=0, status=200):
        with self.client(offset,status) as client:
            return cm.observe_one(symbol,self.hour,"a"*40,self.objects,client,
                                  session=self.db.session,clock=lambda:self.now)

    def test_dual_flag_and_settle(self):
        with patch.dict(os.environ,{"VETO_MARKET_BRIEF_SOURCE_APPROVED":"false"}):
            self.assertEqual(self.observe(),"DISABLED")
        self.now = self.hour+100
        self.assertEqual(self.observe(),"HOUR_CHANGED")
        self.assertEqual(self.calls,0)
        self.assertEqual(self.db.rows,{})

    def test_persist_restart_dedup_and_evolution(self):
        self.assertEqual(self.observe(),"COMPLETE")
        first = self.db.rows[("BTCUSDT",self.hour)]["artifact_id"]
        self.assertEqual(self.observe(),"ALREADY_RESERVED")
        self.hour += mb.STEP
        self.now += mb.STEP
        self.assertEqual(self.observe(offset=1),"COMPLETE")
        artifact = self.db.rows[("BTCUSDT",self.hour)]["artifact_id"]
        second = json.loads(self.objects.get(artifact))
        self.assertEqual(second["evolution"]["status"],"COMPARED")
        self.assertEqual(second["evolution"]["previous_evidence_id"],
                         json.loads(self.objects.get(first))["evidence"]["id"])
        self.assertEqual(self.calls,2)

    def test_failure_and_abandoned_reservation_no_retry(self):
        self.assertEqual(self.observe(status=429),"FAILED")
        self.assertEqual(self.db.rows[("BTCUSDT",self.hour)]["failure_code"],"SOURCE_HTTP")
        self.assertEqual(self.observe(),"ALREADY_RESERVED")
        self.db.rows[("ETHUSDT",self.hour)]={"state":"reserved"}
        self.assertEqual(self.observe("ETHUSDT"),"ALREADY_RESERVED")
        self.assertEqual(self.calls,1)
        self.assertEqual(self.observe("SOLUSDT"),"COMPLETE")

    def test_throttle_and_three_assets_per_hour(self):
        monotonic_now=[0.]
        loop=cm.ObservationLoop(self.objects,"a"*40,clock=lambda:self.now,
            timer=lambda:monotonic_now[0],session=self.db.session,
            client_factory=lambda **kwargs:self.client())
        self.assertEqual(loop.tick(),"COMPLETE")
        self.assertEqual(loop.tick(),"THROTTLED")
        for t in (30.,60.):
            monotonic_now[0]=t
            self.assertEqual(loop.tick(),"COMPLETE")
        monotonic_now[0]=90.
        self.assertEqual(loop.tick(),"HOUR_DONE")
        self.assertEqual(self.calls,3)

    def test_db_unavailable_no_source_calls(self):
        @contextmanager
        def broken():
            raise RuntimeError("schema missing")
            yield
        loop=cm.ObservationLoop(self.objects,"a"*40,clock=lambda:self.now,
            session=broken,client_factory=lambda **kwargs:self.client())
        self.assertEqual(loop.tick(),"UNAVAILABLE")
        self.assertEqual(self.calls,0)


if __name__=="__main__":
    unittest.main()
