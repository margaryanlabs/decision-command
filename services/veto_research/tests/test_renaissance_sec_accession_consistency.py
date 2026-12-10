import json
import sys
from datetime import UTC, datetime
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research import global_context as gc, sec_pit_benchmark as sec


def stamp(day):
    return int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp() * 1000)


def facts():
    return [{"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-15",
             "form": "10-K", "fp": "FY", "accn": "0000000001-25-000001", "val": 100},
            {"start": "2025-01-01", "end": "2025-12-31", "filed": "2026-02-15",
             "form": "10-K", "fp": "FY", "accn": "0000000001-26-000001", "val": 120}]


def raw(rows):
    return json.dumps({"cik": 1, "entityName": "Synthetic company", "taxonomy": "us-gaap",
                       "tag": "Revenues", "units": {"USD": rows}}).encode()


class AccessionConsistencyTests(unittest.TestCase):
    def consumers(self, rows, day="2026-03-01"):
        payload, at = raw(rows), stamp(day)
        return (lambda: gc.project("sec_edgar", payload, at, cik=1, tag="Revenues"),
                lambda: sec.build_growth_cases(payload, cik=1, tag="Revenues",
                                               as_of_ms=at, collected_at_ms=at))

    def test_same_accession_with_conflicting_dates_or_forms_across_years(self):
        for conflict in ("date", "form"):
            rows = facts()
            rows[0]["accn"] = rows[1]["accn"]
            if conflict == "form":
                rows[0]["filed"] = rows[1]["filed"]
                rows[0]["form"] = "10-K/A"
            for consumer in self.consumers(rows):
                with self.subTest(conflict=conflict), self.assertRaisesRegex(ValueError, "accession metadata"):
                    consumer()

    def test_same_filing_can_legitimately_report_two_annual_periods(self):
        rows = facts()
        for key in ("accn", "filed", "form"):
            rows[0][key] = rows[1][key]
        context, benchmark = self.consumers(rows)
        self.assertEqual(context()["values"]["annual_change_pct"], "20.0000")
        self.assertEqual(benchmark()["case_count"], 1)

    def test_future_conflicting_accession_does_not_poison_prior_cutoff(self):
        rows = facts()
        rows.append({**rows[1], "accn": rows[0]["accn"], "filed": "2026-04-01", "val": 150})
        context, benchmark = self.consumers(rows)
        self.assertEqual(context()["values"]["current_usd"], "120")
        self.assertEqual(benchmark()["case_count"], 1)
        for consumer in self.consumers(rows, "2026-04-03"):
            with self.assertRaisesRegex(ValueError, "accession metadata"):
                consumer()

    def test_noncanonical_accession_rejected_by_both_consumers(self):
        rows = facts()
        rows[1]["accn"] = "０００００００００１-26-000001"
        for consumer in self.consumers(rows):
            with self.assertRaisesRegex(ValueError, "accession number"):
                consumer()

    def test_malformed_annual_filing_form_is_not_an_unhandled_type_error(self):
        for form in (None, [], {}, True):
            rows = facts()
            rows[1]["form"] = form
            for consumer in self.consumers(rows):
                with self.subTest(form=form), self.assertRaisesRegex(ValueError, "filing form"):
                    consumer()

    def test_invalid_concept_types_fail_closed_before_url_creation(self):
        for tag in (None, [], {}, 42):
            with self.subTest(tag=tag), self.assertRaisesRegex(ValueError, "allowlist"):
                sec.concept_url(1, tag)

    def test_future_malformed_form_does_not_poison_earlier_cutoff(self):
        for form in (None, [], {}, True):
            rows = facts()
            rows.append({**rows[1], "filed": "2026-04-01", "form": form, "val": 999})
            context, benchmark = self.consumers(rows)
            self.assertEqual(context()["values"]["current_usd"], "120")
            self.assertEqual(benchmark()["case_count"], 1)
            for consumer in self.consumers(rows, "2026-04-03"):
                with self.subTest(form=form), self.assertRaisesRegex(ValueError, "filing form"):
                    consumer()

    def test_availability_date_overflow_fails_closed(self):
        rows = facts()
        rows[1]["filed"] = "9999-12-31"
        for consumer in self.consumers(rows):
            with self.assertRaisesRegex(ValueError, "availability date"):
                consumer()
