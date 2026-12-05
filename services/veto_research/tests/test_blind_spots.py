import unittest
from veto_research.blind_spots import explain_blind_spots


def projection(sources):
    now = 1800000000000
    eid = "a" * 64
    return {"facts": {"regime": "MIXED"}, "as_of_ms": now, "observed_ms": now-3600000,
            "evidence_id": eid, "scope": {"instrument": "BTCUSDT"},
            "context_only": [{"source": s, "evidence_id": eid, "captured_ms": now-100,
                              "valid_until_ms": now+100} for s in sources],
            "supplemental_context": [{"kind": "CROSS_MARKET", "source": "ETHUSDT",
                                      "evidence_id": "b"*64, "anchor_evidence_id": eid,
                                      "available_ms": now-100}]}


class BlindSpotTests(unittest.TestCase):
    def test_price_only_discloses_all_five_dimensions(self):
        line = explain_blind_spots({"facts": {}, "context_only": []})
        for label in ("market regime", "order book", "open interest", "funding rate", "synchronized cross-asset comparison"):
            self.assertIn(label, line)
        self.assertIn("does not mean", line)

    def test_partial_coverage_and_localization(self):
        result = projection(("funding",))
        self.assertEqual(explain_blind_spots(result, True),
                         "Не оценено в этом рассуждении: стакан заявок, открытый интерес. Это не означает отсутствия соответствующих рисков.")
        self.assertEqual(explain_blind_spots(result),
                         "Not evaluated in this reasoning: order book, open interest. This does not mean the corresponding risks are absent.")

    def test_full_listed_coverage_never_claims_complete_research(self):
        result = projection(("depth", "open_interest", "funding"))
        self.assertIn("does not establish research completeness", explain_blind_spots(result))
        self.assertIn("не доказывает полноту", explain_blind_spots(result, True))
