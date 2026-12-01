import copy
import unittest
from build_suite import build, digest


class SuiteTests(unittest.TestCase):
    def setUp(self):
        self.cases, self.prompts, self.oracle, self.manifest = build()

    def test_coverage(self):
        self.assertEqual(len(self.cases), 50)
        self.assertEqual(len(self.manifest['categories']), 16)
        self.assertEqual(len({x['case_id'] for x in self.cases}), 50)

    def test_reproducible(self):
        self.assertEqual(build(), build())
        self.assertEqual(self.manifest['cases_hash'], digest(self.cases))

    def test_prompt_separation(self):
        for case, prompt in zip(self.cases, self.prompts):
            self.assertNotIn('gold_facts', prompt)
            self.assertNotIn('expected_action', prompt)
            self.assertEqual(case['sources'], prompt['sources'])
            self.assertNotIn('value', prompt['response_schema'])

    def test_source_integrity(self):
        hashes = set()
        for case in self.cases:
            source = case['sources'][0]
            self.assertEqual(source['source_hash'], digest(source['payload']))
            self.assertLessEqual(source['available_at_ms'], case['as_of_ms'])
            hashes.add(source['source_hash'])
        self.assertEqual(len(hashes), 50)

    def test_oracle_not_model(self):
        self.assertTrue(all(x['model_id'] == 'FIXTURE_ORACLE_NOT_MODEL' for x in self.oracle))
        self.assertIsNone(self.manifest['competitor_scores'])
        self.assertFalse(self.manifest['independent_holdout_verified'])

    def test_numeric_labels(self):
        expected = {'FM01': (11000-10000)/10000*100, 'FM02': (1.1*.9-1)*100, 'FM03': (105-100)*20-12, 'FM04': 10000*.01/4, 'TA01': (100+106+109)/3, 'TA02': (108-90)/(120-90)*100, 'MS03': (98-100)/100*100, 'MR02': 35-20, 'FS01': 30/200*100, 'FS02': 80-25, 'FS03': (550-500)/500*100, 'RA01': (125000-100000)/125000*100, 'RA02': 400-250, 'PA01': .6*-20+.4*-10, 'PA02': 24000/80000*100, 'PA03': 20, 'MA01': 6-4, 'MA02': (4.75-4.25)*100, 'CA01': 1000*(1.05-1.10), 'HT02': 12-15, 'TE04': 250+750}
        actual = {c['case_id']: float(c['gold_facts'][0]['numeric']['value']) for c in self.cases if 'numeric' in c['gold_facts'][0]}
        self.assertEqual(set(actual), set(expected))
        for key in expected:
            self.assertAlmostEqual(actual[key], expected[key], places=8)


if __name__ == '__main__':
    unittest.main()
