import unittest
from veto_research.research_lifecycle import checkpoint, ResearchCancelled


class ResearchLifecycleTests(unittest.TestCase):
    def test_progress_is_attempt_count_not_verified_coverage(self):
        events = []
        for phase, count in (("READING", 0), ("READING", 1), ("RECONCILING", 4), ("REPORT_READY", 4)):
            checkpoint(phase, count, 4, on_progress=events.append)
        self.assertEqual([e["attempted_sections"] for e in events], [0, 1, 4, 4])
        self.assertEqual([e["coverage_finalized"] for e in events], [False, False, False, True])
        self.assertTrue(all(e["total_sections"] == 4 for e in events))
        self.assertTrue(all(set(e) == {"phase", "attempted_sections", "total_sections", "coverage_finalized"} for e in events))

    def test_preexisting_cancellation_emits_no_progress(self):
        events = []
        with self.assertRaisesRegex(ResearchCancelled, "RESEARCH_CANCELLED"):
            checkpoint("READING", 0, 4, on_progress=events.append, should_cancel=lambda: True)
        self.assertEqual(events, [])

    def test_cancellation_from_callback_stops_at_boundary(self):
        events = []
        with self.assertRaises(ResearchCancelled):
            checkpoint("READING", 1, 4, on_progress=events.append, should_cancel=lambda: bool(events))
        self.assertEqual(len(events), 1)
        self.assertFalse(events[0]["coverage_finalized"])

    def test_optional_hooks_and_terminal_notification(self):
        checkpoint("READING", 0, 4)
        events = []
        checkpoint("REPORT_READY", 4, 4, on_progress=events.append, should_cancel=lambda: bool(events))
        self.assertEqual(events[0]["phase"], "REPORT_READY")

    def test_invalid_phase_and_counts_emit_no_progress(self):
        events = []
        for phase, attempted, total in (("UNKNOWN", 0, 4), ("READING", -1, 4), ("READING", 5, 4),
                                         ("READING", True, 4), ("READING", 0, True), ("READING", 0, 0),
                                         ("READING", 0, 5), ("READING", 0.0, 4)):
            with self.subTest(phase=phase, attempted=attempted, total=total), self.assertRaises(ValueError):
                checkpoint(phase, attempted, total, on_progress=events.append)
        self.assertEqual(events, [])

    def test_report_and_reconciliation_require_all_attempts(self):
        for phase in ("RECONCILING", "REPORT_READY"):
            with self.subTest(phase=phase), self.assertRaises(ValueError):
                checkpoint(phase, 3, 4, on_progress=lambda _: self.fail("premature progress"))

    def test_valid_partial_plan_and_terminal_boundary(self):
        events = []
        for phase, count in (("READING", 0), ("READING", 1), ("RECONCILING", 2), ("REPORT_READY", 2)):
            checkpoint(phase, count, 2, on_progress=events.append)
        self.assertEqual([e["coverage_finalized"] for e in events], [False, False, False, True])
