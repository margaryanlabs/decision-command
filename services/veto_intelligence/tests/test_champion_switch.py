import unittest

from veto_intelligence.champion_switch import open_switch_case, decide_switch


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

if __name__ == "__main__":
    unittest.main()
