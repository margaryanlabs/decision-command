import unittest

from veto_intelligence.engine import MarketSafetyEngine
from veto_intelligence.model_specs import TacticalSpec
from veto_intelligence.shadow_enrollment import _spec_from_row


class ShadowEnrollmentTests(unittest.TestCase):
    def test_snapshot_builds_only_explicit_shadow_spec(self):
        row={
            "shadow_version":"shadow-tactical-v0.1-test",
            "params_snapshot":{
                "safety_weight":.55,"flow_weight":.25,"continuation_weight":.20,
                "bias_ofi":.5,"bias_micro":.2,"bias_depth":.2,"bias_liquidation":.1,
            },
        }
        spec=_spec_from_row(row)
        self.assertTrue(spec.version.startswith("shadow-"))
        self.assertAlmostEqual(spec.safety_weight,.55)

    def test_snapshot_rejects_missing_params(self):
        with self.assertRaises(ValueError):
            _spec_from_row({"shadow_version":"shadow-x","params_snapshot":{"safety_weight":.5}})

    def test_engine_rejects_research_candidate_as_dynamic_model(self):
        engine=object.__new__(MarketSafetyEngine)
        engine.enrolled_shadow_specs=()
        research=TacticalSpec("research-x",.5,.3,.2,.5,.2,.2,.1,{})
        with self.assertRaises(ValueError):
            MarketSafetyEngine.set_enrolled_shadow_specs(engine,[research])

    def test_engine_accepts_shadow_snapshot(self):
        engine=object.__new__(MarketSafetyEngine)
        engine.enrolled_shadow_specs=()
        shadow=TacticalSpec("shadow-x",.5,.3,.2,.5,.2,.2,.1,{})
        MarketSafetyEngine.set_enrolled_shadow_specs(engine,[shadow])
        self.assertEqual(engine.enrolled_shadow_specs[0].version,"shadow-x")


if __name__ == "__main__":
    unittest.main()
