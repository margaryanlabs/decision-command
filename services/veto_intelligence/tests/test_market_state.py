import unittest

from veto_intelligence.market_state import MarketDecisionState, derive_target_state


class MarketDecisionStateTests(unittest.TestCase):
    def test_invalid_data_maps_to_no_data(self):
        self.assertEqual(derive_target_state(data_status="INVALID",safety_verdict="CLEAN",confidence=.9,tactical_action="SETUP_OBSERVABLE"),"NO_DATA")

    def test_deterioration_is_immediate(self):
        s=MarketDecisionState(state="READY")
        out=s.update(data_status="GOOD",safety_verdict="VETO",confidence=.8,tactical_action="SKIP")
        self.assertEqual(out,"VETO")

    def test_improvement_requires_confirmations(self):
        s=MarketDecisionState(state="WAIT")
        self.assertEqual(s.update(data_status="GOOD",safety_verdict="CLEAN",confidence=.7,tactical_action="SETUP_OBSERVABLE"),"WAIT")
        self.assertEqual(s.update(data_status="GOOD",safety_verdict="CLEAN",confidence=.7,tactical_action="SETUP_OBSERVABLE"),"WAIT")
        self.assertEqual(s.update(data_status="GOOD",safety_verdict="CLEAN",confidence=.7,tactical_action="SETUP_OBSERVABLE"),"READY")

    def test_observe_requires_persistence(self):
        s=MarketDecisionState(state="WAIT")
        self.assertEqual(s.update(data_status="GOOD",safety_verdict="CAUTION",confidence=.55,tactical_action="WATCH"),"WAIT")
        self.assertEqual(s.update(data_status="GOOD",safety_verdict="CAUTION",confidence=.55,tactical_action="WATCH"),"WAIT")
        self.assertEqual(s.update(data_status="GOOD",safety_verdict="CAUTION",confidence=.55,tactical_action="WATCH"),"OBSERVE")


if __name__=="__main__": unittest.main()
