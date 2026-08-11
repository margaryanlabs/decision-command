import unittest

from veto_intelligence.champion import ModelEvidence
from veto_intelligence.challenger_pool import rank_challenger_pool
from veto_intelligence.drift import detect_drift


class DriftPoolTests(unittest.TestCase):
    def test_stable_windows_remain_stable(self):
        snap=detect_drift({"ofi":([0.0,.1,-.1,.05]*20,[.02,.08,-.04,.03]*10)})
        self.assertEqual(snap.status,"STABLE")

    def test_multiple_large_shifts_raise_regime_drift(self):
        snap=detect_drift({
            "ofi":([0.0,.1,-.1,.05]*30,[1.2,1.3,1.1,1.4]*15),
            "vol":([0.0,.2,-.2,.1]*30,[1.8,2.0,1.9,2.1]*15),
        })
        self.assertEqual(snap.status,"REGIME_DRIFT")

    def test_mature_challenger_can_be_contender(self):
        champion=ModelEvidence("champ",600,3.0,.57,.9,3)
        challenger=ModelEvidence("x",500,6.0,.60,.9,3)
        rows=rank_challenger_pool(champion,[challenger])
        self.assertEqual(rows[0].status,"CONTENDER")

    def test_market_drift_freezes_contender(self):
        champion=ModelEvidence("champ",600,3.0,.57,.9,3)
        challenger=ModelEvidence("x",500,6.0,.60,.9,3)
        rows=rank_challenger_pool(champion,[challenger],market_drift_status="REGIME_DRIFT")
        self.assertEqual(rows[0].status,"HOLD")


if __name__ == "__main__": unittest.main()
