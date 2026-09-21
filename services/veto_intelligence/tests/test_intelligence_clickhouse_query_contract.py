from pathlib import Path
import unittest


class IntelligenceClickHouseQueryContractTests(unittest.TestCase):
    def test_source_feature_value_is_qualified_in_where(self):
        source = (
            Path(__file__).resolve().parents[1]
            / "veto_intelligence"
            / "intelligence_clickhouse.py"
        ).read_text(encoding="utf-8")
        self.assertIn("from versioned_feature_values as vf", source)
        self.assertIn("and vf.feature_value is not null", source)
        self.assertIn("argMax(vf.feature_value, vf.observed_at) as feature_value", source)


if __name__ == "__main__":
    unittest.main()
