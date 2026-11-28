import os
import unittest
from unittest.mock import Mock, patch
from veto_research.microstructure_refresh import allowed, refresh

NOW=1800000000000
FLAGS={"VETO_MICROSTRUCTURE_ON_DEMAND_APPROVED":"true","VETO_SPOT_DEPTH_SOURCE_APPROVED":"true"}


def receipt():
    return {"source":"depth","scope":{"instrument":"BTCUSDT","venue":"binance_us","market":"spot","quote":"USDT"},
            "requested_ms":NOW,"captured_ms":NOW+100,"provider_time_ms":None,"decision":"WAIT","grants_execution_authority":False}


class RefreshTests(unittest.TestCase):
    def call(self, r, now=NOW+200, projected=None):
        capture=Mock(return_value=(r,b"raw"))
        project=Mock(return_value=r if projected is None else projected)
        out=refresh("depth","BTCUSDT",None,capture=capture,project=project,clock=lambda:now)
        capture.assert_called_once()
        project.assert_called_once()
        return out

    def test_default_disabled_and_separate_source_flags(self):
        with patch.dict(os.environ,{},clear=True):
            self.assertFalse(allowed("depth","BTCUSDT"))
            capture=Mock()
            with self.assertRaises(ValueError):
                refresh("depth","BTCUSDT",None,capture=capture,project=Mock(),clock=lambda:NOW)
            capture.assert_not_called()
        with patch.dict(os.environ,FLAGS,clear=True):
            self.assertTrue(allowed("depth","BTCUSDT"))
            self.assertFalse(allowed("funding","BTCUSDT"))
            self.assertFalse(allowed("depth","DOGEUSDT"))

    @patch.dict(os.environ,FLAGS,clear=True)
    def test_one_source_no_persistence_or_authority(self):
        out=self.call(receipt())
        self.assertEqual(set(out["facts"]),{"depth"})
        self.assertEqual(out["facts"]["depth"]["valid_until_ms"],NOW+15000)
        self.assertFalse(out["persisted"])
        self.assertFalse(out["grants_execution_authority"])
        self.assertEqual(out["missing"]["funding"],"NOT_REQUESTED")

    @patch.dict(os.environ,FLAGS,clear=True)
    def test_expired_and_future_rejected(self):
        for now in (NOW+15001,NOW-1):
            with self.assertRaises(ValueError):
                self.call(receipt(),now)

    @patch.dict(os.environ,FLAGS,clear=True)
    def test_mismatched_replay_and_scope_rejected(self):
        r=receipt()
        with self.assertRaises(ValueError):
            self.call(r,projected={**r,"decision":"BUY"})
        r["scope"]["instrument"]="ETHUSDT"
        with self.assertRaises(ValueError):
            self.call(r)


if __name__=="__main__":
    unittest.main()
