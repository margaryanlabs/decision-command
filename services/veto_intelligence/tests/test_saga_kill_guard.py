import unittest
from decimal import Decimal

from veto_intelligence.cross_venue_saga import (
    CompensationAction,
    SagaAssessment,
    SagaState,
)
from veto_intelligence.kill_switch import KillSwitch
from veto_intelligence.saga_kill_guard import enforce_saga_kill_guard


class SagaKillGuardTests(unittest.TestCase):
    def assessment(self, state, compensation, reasons=()):
        return SagaAssessment(
            state=state,
            compensation=compensation,
            filled_notional_usd=Decimal("2000"),
            remaining_notional_usd=Decimal("8000"),
            exposure_fraction=Decimal("0.2"),
            allow_new_venue_orders=False,
            reason_codes=tuple(reasons),
        )

    def test_halted_saga_activates_kill_switch(self):
        kill = KillSwitch()
        directive = enforce_saga_kill_guard(
            saga=self.assessment(
                SagaState.HALTED,
                CompensationAction.FLATTEN_EXPOSURE,
                ("RECONCILIATION_FAILED_BYBIT",),
            ),
            kill_switch=kill,
        )
        self.assertTrue(directive.kill_switch_activated)
        self.assertTrue(kill.state.active)
        with self.assertRaises(PermissionError):
            kill.assert_clear()

    def test_non_severe_partial_fill_does_not_trip_global_kill(self):
        kill = KillSwitch()
        directive = enforce_saga_kill_guard(
            saga=self.assessment(SagaState.PARTIALLY_FILLED, CompensationAction.NONE),
            kill_switch=kill,
        )
        self.assertFalse(directive.kill_switch_activated)
        self.assertFalse(kill.state.active)


if __name__ == "__main__":
    unittest.main()
