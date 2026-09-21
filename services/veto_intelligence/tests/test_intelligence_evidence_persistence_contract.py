from pathlib import Path
import unittest


class IntelligenceEvidencePersistenceContractTests(unittest.TestCase):
    def test_evidence_conflict_uses_lineage_unique_key_and_returned_id(self):
        source = (
            Path(__file__).resolve().parents[1]
            / "veto_intelligence"
            / "intelligence_repository.py"
        ).read_text(encoding="utf-8")
        self.assertIn(
            "on conflict(mission_id,source,source_reference,observed_at,claim) do update set",
            source,
        )
        self.assertIn("known_at=least(veto.intelligence_evidence.known_at,excluded.known_at)", source)
        self.assertIn("values($1::uuid,$2::uuid,'SUPPORTS') on conflict do nothing", source)
        self.assertIn("values($1::uuid,$2::uuid,'CONTRADICTS') on conflict do nothing", source)
        self.assertGreaterEqual(source.count("evidence_id,\n                        hypothesis_id,"), 2)


if __name__ == "__main__":
    unittest.main()
