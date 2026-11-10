from __future__ import annotations

import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from veto_intelligence.research_trial_protocol import (
    ForwardPair, PreparedTrial, prepare_trial_manifest, review_forward_trial,
)

UTC = timezone.utc
START = datetime(2026, 12, 1, tzinfo=UTC)


def trial() -> PreparedTrial:
    return PreparedTrial(
        trial_id="veto-vp01-forward-001",
        strategy_version="vp01-frozen-v1",
        benchmark_version="dca-frozen-v1",
        venue="Hyperliquid",
        instrument="BTC-PERP",
        prepared_at=START - timedelta(days=1),
        starts_at=START,
        ends_at=START + timedelta(hours=1),
        observation_interval_seconds=60,
        fee_assumption_bps=10.0,
        slippage_assumption_bps=5.0,
        minimum_samples=30,
    )


def pairs() -> list[ForwardPair]:
    return [
        ForwardPair(
            observed_at=START + timedelta(minutes=i + 1),
            strategy_net_bps=2.0,
            benchmark_net_bps=1.0,
            source_fingerprint=f"ledger-receipt-{i:04d}",
        )
        for i in range(60)
    ]


class TrialProtocolTest(unittest.TestCase):
    def test_manifest_is_repeatable_but_not_attestation(self):
        spec = trial()
        a = prepare_trial_manifest(spec)
        self.assertEqual(a, prepare_trial_manifest(spec))
        self.assertEqual(a["planned_observation_slots"], 60)
        self.assertEqual(a["status"], "PREPARED_NOT_EXTERNALLY_ATTESTED")
        self.assertFalse(a["real_execution_enabled"])

    def test_rejects_backdated_or_invalid_trial(self):
        with self.assertRaises(ValueError):
            prepare_trial_manifest(replace(trial(), prepared_at=START))
        with self.assertRaises(ValueError):
            prepare_trial_manifest(replace(trial(), observation_interval_seconds=37))
        with self.assertRaises(ValueError):
            prepare_trial_manifest(replace(trial(), minimum_samples=61))

    def test_complete_future_pairs_remain_descriptive_not_authorized(self):
        spec = trial()
        digest = prepare_trial_manifest(spec)["local_digest"]
        result = review_forward_trial(
            spec, pairs(), now=START + timedelta(hours=2), expected_digest=digest,
        )
        self.assertEqual(result["state"], "DESCRIPTIVE_FORWARD_ONLY")
        self.assertAlmostEqual(result["mean_relative_net_bps"], 1.0)
        self.assertEqual(result["observations"], 60)
        self.assertFalse(result["eligible_for_live"])
        self.assertFalse(result["independent_proof"])
        self.assertFalse(result["promotion_authorized"])
        self.assertFalse(result["persistence_verified"])

    def test_missing_duplicate_early_and_modified_evidence_fail_closed(self):
        spec = trial()
        digest = prepare_trial_manifest(spec)["local_digest"]
        def run(records, **kwargs):
            return review_forward_trial(spec, records, expected_digest=digest,
                now=kwargs.get("now", START + timedelta(hours=2)))
        self.assertEqual(run(pairs()[:-1])["reason"], "MISSING_OR_EXCESS_OBSERVATIONS")
        altered = pairs()
        altered[10] = altered[9]
        self.assertEqual(run(altered)["reason"], "TIME_GAP_DUPLICATE_OR_REORDER")
        self.assertEqual(run(pairs(), now=START + timedelta(minutes=30))["state"], "PENDING")
        self.assertEqual(review_forward_trial(spec, pairs(),
            now=START+timedelta(hours=2), expected_digest="different")["state"], "WITHHELD")
        missing_source = pairs()
        missing_source[0] = replace(missing_source[0], source_fingerprint="")
        self.assertEqual(run(missing_source)["reason"], "SOURCE_FINGERPRINT_MISSING")


if __name__ == "__main__":
    unittest.main()
