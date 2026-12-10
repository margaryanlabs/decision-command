import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.sec_vintage import select_annual_vintages


def row(**changes):
    return {**{'start': '2025-01-01', 'end': '2025-12-31',
               'filed': '2026-02-15', 'accn': '0000000001-26-000001',
               'val': 120, 'form': '10-K'}, **changes}


class VintageTests(unittest.TestCase):
    def test_latest_eligible_amendment_and_order_independence(self):
        first = row()
        amendment = row(filed='2026-04-01', accn='0000000001-26-000002',
                        val=110, form='10-K/A')
        for rows in ([first, amendment], [amendment, first]):
            self.assertEqual(select_annual_vintages({2025: rows})[2025], amendment)
        self.assertEqual(select_annual_vintages({2025: [first]})[2025], first)

    def test_changed_boundaries_rejected_even_on_later_filing(self):
        for amendment in (row(start='2025-01-02', filed='2026-04-01',
                              accn='0000000001-26-000002'),
                          row(end='2025-12-30', filed='2026-04-01',
                              accn='0000000001-26-000002')):
            with self.assertRaisesRegex(ValueError, 'annual periods'):
                select_annual_vintages({2025: [row(), amendment]})

    def test_conflicting_accession_metadata(self):
        for amendment in (row(filed='2026-04-01'), row(form='10-K/A')):
            with self.assertRaisesRegex(ValueError, 'accession metadata'):
                select_annual_vintages({2025: [row(), amendment]})

    def test_same_date_ambiguity_and_identical_duplicates(self):
        first = row()
        self.assertEqual(select_annual_vintages({2025: [first, dict(first)]})[2025], first)
        for other in (row(val=121), row(accn='0000000001-26-000002')):
            with self.assertRaisesRegex(ValueError, 'vintage'):
                select_annual_vintages({2025: [first, other]})
