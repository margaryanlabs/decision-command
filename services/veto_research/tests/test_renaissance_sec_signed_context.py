import json
import sys
from datetime import UTC, datetime
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research import global_context as gc
from veto_research.market import canonical, digest


def stamp(day):
    return int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp()*1000)


def raw(a,b,revision=False):
    rows=[
        {"start":"2024-01-01","end":"2024-12-31","filed":"2025-02-15",
         "form":"10-K","fp":"FY","accn":"0000000001-25-000001","val":a},
        {"start":"2025-01-01","end":"2025-12-31","filed":"2026-02-15",
         "form":"10-K","fp":"FY","accn":"0000000001-26-000001","val":b}]
    if revision:
        rows.append({**rows[-1],"val":-20,"form":"10-K/A","filed":"2026-04-01",
                     "accn":"0000000001-26-000002"})
    return json.dumps({"cik":1,"taxonomy":"us-gaap","tag":"NetIncomeLoss",
                       "units":{"USD":rows}}).encode()


class SignedContextTests(unittest.TestCase):
    def project(self,payload,day="2026-03-01"):
        return gc.project_signed_sec_context(payload,stamp(day),cik=1,tag="NetIncomeLoss")

    def test_signed_receipt_binds_raw_and_calculation(self):
        payload=raw(-100,120)
        r=self.project(payload)
        self.assertEqual(r["values"]["absolute_change_usd"],"220")
        self.assertEqual(r["values"]["transition"],"NEGATIVE_TO_POSITIVE")
        self.assertIsNone(r["values"]["annual_change_pct"])
        self.assertEqual(r["raw_sha256"],digest(payload))
        self.assertEqual(r["evidence_id"],digest(canonical({k:v for k,v in r.items() if k!="evidence_id"})))
        self.assertEqual(r["admission"],"NOT_ADMITTED")
        self.assertFalse(r["grants_execution_authority"])

    def test_revision_cutoff_and_legacy_contract(self):
        payload=raw(-100,120,True)
        self.assertEqual(self.project(payload)["values"]["current_usd"],"120")
        self.assertEqual(self.project(payload,"2026-04-03")["values"]["current_usd"],"-20")
        with self.assertRaises(ValueError):
            gc.project("sec_edgar",payload,stamp("2026-03-01"),cik=1,tag="NetIncomeLoss")
        self.assertEqual(gc.project("sec_edgar",raw(100,120),stamp("2026-03-01"),
                                    cik=1,tag="NetIncomeLoss")["values"]["annual_change_pct"],"20.0000")

    def test_missing_history_and_wrong_concept(self):
        with self.assertRaises(ValueError):
            self.project(raw(-100,120),"2026-02-16")
        with self.assertRaises(ValueError):
            gc.project_signed_sec_context(raw(-100,120),stamp("2026-03-01"),cik=1,tag="Revenues")
