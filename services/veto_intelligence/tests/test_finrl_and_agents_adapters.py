from veto_intelligence.adversarial_council import CouncilRole
from veto_intelligence.finrl_adapter import FinRLShadowSignal, normalize_finrl_shadow_signal
from veto_intelligence.trading_agents_adapter import normalize_agent_opinion


def test_finrl_is_shadow_only() -> None:
    row = normalize_finrl_shadow_signal(
        FinRLShadowSignal("policy-v1", 0.4, 66.0, "15m", "finrl:1")
    )
    assert row.provider == "FINRL_POLICY"
    assert row.metadata["evidence_class"] == "SHADOW_RESEARCH_ONLY"
    assert row.metadata["grants_execution_authority"] is False


def test_trading_agents_opinion_maps_to_council_role() -> None:
    row = normalize_agent_opinion({
        "role": "contrarian",
        "direction_score": -0.3,
        "confidence": 70,
        "recommends_block": False,
        "reason_codes": ["CONSENSUS_TOO_CROWDED"],
        "evidence_references": ["e:1"],
        "model_version": "trading-agents-v1",
    })
    assert row.role is CouncilRole.CONTRARIAN
    assert row.reason_codes == ("CONSENSUS_TOO_CROWDED",)
