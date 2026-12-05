import unittest
from veto_research.blind_spots import explain_blind_spots

NOW = 1800000000000


def context(source):
    return {"source": source, "evidence_id": "b"*64, "captured_ms": NOW-1000, "valid_until_ms": NOW+1000}


def cross():
    return {"kind": "CROSS_MARKET", "source": "ETHUSDT", "evidence_id": "c"*64,
            "anchor_evidence_id": "a"*64, "available_ms": NOW, "correlation_24h": None,
            "relative_return_pp_24h": 0.5}


def reasoning(**changes):
    return {"facts": {"regime": "MIXED"}, "context_only": [context(s) for s in ("depth", "open_interest", "funding")],
            "supplemental_context": [cross()], "as_of_ms": NOW, "observed_ms": NOW-3600000,
            "scope": {"instrument": "BTCUSDT"}, "evidence_id": "a"*64, **changes}


class BoundaryTests(unittest.TestCase):
    def test_placeholder_or_unknown_regime_not_covered(self):
        for regime in (None, "UNKNOWN", {}):
            self.assertIn("market regime", explain_blind_spots(reasoning(facts={"regime": regime})))

    def test_missing_or_expired_context_receipts_not_covered(self):
        for row in ({"source": "funding"}, {**context("funding"), "valid_until_ms": NOW-1},
                    {**context("funding"), "captured_ms": NOW+1}):
            self.assertIn("funding rate", explain_blind_spots(reasoning(context_only=[row])))

    def test_cross_context_must_match_anchor(self):
        for row in ({"source": "ETHUSDT"}, {**cross(), "anchor_evidence_id": "d"*64},
                    {**cross(), "source": "BTCUSDT"}):
            self.assertIn("synchronized cross-asset comparison", explain_blind_spots(reasoning(supplemental_context=[row])))

    def test_malformed_inventory_fails_closed(self):
        for value in (None, [None], {"source": "funding"}):
            self.assertIn("funding rate", explain_blind_spots(reasoning(context_only=value)))
        self.assertIn("market regime", explain_blind_spots(None))

    def test_valid_coverage_not_completeness(self):
        self.assertIn("does not establish research completeness", explain_blind_spots(reasoning()))
        self.assertIn("не доказывает полноту", explain_blind_spots(reasoning(), True))
