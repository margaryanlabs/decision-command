from pathlib import Path
import unittest


class IntelligenceOutcomeSqlContractTests(unittest.TestCase):
    def test_due_assessment_cutoff_is_explicit_timestamptz(self):
        source = (
            Path(__file__).resolve().parents[1]
            / "veto_intelligence"
            / "intelligence_outcome_runner.py"
        ).read_text(encoding="utf-8")
        self.assertIn(
            "a.generated_at <= $1::timestamptz - interval '1 hour'",
            source,
        )


if __name__ == "__main__":
    unittest.main()
