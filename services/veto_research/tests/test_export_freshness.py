import unittest
from test_export_boundary import fixture, NOW
from veto_research.export_boundary import digest, verify_handoff


def near_expiry():
    result = fixture()
    payload = result['native']['payload']
    payload['as_of_ms'] = NOW + 7200000 - 1000
    result['native']['payload_hash'] = digest(payload)
    plan = result['external_plan']
    plan['payload_hash'] = result['native']['payload_hash']
    plan['expires_ms'] = payload['as_of_ms'] + 60000
    result['plan_hash'] = digest(plan)
    return result


class HandoffFreshnessTests(unittest.TestCase):
    def test_fresh_until_exclusive_observation_boundary(self):
        self.assertIsNotNone(verify_handoff(near_expiry(), NOW + 7200000 - 1, 1000))

    def test_unexpired_plan_cannot_export_stale_observation(self):
        for now in (NOW + 7200000, NOW + 7200000 + 1):
            with self.subTest(now=now):
                self.assertIsNone(verify_handoff(near_expiry(), now, 1000))
