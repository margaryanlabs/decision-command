import unittest
from veto_research.challenge import evaluate


def brief(move24=2, move4=1, close=100, low=90, high=110):
    direction = lambda x: 'UP' if x > 0 else 'DOWN' if x < 0 else 'FLAT'
    primary = direction(move24)
    up = {'metric': 'closed_price', 'operator': '>', 'threshold': high}
    down = {'metric': 'closed_price', 'operator': '<', 'threshold': low}
    return {'facts': {'close': close, 'range_low_24h': low, 'range_high_24h': high,
                      'return_24h_pct': move24, 'last_complete_4h_return_pct': move4},
            'hypothesis': {'direction': primary, 'status': 'UNPROVEN',
                           'confirmation': up if primary == 'UP' else down if primary == 'DOWN' else None,
                           'invalidation': down if primary == 'UP' else up if primary == 'DOWN' else None},
            'evidence': {'id': 'a' * 64}, 'decision': 'WAIT',
            'timeframe_alignment': 'ALIGNED' if primary == direction(move4) else 'CONFLICT'}


class ChallengeBoundaryTests(unittest.TestCase):
    def test_impossible_positive_price_returns(self):
        for move24, move4 in ((-100, 0), (-101, 0), (0, -100), (0, -101)):
            with self.subTest(move24=move24, move4=move4), self.assertRaises(ValueError):
                evaluate(brief(move24, move4))

    def test_boolean_threshold_is_not_a_price(self):
        for move24 in (2, -2):
            b = brief(move24, close=1, low=1, high=1)
            for name in ('confirmation', 'invalidation'):
                b['hypothesis'][name]['threshold'] = True
                with self.subTest(move24=move24, name=name), self.assertRaises(ValueError):
                    evaluate(b)
                b['hypothesis'][name]['threshold'] = 1

    def test_valid_extreme_returns_and_numeric_thresholds(self):
        for move24, move4 in ((-99.99, -99.99), (300, 300), (0, 0), (2, -1)):
            with self.subTest(move24=move24, move4=move4):
                out = evaluate(brief(move24, move4))
                self.assertEqual(out['decision'], 'WAIT')
                self.assertFalse(out['grants_execution_authority'])
                self.assertIsNone(out['probability'])
        self.assertEqual(evaluate(brief(close=1, low=1, high=1))['range_condition']['low'], 1)
