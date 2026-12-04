import unittest
from veto_research.blind_spots import explain_blind_spots


class BlindSpotTests(unittest.TestCase):
    def test_price_only_discloses_all_five_dimensions(self):
        line = explain_blind_spots({"facts": {}, "context_only": []})
        for label in ("market regime", "order book", "open interest", "funding rate", "synchronized cross-asset comparison"):
            self.assertIn(label, line)
        self.assertIn("does not mean", line)

    def test_partial_coverage_and_localization(self):
        result = {"facts": {"regime": "MIXED"}, "context_only": [{"source": "funding"}],
                  "supplemental_context": [{"source": "ETHUSDT"}]}
        self.assertEqual(explain_blind_spots(result, True),
                         "Не оценено в этом рассуждении: стакан заявок, открытый интерес. Это не означает отсутствия соответствующих рисков.")
        self.assertEqual(explain_blind_spots(result),
                         "Not evaluated in this reasoning: order book, open interest. This does not mean the corresponding risks are absent.")

    def test_full_listed_coverage_never_claims_complete_research(self):
        result = {"facts": {"regime": "MIXED"}, "context_only": [{"source": s} for s in ("depth", "open_interest", "funding")],
                  "supplemental_context": [{"source": "ETHUSDT"}]}
        self.assertIn("does not establish research completeness", explain_blind_spots(result))
        self.assertIn("не доказывает полноту", explain_blind_spots(result, True))
