import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.fund_risk import FundPosition
from veto_intelligence.pretrade_runtime_runner import (
    _admission_matches,
    _fund_snapshot_matches,
    private_candidate_action,
)


class PretradeRuntimeConcurrencyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 29, 4, 0, tzinfo=timezone.utc)
        self.position = FundPosition(
            account_id="account-1",
            strategy_id="strategy-1",
            instrument_id="BTC-USDT-PERP",
            signed_notional_usd=500.0,
            factor_exposures={"CRYPTO_BETA": 1.0},
        )

    def _fund(self, **changes):
        value = {
            "fund_id": "fund-1",
            "equity_usd": 10_000.0,
            "observed_at": self.now,
            "position_observed_at": self.now,
            "positions": (self.position,),
        }
        value.update(changes)
        return value

    def _admission(self, **changes):
        value = {
            "event_ts": self.now,
            "direction": "LONG",
            "action": "ENTER_LONG",
            "expires_at": self.now + timedelta(seconds=30),
        }
        value.update(changes)
        return value

    def test_private_preflight_can_restore_preserved_entry_candidate(self) -> None:
        self.assertEqual(
            private_candidate_action("WAIT", "ENTER_LONG"),
            "ENTER_LONG",
        )
        self.assertEqual(
            private_candidate_action("WAIT", "ENTER_SHORT"),
            "ENTER_SHORT",
        )

    def test_private_preflight_never_upgrades_wait_or_veto_candidate(self) -> None:
        self.assertIsNone(private_candidate_action("WAIT", "WAIT"))
        self.assertIsNone(private_candidate_action("WAIT", "VETO"))
        self.assertIsNone(private_candidate_action("VETO", "WAIT"))

    def test_existing_public_enter_remains_compatible(self) -> None:
        self.assertEqual(
            private_candidate_action("ENTER_LONG", None),
            "ENTER_LONG",
        )

    def test_identical_fund_snapshot_is_reusable_after_network_io(self) -> None:
        self.assertTrue(_fund_snapshot_matches(self._fund(), self._fund()))

    def test_changed_position_snapshot_invalidates_pretrade_calculation(self) -> None:
        changed = FundPosition(
            account_id="account-1",
            strategy_id="strategy-1",
            instrument_id="BTC-USDT-PERP",
            signed_notional_usd=750.0,
            factor_exposures={"CRYPTO_BETA": 1.0},
        )
        self.assertFalse(
            _fund_snapshot_matches(self._fund(), self._fund(positions=(changed,)))
        )

    def test_changed_equity_invalidates_pretrade_calculation(self) -> None:
        self.assertFalse(
            _fund_snapshot_matches(self._fund(), self._fund(equity_usd=9_900.0))
        )

    def test_newer_portfolio_observation_invalidates_pretrade_calculation(self) -> None:
        self.assertFalse(
            _fund_snapshot_matches(
                self._fund(),
                self._fund(position_observed_at=self.now + timedelta(seconds=1)),
            )
        )

    def test_identical_admission_survives_network_io_recheck(self) -> None:
        self.assertTrue(_admission_matches(self._admission(), self._admission()))

    def test_new_admission_cannot_reuse_old_venue_calculation(self) -> None:
        self.assertFalse(
            _admission_matches(
                self._admission(),
                self._admission(event_ts=self.now + timedelta(seconds=1)),
            )
        )

    def test_direction_or_expiry_change_invalidates_admission(self) -> None:
        self.assertFalse(
            _admission_matches(self._admission(), self._admission(direction="SHORT"))
        )
        self.assertFalse(
            _admission_matches(
                self._admission(),
                self._admission(expires_at=self.now + timedelta(seconds=60)),
            )
        )


if __name__ == "__main__":
    unittest.main()
