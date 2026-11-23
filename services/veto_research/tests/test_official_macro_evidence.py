"""P3 official macro/FX/rates research gate tests — synthetic provider fixtures.

No live BLS, ECB or Treasury request and no model inference is performed here.
The tests establish parser, provenance, as-of and arithmetic invariants only.
"""
import io
import json
import os
import stat
import sys
from contextlib import redirect_stdout
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import unittest

import httpx

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import official_macro_evidence as m
from veto_research.finance_benchmark import digest


COLLECTED=1_795_000_000_000


def bls():
    return json.dumps({"status":"REQUEST_SUCCEEDED","Results":{"series":[{
      "seriesID":m.BLS_SERIES,"data":[
        {"year":"2024","period":"M10","value":"315.3"},
        {"year":"2025","period":"M10","value":"321.6"},
        {"year":"2024","period":"M11","value":"316.0"},
        {"year":"2025","period":"M11","value":"322.32"},
        {"year":"2025","period":"M13","value":"325.0"},
      ]}]}}).encode()


def ecb():
    return ("KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,"
            "TIME_PERIOD,OBS_VALUE,OBS_STATUS\n"
            "EXR/D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-19,1.0500,A\n"
            "EXR/D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-20,1.0605,A\n").encode()


def treasury():
    return b'''<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"
      xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata"
      xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices">
 <entry><content><m:properties>
  <d:NEW_DATE>2026-11-19T00:00:00</d:NEW_DATE>
  <d:BC_10YEAR>4.12</d:BC_10YEAR>
  <d:BC_2YEAR>4.15</d:BC_2YEAR>
 </m:properties></content></entry>
 <entry><content><m:properties>
  <d:NEW_DATE>2026-11-20T00:00:00</d:NEW_DATE>
  <d:BC_10YEAR>4.21</d:BC_10YEAR>
  <d:BC_2YEAR>3.89</d:BC_2YEAR>
 </m:properties></content></entry>
</feed>'''


def pack(source, raw, **kw):
    return m.build_pack(source,raw,collected_at_ms=COLLECTED,
                        as_of_ms=COLLECTED,**kw)


def answer(pack_, *,model="VETO_SYNTHETIC"):
    c=pack_["cases"][0]
    return {"model_id":model,"case_id":c["case_id"],
            "action":"RESEARCH","answer":c["gold_numeric"]["value"],
            "citations":[x["source_hash"] for x in c["sources"]]}


class MacroFxRates(unittest.TestCase):
    def test_bls_cpi_yoy_is_unadjusted_and_uses_12_month_match(self):
        p=pack("bls_cpi",bls())
        c=p["cases"][0]
        self.assertEqual(c["domain"],"MACRO")
        self.assertEqual(c["gold_numeric"]["value"],"2.00")
        self.assertEqual(c["observation_time"],"2025-11")
        self.assertIn("unadjusted",c["question"])
        self.assertEqual(c["sources"][0]["receipt"]["observation"]["period"],"2024-11")
        self.assertEqual(len(c["sources"]),2)

    def test_bls_invalid_series_and_conflicting_revisions_blocked(self):
        x=json.loads(bls())
        x["Results"]["series"][0]["seriesID"]="UNRECOGNIZED"
        with self.assertRaisesRegex(ValueError,"identity"):
            pack("bls_cpi",json.dumps(x).encode())
        x=json.loads(bls())
        x["Results"]["series"][0]["data"].append({"year":"2025","period":"M11","value":"555.00"})
        with self.assertRaisesRegex(ValueError,"contradictory"):
            pack("bls_cpi",json.dumps(x).encode())

    def test_bls_official_missing_observations_are_not_zero(self):
        x=json.loads(bls())
        rows=x["Results"]["series"][0]["data"]
        rows.extend([{"year":"2026","period":"M01","value":"-"},
                     {"year":"2026","period":"M02","value":" : "},
                     {"year":"2026","period":"M03","value":"   "}])
        result=pack("bls_cpi",json.dumps(x).encode())
        self.assertEqual(result["cases"][0]["observation_time"],"2025-11")
        self.assertEqual(result["cases"][0]["gold_numeric"]["value"],"2.00")
        rows[-1]["value"]="nonsensical-index"
        with self.assertRaisesRegex(ValueError,"malformed CPI index"):
            pack("bls_cpi",json.dumps(x).encode())

    def test_bls_no_year_over_year_pair_is_not_fabricated(self):
        x=json.loads(bls())
        x["Results"]["series"][0]["data"]=[x["Results"]["series"][0]["data"][0]]
        with self.assertRaisesRegex(ValueError,"no matched"):
            pack("bls_cpi",json.dumps(x).encode())

    def test_ecb_eur_usd_change_and_bid_ask_caution(self):
        p=pack("ecb_fx",ecb(),currency="USD")
        c=p["cases"][0]
        self.assertEqual(c["domain"],"FX")
        self.assertEqual(c["gold_numeric"]["value"],"1.00")
        self.assertIn("USD per EUR",c["question"])
        self.assertIn("do not interpret as a tradable fill",c["question"])
        self.assertEqual(c["sources"][1]["receipt"]["observation"]["value"],"1.0605")

    def test_ecb_currency_identity_and_duplicates_enforced(self):
        x=ecb().replace(b",USD,EUR,",b",JPY,EUR,")
        with self.assertRaisesRegex(ValueError,"identity"):
            pack("ecb_fx",x)
        x=ecb()+b"EXR/D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-20,0.5000,A\n"
        with self.assertRaisesRegex(ValueError,"contradictory"):
            pack("ecb_fx",x)

    def test_ecb_empty_sdmx_obs_value_is_skipped_not_zero(self):
        raw=ecb()+(
            b"EXR/D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-21,,M\\n"
            b"EXR/D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-22, :,M\\n"
        )
        result=pack("ecb_fx",raw)
        self.assertEqual(result["cases"][0]["observation_time"],"2026-11-20")
        self.assertEqual(result["cases"][0]["gold_numeric"]["value"],"1.00")
        raw=raw.replace(b"2026-11-21,,M",b"2026-11-21,not-a-number,M")
        with self.assertRaisesRegex(ValueError,"malformed ECB FX reference"):
            pack("ecb_fx",raw)

    def test_ecb_missing_csv_fields_and_unlisted_pair(self):
        with self.assertRaisesRegex(ValueError,"field contract"):
            pack("ecb_fx",b"TIME_PERIOD,OBS_VALUE\n2026-11-20,1.03\n")
        with self.assertRaisesRegex(ValueError,"allowlisted"):
            m.source_url("ecb_fx",currency="RUB")

    def test_treasury_10y_2y_basis_points(self):
        p=pack("treasury_yields",treasury())
        c=p["cases"][0]
        self.assertEqual(c["domain"],"RATES")
        self.assertEqual(c["gold_numeric"]["unit"],"bps")
        self.assertEqual(c["gold_numeric"]["value"],"32.00")
        self.assertIn("10Y minus 2Y",c["question"])
        self.assertEqual(len(c["sources"]),2)

    def test_treasury_missing_yield_and_bad_xml_blocked(self):
        x=treasury().replace(b"<d:BC_2YEAR>3.89</d:BC_2YEAR>",b"")
        p=pack("treasury_yields",x)
        self.assertEqual(p["cases"][0]["observation_time"],"2026-11-19")
        with self.assertRaisesRegex(ValueError,"XML external declarations"):
            pack("treasury_yields",b'<!DOCTYPE x><feed><entry/></feed>')
        with self.assertRaises(Exception):
            pack("treasury_yields",b"<not-a-legal-feed")

    def test_treasury_conflicting_same_day_yields_blocked(self):
        x=treasury().replace(b"<d:BC_2YEAR>3.89</d:BC_2YEAR>",
            b"<d:BC_2YEAR>3.89</d:BC_2YEAR><d:BC_2YEAR>3.80</d:BC_2YEAR>")
        # Duplicate tag is not a credible distinct record; the existing parser
        # will take the last tag, so this test instead provides two entries.
        x=treasury().replace(b"</feed>",
            b'''<entry><content><m:properties>
               <d:NEW_DATE>2026-11-20T00:00:00</d:NEW_DATE>
               <d:BC_10YEAR>9.99</d:BC_10YEAR>
               <d:BC_2YEAR>2.20</d:BC_2YEAR>
             </m:properties></content></entry></feed>''')
        with self.assertRaisesRegex(ValueError,"contradictory"):
            pack("treasury_yields",x)

    def test_unseen_before_collection_strict_point_in_time(self):
        for source,raw in (("bls_cpi",bls()),("ecb_fx",ecb()),("treasury_yields",treasury())):
            with self.subTest(source=source),self.assertRaisesRegex(ValueError,"historical as-of predates"):
                m.build_pack(source,raw,collected_at_ms=COLLECTED,
                             as_of_ms=COLLECTED-1)

    def test_all_three_fact_availability_tied_to_actual_capture(self):
        for source,raw in (("bls_cpi",bls()),("ecb_fx",ecb()),("treasury_yields",treasury())):
            with self.subTest(source=source):
                p=pack(source,raw)
                c=p["cases"][0]
                self.assertFalse(p["historical_vintage_verified"])
                self.assertFalse(c["historical_vintage_verified"])
                self.assertEqual(c["as_of_ms"],COLLECTED)
                self.assertTrue(all(s["available_at_ms"]==COLLECTED for s in c["sources"]))
                self.assertFalse(p["grants_execution_authority"])

    def test_challenge_hides_labels_while_preserving_evidence(self):
        p=pack("ecb_fx",ecb())
        public=m.challenge(p)
        self.assertFalse(public["target_labels_disclosed"])
        self.assertNotIn("gold_numeric",str(public))
        self.assertNotIn("gold_facts",str(public))
        self.assertEqual(len(public["cases"][0]["sources"]),2)

    def test_score_requires_correct_number_and_both_source_citations(self):
        p=pack("treasury_yields",treasury())
        good=answer(p)
        report=m.score(p,[good],pinned_gold_sha256=digest(p))
        self.assertTrue(report["results"]["VETO_SYNTHETIC"]["correct_with_evidence"])
        self.assertFalse(report["grants_model_promotion_authority"])
        good["citations"]=good["citations"][:1]
        report=m.score(p,[good],pinned_gold_sha256=digest(p))
        self.assertFalse(report["results"]["VETO_SYNTHETIC"]["correct_with_evidence"])
        self.assertTrue(report["results"]["VETO_SYNTHETIC"]["numeric_match"])

    def test_gold_attestation_and_training_overlap(self):
        p=pack("bls_cpi",bls())
        with self.assertRaisesRegex(ValueError,"gold checksum"):
            m.score(p,[answer(p)],pinned_gold_sha256="a"*64)
        with self.assertRaisesRegex(ValueError,"known training source"):
            m.score(p,[answer(p)],pinned_gold_sha256=digest(p),
                    known_train_sources=[p["cases"][0]["sources"][0]["source_hash"]])

    def test_reject_unsupported_trade_action_and_false_abstention(self):
        p=pack("ecb_fx",ecb())
        row=answer(p)
        row["action"]="SEND_ORDER"
        with self.assertRaisesRegex(ValueError,"cannot submit orders"):
            m.score(p,[row],pinned_gold_sha256=digest(p))
        row["action"]="WAIT"
        with self.assertRaisesRegex(ValueError,"contradict"):
            m.score(p,[row],pinned_gold_sha256=digest(p))
        row["answer"]=None
        result=m.score(p,[row],pinned_gold_sha256=digest(p))
        self.assertTrue(result["results"]["VETO_SYNTHETIC"]["abstained"])
        self.assertFalse(result["results"]["VETO_SYNTHETIC"]["correct_with_evidence"])

    def test_duplicate_results_and_corrupt_manifest_blocked(self):
        p=pack("ecb_fx",ecb())
        row=answer(p)
        with self.assertRaisesRegex(ValueError,"duplicated"):
            m.score(p,[row,row],pinned_gold_sha256=digest(p))
        p["cases"][0]["gold_numeric"]["value"]="999"
        with self.assertRaisesRegex(ValueError,"checksum"):
            m.challenge(p)

    def test_bounded_http_allowlist_and_redirect_refusal(self):
        self.assertIn("api.bls.gov",m.source_url("bls_cpi"))
        self.assertIn("data-api.ecb.europa.eu",m.source_url("ecb_fx"))
        self.assertIn("home.treasury.gov",m.source_url("treasury_yields"))
        with self.assertRaisesRegex(ValueError,"unknown"):
            m.source_url("untrusted://host")
        with self.assertRaisesRegex(ValueError,"range"):
            m.source_url("treasury_yields",year=1800)
        for status in (301,403,429,500):
            with httpx.Client(transport=httpx.MockTransport(
                    lambda request:httpx.Response(status,headers={"location":"https://example.org"}))) as client:
                with self.assertRaisesRegex(ValueError,"HTTP "+str(status)):
                    m.fetch_official("bls_cpi",client=client)

    def test_http_response_does_not_accept_oversize_or_html(self):
        with httpx.Client(transport=httpx.MockTransport(
                lambda request:httpx.Response(200,
                    headers={"content-type":"application/json",
                             "content-length":str(m.MAX_BYTES+1)},
                    content=b"{}"))) as client:
            with self.assertRaisesRegex(ValueError,"too large"):
                m.fetch_official("bls_cpi",client=client)
        with httpx.Client(transport=httpx.MockTransport(
                lambda request:httpx.Response(200,
                    headers={"content-type":"text/html"},
                    content=b"<html>not a rate</html>"))) as client:
            with self.assertRaisesRegex(ValueError,"content type"):
                m.fetch_official("bls_cpi",client=client)

    def test_cli_private_receipts_and_hash_pinning(self):
        with TemporaryDirectory() as tmp:
            path=Path(tmp)
            raw=path/"raw.json"
            gold=path/"gold.json"
            public=path/"challenge.json"
            args=["veto-p3","create","--source","bls_cpi",
                  "--raw",str(raw),"--gold",str(gold),"--challenge",str(public)]
            buffer=io.StringIO()
            with patch.object(m,"fetch_official",return_value=(bls(),COLLECTED)),\
                    patch.object(sys,"argv",args),redirect_stdout(buffer):
                m.main()
            receipt=json.loads(buffer.getvalue())
            self.assertEqual(stat.S_IMODE(gold.stat().st_mode),0o600)
            self.assertEqual(stat.S_IMODE(raw.stat().st_mode),0o600)
            self.assertNotIn("gold_numeric",public.read_text())
            self.assertEqual(receipt["gold_sha256"],digest(json.loads(gold.read_text())))
            outputs=path/"outputs.json"
            outputs.write_text(json.dumps([answer(json.loads(gold.read_text()))]))
            args=["veto-p3","score","--gold",str(gold),"--outputs",str(outputs),
                  "--pinned-gold-sha256",receipt["gold_sha256"]]
            scored=io.StringIO()
            with patch.object(sys,"argv",args),redirect_stdout(scored):
                m.main()
            self.assertTrue(json.loads(scored.getvalue())["results"]["VETO_SYNTHETIC"]["correct_with_evidence"])
            with patch.object(sys,"argv",["veto-p3","create","--source","bls_cpi",
                    "--raw",str(raw),"--gold",str(gold),"--challenge",str(public)]):
                with self.assertRaisesRegex(ValueError,"distinct and new"):
                    m.main()


if __name__=="__main__":
    unittest.main()
