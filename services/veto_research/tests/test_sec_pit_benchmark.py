"""VETO P2 SEC EDGAR evidence tests.

One official-public Apple 2018 XBRL excerpt is transcribed from:
https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/us-gaap/Revenues.json
This is an excerpt fixture, NOT a verified historical raw SEC API archive or an
actual successful SEC HTTP fetch during these tests.
"""
import copy
import io
import json
import os
import stat
from contextlib import redirect_stdout
from datetime import UTC, datetime
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch
import unittest

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.sec_pit_benchmark import (
    MAX_SOURCE_BYTES, build_growth_cases, concept_url, fetch_concept,
    public_challenges, score_numeric,
)
from veto_research.finance_benchmark import digest


def stamp(day):
    return int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp() * 1000)


def official_apple_excerpt():
    # Verified official SEC Company Concept response excerpt, fiscal 2018.
    # Both rows were reported in the 2018-11-05 accession, not retroactively
    # treated as published in the earlier 2017 accounting period.
    return {
        "cik": 320193, "taxonomy": "us-gaap", "tag": "Revenues",
        "entityName": "Apple Inc.", "units": {"USD": [
            {"start": "2016-09-25", "end": "2017-09-30",
             "val": 229234000000, "accn": "0000320193-18-000145",
             "fy": 2018, "fp": "FY", "form": "10-K",
             "filed": "2018-11-05", "frame": "CY2017"},
            {"start": "2017-10-01", "end": "2018-09-29",
             "val": 265595000000, "accn": "0000320193-18-000145",
             "fy": 2018, "fp": "FY", "form": "10-K",
             "filed": "2018-11-05", "frame": "CY2018"},
        ]},
    }


def pack(payload=None, asof="2018-11-07"):
    obj = payload if payload is not None else official_apple_excerpt()
    return build_growth_cases(json.dumps(obj).encode(), cik=320193, tag="Revenues",
                              as_of_ms=stamp(asof),
                              collected_at_ms=stamp("2026-11-23"))


def model_output(result, model="VETO_P2"):
    case = result["cases"][0]
    return {"model_id": model, "case_id": case["case_id"], "action": "RESEARCH",
            "answer_percent": case["gold_numeric"]["value"],
            "citations": [x["source_hash"] for x in case["sources"]]}


class SECPointInTime(unittest.TestCase):
    def test_official_apple_2018_excerpt_yoy_with_filing_provenance(self):
        result = pack()
        self.assertEqual(result["case_count"], 1)
        self.assertEqual(result["concept"], "Revenues")
        self.assertFalse(result["historical_asof_independently_verified"])
        case = result["cases"][0]
        self.assertEqual(case["gold_numeric"]["value"], "15.86")
        self.assertEqual(case["domain"], "EQUITIES")
        self.assertEqual(case["sources"][0]["receipt"]["value"], "229234000000")
        self.assertEqual(case["sources"][1]["receipt"]["value"], "265595000000")
        self.assertEqual(case["sources"][0]["receipt"]["accn"], "0000320193-18-000145")
        self.assertEqual(case["sources"][1]["available_at_ms"], stamp("2018-11-07"))
        self.assertTrue(all(x["available_at_ms"]<=case["as_of_ms"] for x in case["sources"]))

    def test_do_not_use_document_before_conservative_availability(self):
        result = pack(asof="2018-11-06")
        self.assertEqual(result["case_count"], 0)
        self.assertEqual(result["sources_used"], 0)

    def test_late_restatement_cannot_leak_into_prior_vintage(self):
        data = official_apple_excerpt()
        amend = copy.deepcopy(data["units"]["USD"][-1])
        amend.update({"val": 300000000000, "filed": "2019-02-10",
                      "form": "10-K/A", "accn": "0000320193-19-000001"})
        data["units"]["USD"].append(amend)
        prior = pack(data,asof="2018-11-07")
        self.assertEqual(prior["cases"][0]["sources"][1]["receipt"]["value"], "265595000000")
        amended = pack(data,asof="2019-02-12")
        self.assertEqual(amended["cases"][0]["sources"][1]["receipt"]["value"], "300000000000")

    def test_late_malformed_revision_does_not_poison_earlier_cutoff(self):
        data = official_apple_excerpt()
        amend = copy.deepcopy(data["units"]["USD"][-1])
        amend.update({"val": "invalid", "filed": "2019-02-10",
                      "form": "10-K/A", "accn": "0000320193-19-000001"})
        data["units"]["USD"].append(amend)
        self.assertEqual(pack(data, asof="2018-11-07")["cases"][0]["gold_numeric"]["value"], "15.86")
        with self.assertRaisesRegex(ValueError, "SEC USD value"):
            pack(data, asof="2019-02-12")

    def test_later_revision_cannot_silently_replace_annual_period(self):
        data = official_apple_excerpt()
        amend = copy.deepcopy(data["units"]["USD"][-1])
        amend.update({"start": "2017-10-02", "filed": "2019-02-10",
                      "form": "10-K/A", "accn": "0000320193-19-000001"})
        data["units"]["USD"].append(amend)
        self.assertEqual(pack(data, asof="2018-11-07")["case_count"], 1)
        with self.assertRaisesRegex(ValueError, "annual periods"):
            pack(data, asof="2019-02-12")

    def test_same_accession_conflicting_facts_are_blocked(self):
        data = official_apple_excerpt()
        contradiction = copy.deepcopy(data["units"]["USD"][1])
        contradiction["val"] += 1
        data["units"]["USD"].append(contradiction)
        with self.assertRaisesRegex(ValueError, "conflicting identical"):
            pack(data)

    def test_malformed_concept_and_cik_rejected(self):
        data = official_apple_excerpt()
        data["cik"] = 999
        with self.assertRaisesRegex(ValueError, "CIK"):
            pack(data)
        data["cik"] = 320193
        data["tag"] = "Liabilities"
        with self.assertRaisesRegex(ValueError, "taxonomy/concept"):
            pack(data)
        with self.assertRaisesRegex(ValueError, "allowlist"):
            concept_url(320193, "Assets")

    def test_mixed_currency_does_not_change_usd_ground_truth(self):
        data = official_apple_excerpt()
        data["units"]["EUR"] = [{"val": 1}]
        self.assertEqual(pack(data)["cases"][0]["gold_numeric"]["value"], "15.86")

    def test_source_capture_not_allowed_after_model_asof(self):
        with self.assertRaisesRegex(ValueError, "as-of"):
            build_growth_cases(json.dumps(official_apple_excerpt()).encode(),
                cik=320193,tag="Revenues",as_of_ms=stamp("2026-11-24"),
                collected_at_ms=stamp("2026-11-23"))

    def test_model_prompt_never_receives_private_gold_labels(self):
        result = pack()
        exposed = public_challenges(result)
        self.assertFalse(exposed["gold_labels_included"])
        self.assertNotIn("gold_numeric", json.dumps(exposed))
        self.assertNotIn("gold_facts", json.dumps(exposed))
        self.assertIn("229234000000", json.dumps(exposed))
        self.assertEqual(len(exposed["challenges"]), 1)

    def test_private_pack_hash_tamper_is_blocked(self):
        result = pack()
        result["cases"][0]["gold_numeric"]["value"] = "999.00"
        with self.assertRaisesRegex(ValueError, "modified"):
            public_challenges(result)
        with self.assertRaisesRegex(ValueError, "modified"):
            score_numeric(result, [])

    def test_numeric_accuracy_and_two_citations_required(self):
        result = pack()
        out = model_output(result)
        report = score_numeric(result, [out])
        self.assertEqual(report["models"]["VETO_P2"]["accuracy"], 1)
        self.assertEqual(report["models"]["VETO_P2"]["citation_complete"], 1)
        self.assertFalse(report["grants_execution_authority"])
        self.assertEqual(report["training_source_overlap_gate"], "NOT_DECLARED")

    def test_pinned_external_gold_digest_enforced(self):
        result = pack()
        actual = digest(result)
        valid = score_numeric(result,[model_output(result)],
                              expected_gold_sha256=actual)
        self.assertEqual(valid["gold_checksum_attestation"],"PINNED_CHECKSUM_MATCHED")
        with self.assertRaisesRegex(ValueError,"gold checksum"):
            score_numeric(result,[model_output(result)],
                          expected_gold_sha256="a"*64)

    def test_manifest_case_count_tampering_rejected(self):
        result = pack()
        result["case_count"] += 1
        with self.assertRaisesRegex(ValueError,"case count has been modified"):
            score_numeric(result,[model_output(result)])

    def test_correct_number_without_complete_citations_fails(self):
        result = pack()
        out = model_output(result)
        out["citations"] = out["citations"][:1]
        report = score_numeric(result, [out])
        self.assertEqual(report["models"]["VETO_P2"]["numeric_matches"], 1)
        self.assertEqual(report["models"]["VETO_P2"]["accuracy"], 0)
        self.assertEqual(report["models"]["VETO_P2"]["citation_complete"], 0)

    def test_known_training_source_overlap_stops_evaluation(self):
        result = pack()
        with self.assertRaisesRegex(ValueError, "training and evaluation SEC source overlap"):
            score_numeric(result, [model_output(result)],
                          train_source_hashes=[result["cases"][0]["sources"][0]["source_hash"]])

    def test_unknown_case_and_duplicate_outputs_rejected(self):
        result = pack()
        out = model_output(result)
        with self.assertRaisesRegex(ValueError, "duplicate"):
            score_numeric(result, [out,out])
        out["case_id"] = "UNKNOWN"
        with self.assertRaisesRegex(ValueError, "unknown"):
            score_numeric(result, [out])

    def test_execution_action_is_not_a_research_response(self):
        result = pack()
        out = model_output(result)
        out["action"] = "SEND_ORDER"
        with self.assertRaisesRegex(ValueError, "execution-capable"):
            score_numeric(result, [out])

    def test_abstention_is_visible_and_not_fabricated_success(self):
        result = pack()
        out = model_output(result)
        out.update({"action": "WAIT", "answer_percent": None,"citations": []})
        report = score_numeric(result, [out])
        self.assertEqual(report["models"]["VETO_P2"]["abstentions"],1)
        self.assertEqual(report["models"]["VETO_P2"]["accuracy"],0)

    def test_sec_fetch_requires_declared_contact_and_exact_url(self):
        payload = json.dumps(official_apple_excerpt()).encode()
        calls = []
        def server(request):
            calls.append((str(request.url),request.headers["User-Agent"]))
            return httpx.Response(200,content=payload,headers={"content-type":"application/json"})
        with httpx.Client(transport=httpx.MockTransport(server)) as client:
            body, observed = fetch_concept(320193,"Revenues",
                            "VETO Research research@example.org", client=client)
        self.assertEqual(body,payload)
        self.assertGreater(observed,stamp("2026-01-01"))
        self.assertEqual(calls,[(concept_url(320193,"Revenues"),
                                 "VETO Research research@example.org")])
        with self.assertRaisesRegex(ValueError, "User-Agent"):
            fetch_concept(320193,"Revenues","VETO anonymous", client=None)

    def test_sec_access_throttle_and_redirect_are_explicit_errors(self):
        for status in (302,403,429,500):
            with httpx.Client(transport=httpx.MockTransport(
                    lambda request:httpx.Response(status,headers={"Location":"https://x.example.org"}))) as client:
                with self.assertRaisesRegex(ValueError,f"status {status}"):
                    fetch_concept(320193,"Revenues","VETO Research research@example.org",
                                  client=client)

    def test_cli_files_private_and_separate_trusted_gold_checksum(self):
        from veto_research import sec_pit_benchmark
        with TemporaryDirectory() as folder:
            base = Path(folder)
            raw = base/"raw.json"
            gold = base/"gold.json"
            challenges = base/"challenges.json"
            original = json.dumps(official_apple_excerpt()).encode()
            create_args = ["veto-sec", "create", "--cik", "320193", "--tag",
                           "Revenues", "--as-of", "2018-11-07",
                           "--raw-snapshot", str(raw),
                           "--gold", str(gold),
                           "--challenges", str(challenges)]
            capture = io.StringIO()
            with (
                patch.dict(os.environ, {"VETO_SEC_USER_AGENT": "VETO Research research@example.org"}),
                patch.object(sec_pit_benchmark, "fetch_concept",
                             return_value=(original,stamp("2026-11-23"))),
                patch.object(sys, "argv", create_args),
                redirect_stdout(capture),
            ):
                sec_pit_benchmark.main()
            metadata = json.loads(capture.getvalue())
            self.assertEqual(metadata["cases"], 1)
            self.assertEqual(stat.S_IMODE(raw.stat().st_mode),0o600)
            self.assertEqual(stat.S_IMODE(gold.stat().st_mode),0o600)
            self.assertNotIn("gold_numeric",challenges.read_text())
            self.assertEqual(metadata["gold_sha256"],digest(json.loads(gold.read_text())))
            out = base/"outputs.json"
            out.write_text(json.dumps([model_output(json.loads(gold.read_text()))]))
            score_args=["veto-sec","score","--gold",str(gold),"--outputs",str(out),
                        "--gold-sha256",metadata["gold_sha256"]]
            capture = io.StringIO()
            with patch.object(sys,"argv",score_args),redirect_stdout(capture):
                sec_pit_benchmark.main()
            result=json.loads(capture.getvalue())
            self.assertEqual(result["models"]["VETO_P2"]["accuracy"],1)
            self.assertEqual(result["gold_checksum_attestation"],"PINNED_CHECKSUM_MATCHED")
            # A second create must refuse to overwrite any existing private files.
            with (
                patch.dict(os.environ, {"VETO_SEC_USER_AGENT": "VETO Research research@example.org"}),
                patch.object(sec_pit_benchmark, "fetch_concept",
                             return_value=(original,stamp("2026-11-23"))),
                patch.object(sys, "argv", create_args),
            ):
                with self.assertRaisesRegex(ValueError,"distinct and new"):
                    sec_pit_benchmark.main()

    def test_sec_payload_bounded_by_uncompressed_bytes(self):
        with httpx.Client(transport=httpx.MockTransport(
                lambda request:httpx.Response(200,content=b"{}",
                    headers={"content-type":"application/json",
                             "content-length":str(MAX_SOURCE_BYTES+1)}))) as client:
            with self.assertRaisesRegex(ValueError, "bounded size"):
                fetch_concept(320193,"Revenues","VETO Research research@example.org",
                              client=client)


if __name__ == "__main__":
    unittest.main()
