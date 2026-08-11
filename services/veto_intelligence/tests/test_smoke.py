import importlib.util
import pathlib
import unittest
from datetime import datetime, timezone

ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("veto_smoke",ROOT/"smoke.py")
SMOKE=importlib.util.module_from_spec(SPEC); assert SPEC.loader; SPEC.loader.exec_module(SMOKE)

class SmokeTests(unittest.TestCase):
    def test_healthy_snapshot_passes(self):
        now=datetime.now(timezone.utc).isoformat()
        checks=SMOKE.evaluate({"status":"ok"},{"status":"ready"},[{"worker_id":"w1","heartbeat_at":now,"status":"HEALTHY"}],[{"event_ts":now}])
        self.assertTrue(all(ok for _,ok,_ in checks))

    def test_missing_runtime_data_fails_closed(self):
        checks=SMOKE.evaluate({"status":"ok"},{"status":"not_ready"},[],[])
        failed={name for name,ok,_ in checks if not ok}
        self.assertIn("worker_readiness",failed)
        self.assertIn("heartbeat_present",failed)
        self.assertIn("market_safety_present",failed)

if __name__=="__main__":unittest.main()
