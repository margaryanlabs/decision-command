import copy
import hashlib
import json
import unittest

from veto_research.memory_checkpoint import validate
from veto_research.observation_index import verify_index

STEP=3600000
HOUR=1800000000000//STEP*STEP
TERMINAL=("CONFIRMED_CONDITION","INVALIDATED_CONDITION","EXPIRED_UNRESOLVED","INCONCLUSIVE_GAP","NO_DIRECTION")
CONTEXT={"instrument":"BTCUSDT"}


def fixture(flat=False):
    fresh={"origin_evidence_id":"b"*64,"origin_ms":HOUR,"known_at_ms":HOUR+100,
           "expires_ms":HOUR+24*STEP,"direction":"FLAT" if flat else "UP","origin_close":100,
           "confirmation":None if flat else 110,"invalidation":None if flat else 90}
    fresh["id"]=hashlib.sha256(json.dumps(fresh,sort_keys=True,ensure_ascii=False,
        separators=(",",":"),allow_nan=False).encode()).hexdigest()
    outcome={"hypothesis_id":fresh["id"],"origin_evidence_id":fresh["origin_evidence_id"],
             "origin_ms":HOUR,"expires_ms":fresh["expires_ms"],"direction":"FLAT","status":"NO_DIRECTION",
             "evaluation_evidence_id":fresh["origin_evidence_id"],"evaluated_ms":HOUR,"observed_close":100,"return_pct":0}
    memory={"version":"financial-memory-v1","context":CONTEXT,"current_evidence_id":fresh["origin_evidence_id"],
            "observation_ms":HOUR,"coverage_start_ms":HOUR,"previous_memory_evidence_id":None,
            "missing_hourly_observations":0,"previous_completion_ms":None,"active":[] if flat else [copy.deepcopy(fresh)],
            "resolved_now":[copy.deepcopy(outcome)] if flat else [],
            "counts_now":{k:int(flat and k=="NO_DIRECTION") for k in TERMINAL}}
    return memory,fresh,outcome if flat else None


def check(m,f,o):
    validate(m,fresh=f,flat_outcome=o,context=CONTEXT,terminal=TERMINAL,step=STEP,max_active=24)


class CheckpointTests(unittest.TestCase):
    def test_valid_directional_and_flat(self):
        for flat in (False,True):
            check(*fixture(flat))

    def test_missing_or_rehashed_fresh_scenario_rejected(self):
        for change in ("missing","rehash"):
            m,f,o=fixture()
            if change=="missing":
                m["active"].clear()
            else:
                m["active"][0].update(id="c"*64,confirmation=101)
            with self.assertRaisesRegex(ValueError,"checkpoint"):
                check(m,f,o)

    def test_duplicate_origin_rejected(self):
        m,f,o=fixture()
        m["active"].append({**f,"id":"d"*64})
        with self.assertRaises(ValueError):
            check(m,f,o)

    def test_false_counts_and_forged_outcome_rejected(self):
        for field,value in (("counts_now",{k:0 for k in TERMINAL}),("resolved_now",[])):
            m,f,o=fixture(True)
            m[field]=value
            with self.assertRaises(ValueError):
                check(m,f,o)
        m,f,o=fixture(True)
        m["resolved_now"][0]["return_pct"]=5
        with self.assertRaises(ValueError):
            check(m,f,o)

    def test_database_anchor_binding(self):
        e={"id":"a"*64,"raw_sha256":"b"*64,"observation_time_ms":HOUR,"ingestion_time_ms":HOUR+100}
        row={"artifact_id":"c"*64,"evidence_id":e["id"],"raw_sha256":e["raw_sha256"],
             "observed_ms":HOUR,"available_ms":HOUR+200}
        verify_index(row,{"evidence":e},"c"*64,HOUR+200)
        for field,value in (("evidence_id","d"*64),("raw_sha256","e"*64),("observed_ms",HOUR-STEP),
                            ("available_ms",HOUR+300),("artifact_id","f"*64)):
            with self.assertRaisesRegex(ValueError,"index mismatch"):
                verify_index({**row,field:value},{"evidence":e},"c"*64,HOUR+200)


if __name__=="__main__":
    unittest.main()
