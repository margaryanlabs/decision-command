import json
import sys
from datetime import UTC, datetime
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research import global_context as gc, sec_pit_benchmark as sec

STAMP = int(datetime(2026, 11, 28, tzinfo=UTC).timestamp() * 1000)


def raw(current_start="2025-01-01", current_filed="2026-02-15"):
    return json.dumps({"cik": 1, "entityName": "Synthetic company",
                       "taxonomy": "us-gaap", "tag": "Revenues", "units": {"USD": [
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-15",
         "form": "10-K", "fp": "FY", "accn": "0000000001-25-000001", "val": 100},
        {"start": current_start, "end": "2025-12-31", "filed": current_filed,
         "form": "10-K", "fp": "FY", "accn": "0000000001-26-000001", "val": 120}
    ]}}).encode()


class SecAnnualContextIntegrationTests(unittest.TestCase):
    def cases(self, payload):
        return sec.build_growth_cases(payload, cik=1, tag="Revenues",
                                      as_of_ms=STAMP, collected_at_ms=STAMP)

    def test_both_consumers_accept_adjacent_years(self):
        self.assertEqual(gc.project("sec_edgar", raw(), STAMP, cik=1,
                                    tag="Revenues")["values"]["annual_change_pct"], "20.0000")
        self.assertEqual(self.cases(raw())["case_count"], 1)

    def test_both_consumers_reject_overlap_and_gap(self):
        for start in ("2024-12-15", "2025-01-15"):
            with self.subTest(start=start):
                payload = raw(current_start=start)
                with self.assertRaisesRegex(ValueError, "noncomparable"):
                    gc.project("sec_edgar", payload, STAMP, cik=1, tag="Revenues")
                self.assertEqual(self.cases(payload)["case_count"], 0)

    def test_impossible_filing_rejected_by_both_consumers(self):
        payload = raw(current_filed="2025-12-30")
        with self.assertRaisesRegex(ValueError, "precedes period end"):
            gc.project("sec_edgar", payload, STAMP, cik=1, tag="Revenues")
        with self.assertRaisesRegex(ValueError, "precedes period end"):
            self.cases(payload)
