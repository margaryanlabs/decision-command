import itertools
import unittest
from veto_research.council_contract import (
    ALL_IDS, BASE_IDS, SEC_IDS, CRYPTO_IDS, RISK_IDS, ENERGY_IDS, EQUITY_IDS,
    MAX_OBSERVATIONS, valid_observation_layout,
)


class CouncilContractTest(unittest.TestCase):
    def test_full_council_fits_limit(self):
        self.assertEqual(MAX_OBSERVATIONS, 19)
        self.assertEqual(len(set(ALL_IDS)), MAX_OBSERVATIONS)
        self.assertTrue(valid_observation_layout(ALL_IDS))

    def test_all_twenty_four_valid_combinations(self):
        layouts = set()
        for sec, crypto_risk, energy, equity in itertools.product(
            ((), SEC_IDS), ((), CRYPTO_IDS, CRYPTO_IDS + RISK_IDS),
            ((), ENERGY_IDS), ((), EQUITY_IDS),
        ):
            layout = BASE_IDS + sec + crypto_risk + energy + equity
            self.assertTrue(valid_observation_layout(layout), layout)
            self.assertLessEqual(len(layout), MAX_OBSERVATIONS)
            layouts.add(layout)
        self.assertEqual(len(layouts), 24)

    def test_partial_duplicate_unknown_or_misordered_groups_fail(self):
        for layout in ((), BASE_IDS[:-1], BASE_IDS + SEC_IDS[:1],
                       BASE_IDS + RISK_IDS, BASE_IDS + CRYPTO_IDS + RISK_IDS[:-1],
                       BASE_IDS + EQUITY_IDS + ENERGY_IDS, BASE_IDS + SEC_IDS * 2,
                       ALL_IDS + ("FAKE",), tuple(reversed(ALL_IDS))):
            self.assertFalse(valid_observation_layout(layout), layout)


if __name__ == "__main__":
    unittest.main()
