import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.pipeline_incidents import (
    PipelineIncidentTracker, classify_asset_health, _runtime_event_args,
)


NOW = datetime(2026, 10, 15, 0, 0, tzinfo=timezone.utc)


def health(stage, *, age=2, projection_age=1, status="LIVE"):
    return {
        "dataset": stage,
        "status": status,
        "observed_at": NOW - timedelta(seconds=age),
        "updated_at": NOW - timedelta(seconds=projection_age),
        "stale_after_seconds": 30,
    }


def complete():
    return {stage: health(stage) for stage in ("orderbook", "features", "market", "decision")}


class PipelineIncidentTests(unittest.TestCase):
    def test_four_confirmed_stages_are_current(self):
        self.assertEqual(classify_asset_health(complete(), NOW), "CURRENT")

    def test_source_fresh_but_scoring_lag_is_distinct(self):
        observations = complete()
        observations["features"] = health("features", age=40, status="DEGRADED")
        self.assertEqual(classify_asset_health(observations, NOW), "SCORING_NOT_CURRENT")

    def test_missing_stage_with_healthy_projection_is_not_hidden(self):
        observations = complete()
        del observations["market"]
        self.assertEqual(classify_asset_health(observations, NOW), "MARKET_STATE_NOT_CURRENT")

    def test_stale_projection_is_unknown_not_a_confirmed_recovery(self):
        observations = complete()
        observations["orderbook"] = health("orderbook", projection_age=19)
        self.assertIsNone(classify_asset_health(observations, NOW))
        self.assertIsNone(classify_asset_health({}, NOW))

    def test_failing_pipeline_requires_sustained_60_seconds(self):
        tracker = PipelineIncidentTracker()
        stage = "SCORING_NOT_CURRENT"
        self.assertEqual(tracker.observe("LINK", stage, NOW), [])
        self.assertEqual(tracker.observe("LINK", stage, NOW + timedelta(seconds=59)), [])
        events = tracker.observe("LINK", stage, NOW + timedelta(seconds=60))
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].event_type, "PIPELINE_INTERRUPTED")
        self.assertEqual(events[0].severity, "WARN")
        self.assertEqual(tracker.observe("LINK", stage, NOW + timedelta(seconds=120)), [])
        args = _runtime_event_args("worker", events[0])
        self.assertIn("SCORING_NOT_CURRENT", args[5])
        self.assertNotIn("api_key", args[6])

    def test_recovery_requires_30_seconds_and_no_duplicate(self):
        tracker = PipelineIncidentTracker(confirmed={"AVAX": "SOURCE_CHECKPOINT_NOT_CURRENT"})
        self.assertEqual(tracker.observe("AVAX", "CURRENT", NOW), [])
        self.assertEqual(tracker.observe("AVAX", "CURRENT", NOW + timedelta(seconds=29)), [])
        events = tracker.observe("AVAX", "CURRENT", NOW + timedelta(seconds=30))
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].event_type, "PIPELINE_RECOVERED")
        self.assertEqual(events[0].severity, "INFO")
        self.assertEqual(tracker.observe("AVAX", "CURRENT", NOW + timedelta(seconds=61)), [])

    def test_unknown_resets_candidate_without_false_recovery(self):
        tracker = PipelineIncidentTracker(confirmed={"XRP": "SCORING_NOT_CURRENT"})
        self.assertEqual(tracker.observe("XRP", "CURRENT", NOW), [])
        self.assertEqual(tracker.observe("XRP", None, NOW + timedelta(seconds=20)), [])
        self.assertEqual(tracker.observe("XRP", "CURRENT", NOW + timedelta(seconds=30)), [])
        self.assertEqual(tracker.observe("XRP", "CURRENT", NOW + timedelta(seconds=59)), [])
        self.assertEqual(len(tracker.observe("XRP", "CURRENT", NOW + timedelta(seconds=61))), 1)

    def test_stage_transition_does_not_claim_total_recovery(self):
        tracker = PipelineIncidentTracker(confirmed={"BTC": "SCORING_NOT_CURRENT"})
        self.assertEqual(tracker.observe("BTC", "DECISION_NOT_CURRENT", NOW), [])
        transition = tracker.observe("BTC", "DECISION_NOT_CURRENT", NOW + timedelta(seconds=61))[0]
        self.assertEqual(transition.event_type, "PIPELINE_STAGE_CHANGED")
        self.assertEqual(transition.severity, "WARN")
        self.assertEqual(transition.previous_stage, "SCORING_NOT_CURRENT")

    def test_copy_isolated_until_persistent_writes_succeed(self):
        tracker = PipelineIncidentTracker()
        clone = tracker.copy()
        clone.observe("SOL", "MARKET_STATE_NOT_CURRENT", NOW)
        clone.observe("SOL", "MARKET_STATE_NOT_CURRENT", NOW + timedelta(seconds=61))
        self.assertEqual(tracker.confirmed, {})
        self.assertEqual(clone.confirmed["SOL"], "MARKET_STATE_NOT_CURRENT")


if __name__ == "__main__":
    unittest.main()
