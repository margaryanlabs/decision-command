import unittest
from native_release_audit import audit_registry
from test_native_release_audit import fixture


class MatrixBoundaryTests(unittest.TestCase):
    def test_second_matrix_after_intervening_heading_is_rejected(self):
        raw = fixture() + '\n## Notes\nNotes\n## Acceptance matrix from the master plan\n| 1 | Duplicate | VERIFIED |'
        with self.assertRaises(ValueError):
            audit_registry(raw)

    def test_requirement_after_matrix_is_rejected(self):
        raw = fixture() + '\n## Appendix\n| AI-NATIVE-001 | Duplicate | VERIFIED |'
        with self.assertRaises(ValueError):
            audit_registry(raw)

    def test_unrelated_numeric_table_after_matrix_does_not_change_counts(self):
        raw = fixture() + '\n## Appendix\n| 1 | Reference | unrelated |'
        self.assertEqual(audit_registry(raw), audit_registry(fixture()))
