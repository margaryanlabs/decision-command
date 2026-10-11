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


    def test_only_observation_windows_already_due_are_eligible(self):
        source = (
            Path(__file__).resolve().parents[1]
            / "veto_intelligence"
            / "intelligence_outcome_runner.py"
        ).read_text(encoding="utf-8")
        self.assertIn("('7d', interval '7 days')", source)
        self.assertIn("a.generated_at + h.due_after <= $1::timestamptz", source)
        self.assertIn("not exists (", source)
        self.assertIn("o.assessment_id=a.assessment_id and o.horizon=h.horizon", source)
        self.assertIn("order by a.generated_at", source)

if __name__ == "__main__":
    unittest.main()
