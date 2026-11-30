import unittest
from veto_research.financial_reasoning import explain_uncertainty
from veto_research.memory_presentation import explain_outcomes
from veto_research.financial_memory import TERMINAL


def reasoning(left="DOWN", daily="UP", conflict=True):
    return {"facts":{"direction_1h":daily,"direction_4h":left,"direction_24h":daily},
            "contradictions":["FOUR_HOUR_VS_DAILY"] if conflict else [],
            "conclusion":"DIRECTION_CONFLICT" if conflict else "DIRECTIONAL_OBSERVATION_ONLY"}


def checkpoint(status=None):
    r={"scope":"CHECKPOINT_ONLY","historical_origins_independently_replayed":False,
       "evidence_id":"b"*64,"observed_ms":1800000000000,"resolved":[]}
    counts={k:0 for k in TERMINAL}
    if status:
        r["resolved"].append({"hypothesis_id":"c"*64,"status":status,"direction":"UP",
            "origin_ms":1799996400000,"origin_evidence_id":"a"*64,
            "evaluated_ms":r["observed_ms"],"evaluation_evidence_id":r["evidence_id"],
            "observed_close":99})
        counts[status]=1
    return r,counts


class Core03Tests(unittest.TestCase):
    def test_opposing_and_neutral_are_distinct(self):
        self.assertIn("Opposing directions", explain_uncertainty(reasoning())[0])
        self.assertIn("Directional versus neutral", explain_uncertainty(reasoning("FLAT"))[0])
        self.assertIn("Противоположные", explain_uncertainty(reasoning(),True)[0])

    def test_alignment_is_not_certainty(self):
        lines=explain_uncertainty(reasoning("UP",conflict=False))
        self.assertIn("does not confirm a forecast",lines[0])
        self.assertIn("uncalibrated",lines[1])

    def test_forged_contradiction_fails(self):
        with self.assertRaises(ValueError):
            explain_uncertainty(reasoning(conflict=False))

    def test_outcomes_are_distinct_and_cited(self):
        labels={"CONFIRMED_CONDITION":"predictive skill not proven",
                "INVALIDATED_CONDITION":"invalidated",
                "EXPIRED_UNRESOLVED":"Expired",
                "INCONCLUSIVE_GAP":"unknown",
                "NO_DIRECTION":"No directional hypothesis"}
        for status,label in labels.items():
            with self.subTest(status=status):
                r,c=checkpoint(status)
                lines=explain_outcomes(r,c)
                self.assertIn(label," ".join(lines))
                self.assertIn("["+"a"*64+"]",lines[-1])
                self.assertIn("["+"b"*64+"]",lines[-1])
                self.assertIn("not independently replayed",lines[0])

    def test_no_resolutions_and_count_forgery(self):
        r,c=checkpoint()
        self.assertIn("No hypotheses resolved",explain_outcomes(r,c)[1])
        c["INVALIDATED_CONDITION"]=1
        with self.assertRaises(ValueError):
            explain_outcomes(r,c)

    def test_foreign_evidence_or_duplicate_fails(self):
        r,c=checkpoint("INVALIDATED_CONDITION")
        r["resolved"][0]["evaluation_evidence_id"]="d"*64
        with self.assertRaises(ValueError):
            explain_outcomes(r,c)
        r,c=checkpoint("INVALIDATED_CONDITION")
        r["resolved"]*=2
        c["INVALIDATED_CONDITION"]=2
        with self.assertRaises(ValueError):
            explain_outcomes(r,c)


if __name__ == "__main__":
    unittest.main()
