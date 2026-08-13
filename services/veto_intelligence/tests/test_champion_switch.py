import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.champion_switch import open_switch_case, start_canary, decide_switch


class ChampionSwitchTests(unittest.IsolatedAsyncioTestCase):
    async def test_open_requires_actor(self):
        with self.assertRaises(ValueError):
            await open_switch_case("postgres://unused","00000000-0000-0000-0000-000000000000","",24)

    async def test_canary_duration_is_bounded(self):
        with self.assertRaises(ValueError):
            await open_switch_case("postgres://unused","00000000-0000-0000-0000-000000000000","reviewer",2)
        with self.assertRaises(ValueError):
            await open_switch_case("postgres://unused","00000000-0000-0000-0000-000000000000","reviewer",200)

    async def test_decision_rejects_unknown_action_before_db(self):
        with self.assertRaises(ValueError):
            await decide_switch("postgres://unused","00000000-0000-0000-0000-000000000000","reviewer","SWITCH_NOW")

    async def test_decision_requires_actor(self):
        with self.assertRaises(ValueError):
            await decide_switch("postgres://unused","00000000-0000-0000-0000-000000000000","","READY")

    @patch("veto_intelligence.champion_switch.open_connection")
    async def test_ready_is_blocked_when_proof_is_not_eligible(self, open_connection):
        conn = AsyncMock()
        open_connection.return_value = conn
        conn.fetchval.return_value = "shadow-v1"
        conn.fetchrow.return_value = {
            "verdict":"WATCH","sample_size":80,"expectancy_bps":2.0,"profit_factor":1.2,
            "max_drawdown_bps":80.0,"calibration_error":0.1,"stable_regimes":2,
        }
        with self.assertRaises(RuntimeError):
            await decide_switch("postgres://unused","00000000-0000-0000-0000-000000000000","reviewer","READY")
        conn.execute.assert_not_awaited()

    @patch("veto_intelligence.champion_switch.open_connection")
    async def test_reject_remains_available_when_proof_is_missing(self, open_connection):
        conn = AsyncMock()
        open_connection.return_value = conn
        await decide_switch("postgres://unused","00000000-0000-0000-0000-000000000000","reviewer","REJECT")
        conn.execute.assert_awaited_once()

    @patch("veto_intelligence.champion_switch.open_connection")
    async def test_canary_requires_eligible_proof(self, open_connection):
        conn = AsyncMock()
        open_connection.return_value = conn
        conn.fetchval.return_value = "shadow-v1"
        conn.fetchrow.return_value = None
        with self.assertRaises(RuntimeError):
            await start_canary("postgres://unused","00000000-0000-0000-0000-000000000000","reviewer")
        conn.execute.assert_not_awaited()

if __name__ == "__main__":
    unittest.main()
