from veto_core.cross_asset_context_scoped_rollout import (
    ContextRolloutSlice,
    build_context_rollout_map,
    decide_context_rollout,
)


def test_portable_context_uses_canary_without_raising_upstream_cap():
    result = decide_context_rollout(
        ContextRolloutSlice("NORMAL|NORMAL_VOL|DEEP|ASIA", "PORTABLE", 1.2, evidence_windows=5),
        upstream_multiplier=0.04,
    )
    assert result.action == "USE_CANARY"
    assert result.allocation_multiplier == 0.04


def test_critical_negative_context_falls_back_to_control():
    result = decide_context_rollout(
        ContextRolloutSlice("FOMC|HIGH_VOL|THIN|US", "NON_PORTABLE", -0.3, critical=True, evidence_windows=8),
        upstream_multiplier=0.05,
    )
    assert result.action == "USE_CONTROL"
    assert result.allocation_multiplier == 0.0


def test_thin_context_never_uses_canary():
    result = decide_context_rollout(
        ContextRolloutSlice("CPI|HIGH_VOL|THIN|US", "PORTABLE", 1.0, evidence_windows=1),
        upstream_multiplier=0.05,
    )
    assert result.action == "USE_CONTROL"


def test_bad_provenance_blocks_context():
    result = decide_context_rollout(
        ContextRolloutSlice("NORMAL|LOW_VOL|DEEP|EU", "PORTABLE", 1.0, evidence_windows=5, provenance_ok=False),
        upstream_multiplier=0.05,
    )
    assert result.action == "BLOCK"
    assert result.allocation_multiplier == 0.0


def test_duplicate_context_policy_fails_closed():
    rows = [
        ContextRolloutSlice("NORMAL|NORMAL_VOL|DEEP|ASIA", "PORTABLE", 1.1, evidence_windows=4),
        ContextRolloutSlice("NORMAL|NORMAL_VOL|DEEP|ASIA", "PORTABLE", 1.2, evidence_windows=5),
    ]
    result = build_context_rollout_map(rows, upstream_multiplier=0.05)
    assert result["NORMAL|NORMAL_VOL|DEEP|ASIA"].action == "BLOCK"
