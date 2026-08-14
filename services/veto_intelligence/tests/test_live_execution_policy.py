import pytest

from veto_intelligence.live_execution_policy import DEFAULT_LIVE_EXECUTION_POLICY


def test_paper_and_shadow_are_allowed():
    DEFAULT_LIVE_EXECUTION_POLICY.assert_stage_allowed("PAPER")
    DEFAULT_LIVE_EXECUTION_POLICY.assert_stage_allowed("SHADOW")


@pytest.mark.parametrize("stage", ["TINY_LIVE", "CONTROLLED_LIVE", "LIVE"])
def test_real_money_stages_fail_closed(stage):
    with pytest.raises(PermissionError):
        DEFAULT_LIVE_EXECUTION_POLICY.assert_stage_allowed(stage)
