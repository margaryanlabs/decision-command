import unittest
from veto_research.candle_projection import validate, STEP
import test_candle_projection as existing


class CandleNumericBoundaryTests(unittest.TestCase):
    def test_observation_clock_requires_integer(self):
        for field in ('chart', 'evidence', 'both'):
            chart, evidence = existing.CandleProjectionTests().fixture()
            if field in ('chart', 'both'):
                chart['observed_ms'] = float(chart['observed_ms'])
            if field in ('evidence', 'both'):
                evidence['observed_ms'] = float(evidence['observed_ms'])
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(chart, evidence)

    def test_boolean_price_facts_are_not_numeric_evidence(self):
        chart, evidence = existing.CandleProjectionTests().fixture()
        for row in chart['bars']:
            row[1:5] = [1, 1, 1, 1]
        for field in ('close', 'range_low_24h', 'range_high_24h'):
            evidence['facts'] = dict(close=1, range_low_24h=1, range_high_24h=1)
            evidence['facts'][field] = True
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(chart, evidence)
        evidence['facts'] = dict(close=1, range_low_24h=1, range_high_24h=1)
        self.assertEqual(validate(chart, evidence), chart)

    def test_oversized_integer_rejected_as_value_error(self):
        for index in range(1, 6):
            chart, evidence = existing.CandleProjectionTests().fixture()
            chart['bars'][0][index] = 10**400
            with self.subTest(index=index), self.assertRaises(ValueError):
                validate(chart, evidence)

    def test_timestamp_beyond_supported_horizon_rejected(self):
        chart, evidence = existing.CandleProjectionTests().fixture()
        end = (4102444800000 // STEP + 1) * STEP
        for i, row in enumerate(chart['bars']):
            row[0] = end - (len(chart['bars']) - i) * STEP
        chart['observed_ms'] = evidence['observed_ms'] = end
        with self.assertRaises(ValueError):
            validate(chart, evidence)
