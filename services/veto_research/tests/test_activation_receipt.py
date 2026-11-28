import copy
import unittest
from veto_research.activation_receipt import verify
from veto_research.challenge import evaluate
from veto_research.hypothesis_book import build
from veto_research.intelligence_benchmark import brief


class ActivationReceiptTests(unittest.TestCase):
    def setUp(self):
        self.rebuilt = brief()
        # Recomputed regime is a caller-provided fixture in these unit tests.
        self.rebuilt['market_regime'] = {'version':'closed-bar-regime-v1','trend':'TREND_UP',
                                        'evidence_id':self.rebuilt['evidence']['id']}
        self.stored = copy.deepcopy(self.rebuilt)
        self.stored['challenge_assessment'] = evaluate(self.rebuilt)
        self.stored['hypothesis_book'] = build(self.rebuilt)

    def test_complete(self):
        verify(self.stored,self.rebuilt,require_all=True)

    def test_missing(self):
        for field in ('market_regime','challenge_assessment','hypothesis_book'):
            stored = copy.deepcopy(self.stored)
            del stored[field]
            with self.assertRaisesRegex(ValueError,'missing activation receipt'):
                verify(stored,self.rebuilt,require_all=True)
            verify(stored,self.rebuilt)

    def test_forged_regime(self):
        self.stored['market_regime']['trend'] = 'TREND_DOWN'
        with self.assertRaisesRegex(ValueError,'market_regime'):
            verify(self.stored,self.rebuilt)

    def test_forged_challenge(self):
        self.stored['challenge_assessment']['decision'] = 'BUY'
        with self.assertRaisesRegex(ValueError,'challenge_assessment'):
            verify(self.stored,self.rebuilt)

    def test_rehashed_book(self):
        from veto_research.hypothesis_book import digest
        book = self.stored['hypothesis_book']
        book['high'] = 999
        book['book_id'] = digest({k:v for k,v in book.items() if k!='book_id'})
        with self.assertRaisesRegex(ValueError,'hypothesis_book'):
            verify(self.stored,self.rebuilt)

    def test_legacy_not_mutated(self):
        old = brief()
        before = copy.deepcopy(old)
        verify(old,self.rebuilt)
        self.assertEqual(old,before)


if __name__=='__main__':unittest.main()
