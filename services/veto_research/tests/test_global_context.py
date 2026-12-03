import json
import os
from datetime import UTC,datetime
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import global_context as gc
from veto_research.market import canonical,digest
from veto_research.objects import FilesystemObjects

STAMP=int(datetime(2026,11,28,7,tzinfo=UTC).timestamp()*1000)
def cpi(period="2026",value="315"):
    return json.dumps({"status":"REQUEST_SUCCEEDED","Results":{"series":[
        {"seriesID":"CUUR0000SA0","data":[
            {"year":"2025","period":"M10","value":"300"},
            {"year":period,"period":"M10","value":value}]}]}}).encode()

def fx():
    return ("FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\n"
            "D,USD,EUR,SP00,A,2026-11-26,1.1\n"
            "D,USD,EUR,SP00,A,2026-11-27,1.11\n").encode()

def yields():
    return b"<feed><entry><properties><NEW_DATE>2026-11-27</NEW_DATE><BC_10YEAR>4.1</BC_10YEAR><BC_2YEAR>3.9</BC_2YEAR></properties></entry></feed>"

def yields_history(ten="4.2",two="4.4"):
    earlier=(f"<entry><properties><NEW_DATE>2026-11-25</NEW_DATE>"
             f"<BC_10YEAR>{ten}</BC_10YEAR><BC_2YEAR>{two}</BC_2YEAR></properties></entry>").encode()
    return yields().replace(b"<feed>",b"<feed>"+earlier,1)

def secdata():
    def fact(year,value):
        return {"start":f"{year}-01-01","end":f"{year}-12-31","filed":f"{year+1}-02-15",
                "form":"10-K","fp":"FY","accn":f"0000000001-{str(year+1)[-2:]}-000001","val":value}
    return json.dumps({"cik":1,"taxonomy":"us-gaap","tag":"Revenues","units":{"USD":[fact(2024,100),fact(2025,120)]}}).encode()

class GlobalContextTests(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store=FilesystemObjects(tmp.name)

    def snapshot(self, facts, created=STAMP, sec=False):
        return self.store.put(canonical({"version":gc.VERSION,"created_ms":created,
            "facts":facts,"failures":{},"sec_requested":sec}))

    def test_official_metric_projections(self):
        self.assertEqual(gc.project("bls_cpi",cpi(),STAMP)["values"]["yoy_pct"],"5.0000")
        self.assertEqual(gc.project("ecb_fx",fx(),STAMP)["values"]["usd_per_eur"],"1.11")
        self.assertEqual(gc.project("treasury_yields",yields(),STAMP,year=2026)["values"]["spread_bps"],"20.0")
        self.assertEqual(gc.project("sec_edgar",secdata(),STAMP,cik=1,tag="Revenues")["values"]["annual_change_pct"],"20.0000")

    def test_treasury_change_uses_both_complete_observations_in_one_capture(self):
        for ten,two,prior,delta,direction in (
            ("4.2","4.4","-20.0","40.0","INCREASED"),
            ("4.4","3.9","50.0","-30.0","DECREASED"),
            ("4.4","4.2","20.0","0.0","UNCHANGED"),
        ):
            with self.subTest(ten=ten,two=two):
                raw=yields_history(ten,two)
                raw_id=self.store.put(raw)
                receipt=gc.project("treasury_yields",raw,STAMP,year=2026)
                snapshot=self.snapshot({"treasury_yields":receipt})
                plain=gc.join(self.store,snapshot,as_of_ms=STAMP,sources=("treasury_yields",))
                with patch.object(self.store,"get",wraps=self.store.get) as get:
                    result=gc.join(self.store,snapshot,as_of_ms=STAMP,sources=("treasury_yields",),compare_treasury=True)
                self.assertEqual([call.args[0] for call in get.call_args_list],[snapshot,raw_id])
                comparison=result.pop("treasury_comparison")
                self.assertEqual(result,plain)
                self.assertEqual(comparison["evidence_id"],receipt["evidence_id"])
                self.assertEqual(comparison["previous"],{"period":"2026-11-25","ten_year_pct":ten,
                                                         "two_year_pct":two,"spread_bps":prior})
                self.assertEqual(comparison["current"]["period"],"2026-11-27")
                self.assertEqual(comparison["current"]["spread_bps"],"20.0")
                self.assertEqual(comparison["spread_change_bps"],delta)
                self.assertEqual(comparison["direction"],direction)

    def test_treasury_change_with_one_complete_observation_abstains(self):
        raw=yields()
        self.store.put(raw)
        receipt=gc.project("treasury_yields",raw,STAMP,year=2026)
        result=gc.join(self.store,self.snapshot({"treasury_yields":receipt}),as_of_ms=STAMP,
                       sources=("treasury_yields",),compare_treasury=True)
        self.assertEqual(result["treasury_comparison"],{
            "version":"treasury-2s10s-change-v1","state":"INSUFFICIENT_HISTORY","evidence_id":receipt["evidence_id"],
        })

    def test_future_snapshot_and_partial_coverage(self):
        r=gc.project("bls_cpi",cpi(),STAMP)
        self.store.put(cpi())
        id=self.snapshot({"bls_cpi":r})
        with self.assertRaises(ValueError):
            gc.join(self.store,id,as_of_ms=STAMP-1)
        out=gc.join(self.store,id,as_of_ms=STAMP)
        self.assertEqual(out["status"],"PARTIAL")
        self.assertFalse(out["causal_attribution"])
        self.assertEqual(out["missing"]["ecb_fx"],"UNAVAILABLE")
        self.assertNotIn("gold_numeric",out["facts"]["bls_cpi"])

    def test_two_cutoffs_read_each_source_once(self):
        r=gc.project("bls_cpi",cpi(),STAMP)
        self.store.put(cpi())
        artifact=self.snapshot({"bls_cpi":r})
        with patch.object(self.store,"get",wraps=self.store.get) as read,patch.object(gc,"_project",wraps=gc._project) as project:
            out=gc.join(self.store,artifact,as_of_ms=STAMP+1000,original_cutoff_ms=STAMP)
            self.assertEqual(out["facts"]["bls_cpi"]["evidence_id"],r["evidence_id"])
            self.assertEqual(read.call_count,2)
            self.assertEqual(project.call_count,1)
            with self.assertRaises(ValueError):
                gc.join(self.store,artifact,as_of_ms=STAMP+1000,original_cutoff_ms=STAMP-1)
            with self.assertRaises(ValueError):
                gc.join(self.store,artifact,as_of_ms=STAMP,original_cutoff_ms=STAMP+1)
        with patch.object(self.store,"get",wraps=self.store.get) as read:
            out=gc.join(self.store,artifact,as_of_ms=STAMP+8*gc.DAY,original_cutoff_ms=STAMP)
            self.assertEqual(out["facts"],{})
            self.assertEqual(read.call_count,1)

    def test_stale_snapshot_excluded(self):
        r=gc.project("ecb_fx",fx(),STAMP)
        out=gc.join(self.store,self.snapshot({"ecb_fx":r}),as_of_ms=STAMP+3*gc.DAY)
        self.assertEqual(out["facts"],{})
        self.assertEqual(out["missing"]["ecb_fx"],"STALE")

    def test_modified_receipt_rejected(self):
        r=gc.project("bls_cpi",cpi(),STAMP)
        r["values"]["yoy_pct"]="99"
        yields_receipt=gc.project("treasury_yields",yields(),STAMP,year=2026)
        self.store.put(yields())
        snapshot=self.snapshot({"bls_cpi":r,"treasury_yields":yields_receipt})
        out=gc.join(self.store,snapshot,as_of_ms=STAMP)
        self.assertEqual(out["status"],"PARTIAL")
        self.assertEqual(out["missing"]["bls_cpi"],"EVIDENCE_REJECTED")
        self.assertEqual(out["facts"]["treasury_yields"]["values"]["spread_bps"],"20.0")

    def test_rehashed_forgery_and_missing_raw_rejected(self):
        r=gc.project("bls_cpi",cpi(),STAMP)
        out=gc.join(self.store,self.snapshot({"bls_cpi":r}),as_of_ms=STAMP)
        self.assertEqual(out["status"],"UNAVAILABLE")
        self.assertEqual(out["missing"]["bls_cpi"],"SOURCE_READ_UNAVAILABLE")
        self.store.put(cpi())
        r["values"]["yoy_pct"]="999"
        r["evidence_id"]=digest(canonical({k:v for k,v in r.items() if k!="evidence_id"}))
        out=gc.join(self.store,self.snapshot({"bls_cpi":r}),as_of_ms=STAMP)
        self.assertEqual(out["facts"],{})
        self.assertEqual(out["missing"]["bls_cpi"],"EVIDENCE_REJECTED")

    def test_malformed_raw_and_later_source_are_isolated(self):
        self.store.put(cpi())
        treasury=gc.project("treasury_yields",yields(),STAMP,year=2026)
        treasury["raw_sha256"]=self.store.put(b"<feed>")
        treasury["evidence_id"]=digest(canonical({k:v for k,v in treasury.items() if k!="evidence_id"}))
        later=gc.project("ecb_fx",fx(),STAMP+1)
        prior=gc.project("bls_cpi",cpi(),STAMP)
        snapshot=self.snapshot({"bls_cpi":prior,"ecb_fx":later,"treasury_yields":treasury})
        with patch.object(self.store,"get",wraps=self.store.get) as read:
            out=gc.join(self.store,snapshot,as_of_ms=STAMP+1000,original_cutoff_ms=STAMP)
        self.assertEqual(list(out["facts"]),["bls_cpi"])
        self.assertEqual(out["missing"],{"ecb_fx":"NOT_AVAILABLE_AT_CUTOFF","treasury_yields":"EVIDENCE_REJECTED"})
        self.assertEqual(out["snapshot_created_ms"],STAMP)
        self.assertEqual(out["original_cutoff_ms"],STAMP)
        self.assertNotIn(later["raw_sha256"],[call.args[0] for call in read.call_args_list])

    def test_sec_excluded_before_reading_its_raw_archive(self):
        cpi_receipt=gc.project("bls_cpi",cpi(),STAMP)
        sec_receipt=gc.project("sec_edgar",secdata(),STAMP,cik=1,tag="Revenues")
        self.store.put(cpi())
        self.store.put(secdata())
        snapshot=self.snapshot({"bls_cpi":cpi_receipt,"sec_edgar":sec_receipt},sec=True)
        with patch.dict(os.environ,{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"true",
                                    "VETO_GLOBAL_CONTEXT_ARTIFACT_ID":snapshot,"VETO_SEC_SOURCE_APPROVED":"false"}), \
             patch.object(self.store,"get",wraps=self.store.get) as read:
            out=gc.configured_context(STAMP,self.store)
        self.assertEqual(list(out["facts"]),["bls_cpi"])
        self.assertNotIn("sec_edgar",out["missing"])
        self.assertNotIn(sec_receipt["raw_sha256"],[call.args[0] for call in read.call_args_list])

    def test_default_off_no_object_access(self):
        with patch.dict(os.environ,{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"false"}),patch.object(gc,"configured_objects") as store:
            self.assertEqual(gc.configured_context(STAMP)["status"],"NOT_CONFIGURED")
            store.assert_not_called()
            with self.assertRaises(ValueError):
                gc.capture(self.store)

    def test_capture_bounded_and_partial(self):
        def fetch(source,**kwargs):
            if source=="ecb_fx":
                raise ValueError("fixture unavailable")
            return (cpi() if source=="bls_cpi" else yields()),STAMP
        with patch.dict(os.environ,{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"true"}),patch.object(gc.macro,"fetch_official",side_effect=fetch) as f,patch.object(gc.sec,"fetch_concept") as s:
            # Freeze Treasury year in fixture via a projection wrapper to keep offline test date independent.
            real=gc.project
            with patch.object(gc,"project",side_effect=lambda source,raw,stamp,**kw: real(source,raw,stamp,year=2026)):
                out=gc.capture(self.store)
            self.assertEqual(f.call_count,3)
            s.assert_not_called()
            self.assertEqual(out["failed_sources"],["ecb_fx"])
            snap=json.loads(self.store.get(out["artifact_id"]))
            self.assertEqual(self.store.get(snap["facts"]["bls_cpi"]["raw_sha256"]),cpi())

if __name__=="__main__":
    unittest.main()
