import unittest
from veto_research.hypothesis_book import STEP, HORIZON, digest, evaluate_path

ORIGIN = 1800000000000 // STEP * STEP
SCOPE = {"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}


def book(**changes):
    body = {"version":"hypothesis-book-v1", "scope":SCOPE, "evidence_id":"a"*64,
            "origin_ms":ORIGIN, "known_at_ms":ORIGIN+1, "expires_ms":ORIGIN+HORIZON*STEP,
            "low":90, "high":110, "primary_direction":"UP", "decision":"WAIT",
            "grants_execution_authority":False, **changes}
    return {**body, "book_id":digest(body)}


def row(hour=1, close=111, **changes):
    return {"scope":SCOPE, "observed_ms":ORIGIN+hour*STEP, "available_ms":ORIGIN+hour*STEP+1,
            "close":close, "evidence_id":format(hour, "064x"), **changes}


def replay(rows, scenario=None, cutoff=None, published=None):
    return evaluate_path(book() if scenario is None else scenario, rows,
                         published_ms=ORIGIN+2 if published is None else published,
                         as_of_ms=ORIGIN+2*STEP if cutoff is None else cutoff)


class HistoricalObservationBoundaryTests(unittest.TestCase):
    def test_non_hourly_observation_is_malformed_not_a_missing_bar(self):
        with self.assertRaises(ValueError):
            replay([row(observed_ms=ORIGIN+STEP+1)])

    def test_oversized_numeric_inputs_are_rejected_without_overflow(self):
        with self.assertRaises(ValueError):
            replay([row(close=10**400)])
        with self.assertRaises(ValueError):
            replay([row()], book(high=10**400))

    def test_future_availability_cannot_resolve_a_historical_case(self):
        with self.assertRaises(ValueError):
            replay([row(available_ms=ORIGIN+2*STEP+1)])
        self.assertEqual(replay([row()])["winner"], "UP_FIRST")

    def test_gap_and_late_publication_do_not_score_a_prediction(self):
        for result in (replay([row(2)], cutoff=ORIGIN+3*STEP),
                       replay([row()], published=ORIGIN+STEP)):
            self.assertEqual(result["state"], "INCONCLUSIVE_GAP")
            self.assertIsNone(result["winner"])
            self.assertFalse(result["grants_execution_authority"])

    def test_inclusive_range_and_complete_horizon(self):
        rows = [row(i, 90 if i%2 else 110) for i in range(1, HORIZON+1)]
        self.assertEqual(replay(rows[:-1], cutoff=ORIGIN+HORIZON*STEP)["state"], "PENDING")
        self.assertEqual(replay(rows, cutoff=ORIGIN+HORIZON*STEP+1)["winner"], "NO_EXIT")


if __name__ == "__main__":
    unittest.main()
