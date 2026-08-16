from veto_core.cross_asset_context_switch_guard import ContextSwitchEvidence, decide_context_switch


def test_switch_to_control_is_immediate():
    result = decide_context_switch(ContextSwitchEvidence("CANARY", "CONTROL", 0, 0.2))
    assert result.action == "SWITCH_TO_CONTROL"


def test_canary_requires_stable_context():
    result = decide_context_switch(ContextSwitchEvidence("CONTROL", "CANARY", 2, 0.95))
    assert result.action == "KEEP"


def test_canary_requires_confident_context():
    result = decide_context_switch(ContextSwitchEvidence("CONTROL", "CANARY", 4, 0.6))
    assert result.action == "KEEP"


def test_canary_switch_after_hysteresis_passes():
    result = decide_context_switch(ContextSwitchEvidence("CONTROL", "CANARY", 4, 0.9))
    assert result.action == "SWITCH_TO_CANARY"


def test_safety_degradation_forces_control():
    result = decide_context_switch(ContextSwitchEvidence("CANARY", "CANARY", 4, 0.95, safety_degraded=True))
    assert result.action == "SWITCH_TO_CONTROL"


def test_bad_provenance_blocks():
    result = decide_context_switch(ContextSwitchEvidence("CONTROL", "CANARY", 4, 0.95, provenance_ok=False))
    assert result.action == "BLOCK"
