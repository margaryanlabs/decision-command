from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.sec_multi_metric import analyze_aligned_annual_facts, NET, CASH, OPERATING

REVENUE = "Revenues"
CUTOFF = 1775001600000


def pair(a, b):
    return ({"start":"2024-01-01", "end":"2024-12-31", "filed":"2025-02-15",
             "form":"10-K", "accn":"0000000001-25-000001", "available_at_ms":1739750400000, "val":a},
            {"start":"2025-01-01", "end":"2025-12-31", "filed":"2026-02-15",
             "form":"10-K", "accn":"0000000001-26-000001", "available_at_ms":1771286400000, "val":b})


def facts():
    return {REVENUE:pair(100, 120), NET:pair(-10, 12), CASH:pair(20, 18)}


class MultiMetricTests(unittest.TestCase):
    def test_growth_profit_transition_and_cash_flow_divergence(self):
        r = analyze_aligned_annual_facts(facts(), REVENUE, CUTOFF)
        self.assertEqual(r["changes"][REVENUE]["annual_change_pct"], "20.0000")
        self.assertEqual(r["changes"][NET]["transition"], "NEGATIVE_TO_POSITIVE")
        self.assertEqual(r["changes"][NET]["absolute_change_usd"], "22")
        self.assertEqual(r["changes"][CASH]["direction"], "DECREASED")
        self.assertEqual(r["ratios"]["net_margin_pct"], {"prior_pct":"-10.0000", "current_pct":"10.0000", "change_pp":"20.0000"})
        self.assertEqual(r["ratios"]["operating_cash_flow_to_revenue_pct"]["change_pp"], "-5.0000")
        self.assertIsNone(r["earnings_quality_rating"])
        self.assertFalse(r["causal_attribution"])

    def test_optional_operating_margin_and_explicit_revenue_alias(self):
        f = facts()
        tag = "RevenueFromContractWithCustomerExcludingAssessedTax"
        f[tag] = f.pop(REVENUE)
        f[OPERATING] = pair(15, 24)
        r = analyze_aligned_annual_facts(f, tag, CUTOFF)
        self.assertTrue(r["operating_income_included"])
        self.assertEqual(r["ratios"]["operating_margin_pct"]["change_pp"], "5.0000")

    def test_zero_revenue_ratio_unknown_and_negative_revenue_denied(self):
        f = facts()
        f[REVENUE] = pair(0, 120)
        r = analyze_aligned_annual_facts(f, REVENUE, CUTOFF)
        self.assertIsNone(r["ratios"]["net_margin_pct"]["prior_pct"])
        self.assertIsNone(r["ratios"]["net_margin_pct"]["change_pp"])
        self.assertIsNone(r["changes"][REVENUE]["annual_change_pct"])
        f[REVENUE] = pair(100, -1)
        with self.assertRaisesRegex(ValueError, "negative revenue"):
            analyze_aligned_annual_facts(f, REVENUE, CUTOFF)

    def test_mixed_vintage_or_period_rejected(self):
        for k, v in (("accn", "0000000001-26-000002"), ("form", "10-K/A"),
                     ("filed", "2026-02-16"), ("start", "2025-01-02")):
            f = facts()
            f[NET][1][k] = v
            with self.subTest(k=k), self.assertRaisesRegex(ValueError, "vintage"):
                analyze_aligned_annual_facts(f, REVENUE, CUTOFF)

    def test_cutoff_and_metric_set(self):
        f = facts()
        with self.assertRaisesRegex(ValueError, "cutoff"):
            analyze_aligned_annual_facts(f, REVENUE, f[NET][1]["available_at_ms"]-1)
        for tag in (CASH, NET):
            f = facts()
            del f[tag]
            with self.assertRaisesRegex(ValueError, "metric set"):
                analyze_aligned_annual_facts(f, REVENUE, CUTOFF)
        f = facts()
        f["RevenueFromContractWithCustomerExcludingAssessedTax"] = pair(100, 120)
        with self.assertRaisesRegex(ValueError, "metric set"):
            analyze_aligned_annual_facts(f, REVENUE, CUTOFF)

    def test_invalid_numeric_fact_rejected(self):
        f = facts()
        f[CASH][0]["val"] = True
        with self.assertRaisesRegex(ValueError, "financial fact"):
            analyze_aligned_annual_facts(f, REVENUE, CUTOFF)

    def test_malformed_metric_shapes_and_missing_identity(self):
        for malformed in (None, [], "facts"):
            with self.assertRaises(ValueError):
                analyze_aligned_annual_facts(malformed, REVENUE, CUTOFF)
        for revenue in (None, [], {}):
            with self.assertRaises(ValueError):
                analyze_aligned_annual_facts(facts(), revenue, CUTOFF)
        for value in (None, [], [{}], [{}, None]):
            f = facts()
            f[CASH] = value
            with self.assertRaises(ValueError):
                analyze_aligned_annual_facts(f, REVENUE, CUTOFF)
        for key in ("start", "end", "filed", "accn", "form", "available_at_ms", "val"):
            f = facts()
            del f[CASH][1][key]
            with self.subTest(key=key), self.assertRaises(ValueError):
                analyze_aligned_annual_facts(f, REVENUE, CUTOFF)

    def test_pre_filing_availability_rejected_even_when_all_metrics_agree(self):
        f = facts()
        for pair in f.values():
            pair[1]["available_at_ms"] = 1
        with self.assertRaisesRegex(ValueError, "precedes filing"):
            analyze_aligned_annual_facts(f, REVENUE, CUTOFF)
