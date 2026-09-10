from __future__ import annotations

import inspect
import unittest

from veto_intelligence.strategy_shadow_runner import resolve_strategy_shadow_outcomes


class StrategyShadowOutcomeBatchTests(unittest.TestCase):
    def test_resolver_is_set_based_and_bounded(self) -> None:
        source = inspect.getsource(resolve_strategy_shadow_outcomes)
        self.assertIn("with due as", source)
        self.assertIn("cross join lateral", source)
        self.assertIn("insert into veto.strategy_shadow_outcomes", source)
        self.assertIn("limit $2::int", source)
        self.assertIn("select count(*)::int from inserted", source)
        self.assertNotIn("for row in rows", source)
        self.assertNotIn("conn.fetchrow", source)
        self.assertNotIn("conn.execute", source)

    def test_one_database_call_per_horizon(self) -> None:
        source = inspect.getsource(resolve_strategy_shadow_outcomes)
        self.assertEqual(source.count("await conn.fetchval("), 1)
        self.assertIn("for horizon in horizons", source)


if __name__ == "__main__":
    unittest.main()
