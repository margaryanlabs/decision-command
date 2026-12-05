import unittest
from native_release_audit import audit_registry


def fixture():
    return "\n".join([*(f"| AI-NATIVE-{i:03d} | Requirement {i} | PARTIAL | Pending |" for i in range(1, 81)),
                      "## Acceptance matrix from the master plan",
                      *(f"| {i} | Scenario {i} | NOT RUN |" for i in range(1, 61))])


class RegistryAuditTests(unittest.TestCase):
    def test_open_counts(self):
        result = audit_registry(fixture())
        self.assertEqual(result["requirements"], {"PARTIAL": 80})
        self.assertEqual(result["acceptance"], {"NOT RUN": 60})
        self.assertEqual(len(result["open_requirement_ids"]), 80)
        self.assertEqual(len(result["open_acceptance_ids"]), 60)
        self.assertFalse(result["release_authorized"])

    def test_missing_and_duplicate_rows(self):
        raw = fixture()
        for invalid in (raw.replace("| AI-NATIVE-001 | Requirement 1 | PARTIAL | Pending |\n", ""),
                        raw.replace("AI-NATIVE-002", "AI-NATIVE-001"),
                        raw.rsplit("\n", 1)[0], raw + "\n| 1 | Duplicate | VERIFIED |"):
            with self.assertRaises(ValueError):
                audit_registry(invalid)

    def test_unknown_status_rejected(self):
        with self.assertRaises(ValueError):
            audit_registry(fixture().replace("PARTIAL", "DONE", 1))

    def test_recorded_verified_is_not_authorization(self):
        result = audit_registry(fixture().replace("PARTIAL", "VERIFIED").replace("NOT RUN", "VERIFIED"))
        self.assertTrue(result["all_recorded_verified"])
        self.assertFalse(result["release_authorized"])


if __name__ == "__main__":
    unittest.main()
