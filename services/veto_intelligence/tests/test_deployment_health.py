import unittest

from veto_intelligence.health_server import HealthState


class DeploymentHealthTests(unittest.TestCase):
    def test_deployment_and_market_readiness_remain_independent(self):
        state = HealthState()
        self.assertFalse(state.ready)
        self.assertFalse(state.deployment_ready)
        state.mark_initialized()
        self.assertTrue(state.deployment_ready)
        self.assertFalse(state.ready)
        state.mark_ready("fresh evidence")
        self.assertTrue(state.ready)
        state.mark_not_ready("market evidence unavailable")
        self.assertTrue(state.deployment_ready)
        self.assertFalse(state.ready)
        state.mark_stopping()
        self.assertFalse(state.deployment_ready)
        self.assertFalse(state.ready)

    def test_uninitialized_worker_never_passes_deployment(self):
        state = HealthState()
        state.mark_not_ready("database connection unavailable")
        self.assertFalse(state.deployment_ready)
        self.assertFalse(state.ready)


if __name__ == "__main__":
    unittest.main()
