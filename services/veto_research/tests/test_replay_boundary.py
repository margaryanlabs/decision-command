import unittest
from veto_research.hypothesis_book import digest, evaluate_path, STEP

ORIGIN = 1800000000000 // STEP * STEP
SCOPE = {"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}


def book(**changes):
    b = {"version":"hypothesis-book-v1","scope":SCOPE,"evidence_id":"a"*64,
         "origin_ms":ORIGIN,"known_at_ms":ORIGIN+1,"expires_ms":ORIGIN+24*STEP,
         "low":90,"high":110,"primary_direction":"UP","decision":"WAIT",
         "grants_execution_authority":False, **changes}
    return {**b,"book_id":digest(b)}


def run(b, rows=()):
    return evaluate_path(b,list(rows),published_ms=b["known_at_ms"]+1,as_of_ms=ORIGIN+26*STEP)


class ReplayBoundaryTests(unittest.TestCase):
    def test_rehashed_invalid_bounds_are_rejected(self):
        for bounds in ({"low":0},{"low":-1},{"low":120},{"low":True},{"high":"110"}):
            with self.subTest(bounds=bounds), self.assertRaises(ValueError):
                run(book(**bounds))

    def test_rehashed_invalid_identity_and_direction_are_rejected(self):
        for change in ({"evidence_id":"not-a-hash"},{"primary_direction":"BUY"},
                       {"scope":{**SCOPE,"instrument":"UNKNOWN"}},
                       {"scope":{**SCOPE,"venue":"other"}},
                       {"origin_ms":ORIGIN+1,"expires_ms":ORIGIN+24*STEP+1}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                run(book(**change))

    def test_valid_first_exit_and_equal_bounds(self):
        row={"scope":SCOPE,"observed_ms":ORIGIN+STEP,"available_ms":ORIGIN+STEP+1,"close":111,"evidence_id":"b"*64}
        self.assertEqual(run(book(),[row])["winner"],"UP_FIRST")
        self.assertEqual(run(book(low=100,high=100),[row])["winner"],"UP_FIRST")
        self.assertEqual(run(book(primary_direction="FLAT"))["state"],"INCONCLUSIVE_GAP")
