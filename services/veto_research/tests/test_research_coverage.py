import unittest

from veto_research.research_coverage import macro_coverage_line

SOURCES = ("bls_cpi", "ecb_fx", "treasury_yields")
LABELS = {"bls_cpi": ("ИПЦ США", "US CPI-U"),
          "ecb_fx": ("Курс ЕЦБ", "ECB FX"),
          "treasury_yields": ("Доходность США", "US Treasury")}


class CoverageTests(unittest.TestCase):
    def test_partial_observed_macro_is_not_full_coverage(self):
        payload = {"state": "OBSERVED", "facts": {"bls_cpi": {"receipt": "fixture"}},
                   "missing": {"ecb_fx": "STALE"}}
        self.assertEqual(macro_coverage_line(payload, SOURCES, LABELS, False),
                         "Core macro source coverage: 1/3. No verified data: ECB FX, US Treasury.")
        self.assertEqual(macro_coverage_line(payload, SOURCES, LABELS, True),
                         "Покрытие основных макроисточников: 1/3. Нет подтверждённых данных: Курс ЕЦБ, Доходность США.")

    def test_full_core_coverage_excludes_optional_sec(self):
        payload = {"state": "OBSERVED", "facts": {source: {"receipt": "fixture"} for source in (*SOURCES, "sec_edgar")}}
        self.assertEqual(macro_coverage_line(payload, SOURCES, LABELS, False),
                         "Core macro source coverage: 3/3.")

    def test_unavailable_or_historical_never_counts_as_current(self):
        for state in ("UNAVAILABLE", "HISTORICAL_STALE", "NOT_CONFIGURED"):
            with self.subTest(state=state):
                self.assertEqual(macro_coverage_line({"state": state, "facts": {"bls_cpi": {"receipt": "fixture"}}}, SOURCES, LABELS, False),
                                 "Core macro source coverage: 0/3. No verified data: US CPI-U, ECB FX, US Treasury.")


if __name__ == "__main__":
    unittest.main()
