import unittest
from collections import defaultdict
from veto_research.benchmark_roster import evaluation_roster


class RosterAdmissionTests(unittest.TestCase):
    def test_scalar_observed_is_not_a_collection_of_models(self):
        for observed in ('VETO', b'VETO', None, 7):
            with self.subTest(observed=observed), self.assertRaises(ValueError):
                evaluation_roster(None, observed)

    def test_malformed_model_ids_fail_closed(self):
        for observed in ([[]], [{}], [True], ['']):
            with self.subTest(observed=observed), self.assertRaises(ValueError):
                evaluation_roster(None, observed)

    def test_invalid_roster_limit_is_rejected(self):
        for limit in (True, 1.5, 0, 33):
            with self.subTest(limit=limit), self.assertRaises(ValueError):
                evaluation_roster(None, ['VETO'], max_models=limit)

    def test_benchmark_mapping_and_missing_models_remain_supported(self):
        observed = defaultdict(list, {'VETO': []})
        self.assertEqual(evaluation_roster(['VETO', 'GPT'], observed), ['GPT', 'VETO'])
        self.assertEqual(evaluation_roster(None, ['VETO', 'VETO']), ['VETO'])
