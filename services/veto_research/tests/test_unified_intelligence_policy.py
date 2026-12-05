import unittest
from dataclasses import replace
from itertools import product
from veto_research.unified_intelligence_policy import (
    Mode, Depth, Coverage, DataScope, Route, Policy, plan,
)

class UnifiedIntelligencePolicyTests(unittest.TestCase):
    def setUp(self):
        self.policy = Policy(frozenset(Mode), frozenset(Depth), True)

    def route(self, **overrides):
        args = dict(mode=Mode.CORE, depth=Depth.AUTO, coverage=Coverage.COMPLETE,
                    scope=DataScope.PUBLIC, public_export_approved=True, policy=self.policy)
        args.update(overrides)
        return plan(**args)

    def test_native_first(self):
        for scope, approved, enabled in product(DataScope, (True, False), (True, False)):
            self.assertEqual(self.route(scope=scope, public_export_approved=approved,
                policy=replace(self.policy, external_enabled=enabled)).route, Route.NATIVE)

    def test_auto_resolution(self):
        expected = [Depth.INSTANT, Depth.MEDIUM, Depth.HIGH, Depth.EXTRA_HIGH]
        for mode, depth in zip(Mode, expected):
            self.assertEqual(self.route(mode=mode).depth, depth)

    def test_default_deny_and_entitlements(self):
        self.assertEqual(self.route(policy=Policy()).route, Route.DENIED)
        self.assertEqual(self.route(depth=Depth.MAX, policy=replace(
            self.policy, allowed_depths=frozenset({Depth.MEDIUM}))).route, Route.DENIED)
        self.assertEqual(self.route(mode=Mode.SIGMA, policy=replace(
            self.policy, allowed_modes=frozenset({Mode.CORE}))).route, Route.DENIED)

    def test_no_private_or_unknown_export(self):
        for coverage, scope in product((Coverage.PARTIAL, Coverage.GAP),
                                       (DataScope.PRIVATE, DataScope.UNKNOWN)):
            self.assertEqual(self.route(coverage=coverage, scope=scope).route, Route.LIMITED)

    def test_unavailable_source(self):
        self.assertEqual(self.route(coverage=Coverage.UNAVAILABLE).route, Route.LIMITED)

    def test_external_activation_and_consent(self):
        for coverage in (Coverage.PARTIAL, Coverage.GAP):
            self.assertEqual(self.route(coverage=coverage, public_export_approved=False).route, Route.LIMITED)
            self.assertEqual(self.route(coverage=coverage, policy=replace(
                self.policy, external_enabled=False)).route, Route.LIMITED)

    def test_candidates_never_grant_execution(self):
        for coverage, expected in ((Coverage.PARTIAL, Route.HYBRID_CANDIDATE),
                                    (Coverage.GAP, Route.EXTERNAL_CANDIDATE)):
            result = self.route(coverage=coverage)
            self.assertEqual(result.route, expected)
            self.assertFalse(result.provider_execution_authorized)
            self.assertFalse(result.budget_reserved)

    def test_malformed_inputs_fail_closed(self):
        for args in (dict(mode="core"), dict(depth="auto"), dict(scope="public"),
                     dict(coverage="complete"), dict(public_export_approved=1),
                     dict(policy=replace(self.policy, external_enabled="true")),
                     dict(policy=replace(self.policy, allowed_modes=frozenset({"core"})))):
            self.assertEqual(self.route(**args).route, Route.DENIED)

if __name__ == "__main__":
    unittest.main()
