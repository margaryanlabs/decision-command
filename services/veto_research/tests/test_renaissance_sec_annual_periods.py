import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.sec_annual_periods import eligible_annual_period, comparable_annual_periods


def period(start, end, filed):
    return {"start": start, "end": end, "filed": filed}


class SecAnnualPeriodsTests(unittest.TestCase):
    def test_calendar_years_and_same_day_filing(self):
        prior = period("2024-01-01", "2024-12-31", "2025-02-15")
        current = period("2025-01-01", "2025-12-31", "2025-12-31")
        self.assertTrue(comparable_annual_periods(prior, current))

    def test_adjacent_52_and_53_week_years(self):
        prior = period("2023-10-01", "2024-09-28", "2024-11-01")
        current = period("2024-09-29", "2025-10-04", "2025-11-01")
        self.assertTrue(comparable_annual_periods(prior, current))

    def test_filing_before_period_end_and_short_period(self):
        self.assertFalse(eligible_annual_period("2025-01-01", "2025-12-31", "2025-12-30"))
        self.assertFalse(eligible_annual_period("2025-07-01", "2025-12-31", "2026-02-01"))

    def test_overlap_gap_and_nonconsecutive_year(self):
        prior = period("2024-01-01", "2024-12-31", "2025-02-15")
        for current in (period("2024-12-15", "2025-12-31", "2026-02-01"),
                        period("2025-01-15", "2025-12-31", "2026-02-01"),
                        period("2026-01-01", "2026-12-31", "2027-02-01")):
            with self.subTest(current=current):
                self.assertFalse(comparable_annual_periods(prior, current))

    def test_invalid_dates_and_missing_fields(self):
        prior = period("2024-01-01", "2024-12-31", "2025-02-15")
        for current in ({}, None, period("2025-01-01", "2025-02-30", "2026-02-01"),
                        period("2025-1-1", "2025-12-31", "2026-02-01")):
            self.assertFalse(comparable_annual_periods(prior, current))
        with self.assertRaises(ValueError):
            eligible_annual_period("2025-01-01", "2025-02-30", "2026-02-01")


if __name__ == "__main__":
    unittest.main()
