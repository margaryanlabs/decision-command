import json
import sys
from datetime import UTC, datetime
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research import global_context as gc
from veto_research.market import canonical, digest

STAMP=int(datetime(2026,3,1,tzinfo=UTC).timestamp()*1000)
REVENUE="Revenues"
NET="NetIncomeLoss"
CASH="NetCashProvidedByUsedInOperatingActivities"


def raw(tag,a,b,cik=1,amend=False):
    rows=[
        {"start":"2024-01-01","end":"2024-12-31","filed":"2025-02-15",
         "form":"10-K","fp":"FY","accn":"0000000001-25-000001","val":a},
        {"start":"2025-01-01","end":"2025-12-31","filed":"2026-02-15",
         "form":"10-K","fp":"FY","accn":"0000000001-26-000001","val":b}]
    if amend:
        rows.append({**rows[-1],"val":b+1,"form":"10-K/A","filed":"2026-02-27",
                     "accn":"0000000001-26-000002"})
    return json.dumps({"cik":cik,"taxonomy":"us-gaap","tag":tag,"units":{"USD":rows}}).encode()


def captures():
    return {REVENUE:(raw(REVENUE,100,120),STAMP-1),
            NET:(raw(NET,-10,12,amend=True),STAMP+1),
            CASH:(raw(CASH,20,18),STAMP+1000)}


class MultiMetricContextTests(unittest.TestCase):
    def project(self, data):
        return gc.project_multi_metric_sec_context(data,cik=1,revenue_tag=REVENUE)

    def test_common_cutoff_excludes_revision_and_binds_all_sources(self):
        data=captures()
        r=self.project(data)
        self.assertEqual(r["common_filing_cutoff_ms"],STAMP-1)
        self.assertEqual(r["available_at_ms"],STAMP+1000)
        self.assertEqual(r["values"]["changes"][NET]["current_usd"],"12")
        self.assertEqual(r["values"]["ratios"]["net_margin_pct"]["change_pp"],"20.0000")
        for tag,(body,stamp) in data.items():
            self.assertEqual(r["receipts"][tag]["raw_sha256"],digest(body))
            self.assertEqual(r["receipts"][tag]["captured_ms"],stamp)
        self.assertEqual(r["evidence_id"],digest(canonical({k:v for k,v in r.items() if k!="evidence_id"})))
        self.assertEqual(r["admission"],"NOT_ADMITTED")
        self.assertFalse(r["grants_execution_authority"])

    def test_mixed_company_and_wrong_concept_rejected(self):
        for body in (raw(NET,-10,12,cik=2),raw(CASH,-10,12)):
            data=captures()
            data[NET]=(body,STAMP)
            with self.assertRaises(ValueError):
                self.project(data)

    def test_late_capture_and_eligible_unmatched_revision_rejected(self):
        data=captures()
        data[CASH]=(data[CASH][0],STAMP+300000)
        with self.assertRaisesRegex(ValueError,"five-minute"):
            self.project(data)
        data={tag:(body,STAMP+2000) for tag,(body,_) in captures().items()}
        with self.assertRaisesRegex(ValueError,"vintage"):
            self.project(data)
