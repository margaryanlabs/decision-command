import copy
import unittest
from veto_research.agent_evidence import check_common, reconcile_common, STEP

END = 1800000000000 // STEP * STEP
NOW = END + 1000


def payload(name="market"):
    p = {"state":"OBSERVED", "evidence_id":"a"*64, "artifact_id":"b"*64,
         "observed_ms":END, "available_ms":END+100}
    if name in ("market", "challenge"):
        p["decision"] = "WAIT"
    if name == "challenge":
        context={"symbol":"BTCUSDT","interval":"1h"}
        p.update(risk_authority=False, context=context, reasoning={
            "version":"financial-reasoning-v1","scope":dict(context),
            "evidence_id":p["evidence_id"],"observed_ms":END,"as_of_ms":NOW,
            "decision":"WAIT","grants_execution_authority":False})
    if name == "memory":
        p["quality_claim"] = "NOT_ESTABLISHED"
    return p


def items():
    return [{"tool":name,"payload":payload(name)} for name in ("market","challenge","memory")]


class AgentEvidenceTests(unittest.TestCase):
    def test_valid_common_snapshot(self):
        rows = items()
        for item in rows:
            check_common(item["tool"], item["payload"], NOW)
        self.assertEqual(reconcile_common(rows), items())

    def test_future_or_invalid_clock(self):
        for changes in ({"available_ms":NOW+1},{"available_ms":END-1},
                        {"observed_ms":END+1},{"observed_ms":True},
                        {"available_ms":float(NOW)}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                check_common("market", {**payload(), **changes}, NOW)

    def test_freshness_boundary(self):
        with self.assertRaises(ValueError):
            check_common("market", payload(), END+2*STEP)
        old = {**payload(), "state":"HISTORICAL_STALE"}
        check_common("market", old, END+2*STEP)
        with self.assertRaises(ValueError):
            check_common("market", old, NOW)

    def test_invalid_identity_or_authority(self):
        for changes in ({"artifact_id":"fake"},{"evidence_id":None},{"decision":"BUY"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                check_common("market", {**payload(), **changes}, NOW)
        with self.assertRaises(ValueError):
            check_common("challenge", {**payload("challenge"), "risk_authority":True}, NOW)
        with self.assertRaises(ValueError):
            check_common("memory", {**payload("memory"), "quality_claim":"PROVEN"}, NOW)
        for field,value in (("version","old"),("scope",{}),("evidence_id","c"*64),
                            ("observed_ms",END-STEP),("decision","BUY"),
                            ("grants_execution_authority",True)):
            p=payload("challenge");p["reasoning"][field]=value
            with self.subTest(field=field), self.assertRaises(ValueError):
                check_common("challenge",p,NOW)

    def test_reasoning_cutoff_and_stale(self):
        p = payload("challenge")
        p["reasoning"]["as_of_ms"] = NOW+1
        with self.assertRaises(ValueError):
            check_common("challenge", p, NOW)
        p["state"] = "HISTORICAL_STALE"
        with self.assertRaises(ValueError):
            check_common("challenge", p, END+2*STEP)
        del p["reasoning"]
        check_common("challenge", p, END+2*STEP)

    def test_mismatch_blocks_all_common_not_other_sections(self):
        for field, value in (("evidence_id","c"*64),("artifact_id","d"*64),
                             ("available_ms",END+200),("observed_ms",END-STEP)):
            rows = items()
            rows[1]["payload"][field] = value
            extra = {"tool":"macro","payload":{"state":"OBSERVED","facts":{}}}
            rows.append(copy.deepcopy(extra))
            self.assertEqual(reconcile_common(rows),
                [{"tool":n,"payload":{"state":"UNAVAILABLE"}} for n in ("market","challenge","memory")]+[extra])

    def test_missing_section_does_not_suppress_valid(self):
        rows = items()
        rows[1]["payload"] = {"state":"UNAVAILABLE"}
        before = copy.deepcopy(rows)
        check_common("challenge", rows[1]["payload"], NOW)
        self.assertEqual(reconcile_common(rows), before)

    def test_separate_context_not_forced_to_common_clock(self):
        for name in ("macro","sentinel","microstructure"):
            check_common(name, {"state":"OBSERVED"}, NOW)


if __name__ == "__main__": unittest.main()
