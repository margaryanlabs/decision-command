from __future__ import annotations

import unittest

from veto_intelligence.capital_regime_runtime import (
    standardized_latest_change,
    standardized_latest_value,
)


class CapitalRegimeRuntimeTests(unittest.TestCase):
    def test_standardized_latest_change_uses_prior_changes_only(self) -> None:
        values = [100, 101, 102, 103, 104, 110]
        impulse = standardized_latest_change(values)
        self.assertIsNotNone(impulse)
        self.assertGreater(impulse or 0, 0)

    def test_standardized_latest_change_handles_flat_baseline(self) -> None:
        self.assertEqual(
            standardized_latest_change([100, 100, 100, 100, 100, 101]),
            4.0,
        )
        self.assertEqual(
            standardized_latest_change([100, 100, 100, 100, 100, 99]),
            -4.0,
        )

    def test_standardized_latest_value_requires_enough_history(self) -> None:
        self.assertIsNone(standardized_latest_value([1, 2, 3]))
        impulse = standardized_latest_value([0, 0, 0, 0, 0, 0, 0, 2])
        self.assertEqual(impulse, 4.0)


if __name__ == "__main__":
    unittest.main()
