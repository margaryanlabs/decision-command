from decimal import Decimal

from veto_intelligence.cross_asset_resilience_redesign_gate import ResilienceActionValidation, gate_resilience_redesign
from veto_intelligence.cross_asset_resilience_redesign_planner import ResilienceCandidate, plan_resilience_redesign


def plan():
    return plan_resilience_redesign([
        ResilienceCandidate("provider-b", "ADD_PROVIDER", "root", Decimal("0.15"), Decimal("0.22"), Decimal("0.01"), Decimal("0.02"), Decimal("0.95"), True),
        ResilienceCandidate("alt-path", "ADD_ALTERNATE_PATH", "root", Decimal("0.12"), Decimal("0.18"), Decimal("0.01"), Decimal("0.02"), Decimal("0.90"), True),
    ], target_risk_weight_loss_reduction=Decimal("0.30"))


def test_missing_validation_keeps_research_only():
    d = gate_resilience_redesign(plan(), [], upstream_size_multiplier=Decimal("0.10"))
    assert d.decision == "RESEARCH_ONLY"
    assert d.size_multiplier == Decimal("0.02")


def test_failed_action_blocks_redesign():
    d = gate_resilience_redesign(plan(), [ResilienceActionValidation("provider-b", "FAILED", Decimal("0.95"), 4, True, True)], upstream_size_multiplier=Decimal("0.10"))
    assert d.decision == "BLOCK"
    assert d.size_multiplier == 0


def test_thin_validated_action_is_still_pending():
    vals = [
        ResilienceActionValidation("provider-b", "VALIDATED", Decimal("0.85"), 4, True, True),
        ResilienceActionValidation("alt-path", "VALIDATED", Decimal("0.95"), 4, True, True),
    ]
    d = gate_resilience_redesign(plan(), vals, upstream_size_multiplier=Decimal("0.10"))
    assert d.decision == "RESEARCH_ONLY"
    assert "provider-b" in d.pending_action_ids


def test_all_validated_only_allows_restress_not_capital():
    vals = [
        ResilienceActionValidation("provider-b", "VALIDATED", Decimal("0.95"), 4, True, True),
        ResilienceActionValidation("alt-path", "VALIDATED", Decimal("0.95"), 4, True, True),
    ]
    d = gate_resilience_redesign(plan(), vals, upstream_size_multiplier=Decimal("0.10"))
    assert d.decision == "READY_FOR_RESTRESS"
    assert d.size_multiplier == 0
