from decimal import Decimal

import pytest

from veto_intelligence.offline_policy_optimizer import PolicyCandidate, PolicyEvaluation
from veto_intelligence.policy_promotion import assert_shadow_only_environment, decide_shadow_policy_role


def _evaluation(action="ALLOW", eval_mean="2", stability="0.8"):
    c=PolicyCandidate("candidate",Decimal("0.75"),Decimal("1"),Decimal("1"),Decimal("1"))
    return PolicyEvaluation(c,300,100,Decimal("3"),Decimal(eval_mean),Decimal("0.58"),Decimal("-80"),Decimal(stability),action,"test")


def test_new_candidate_is_challenger_before_repeated_windows():
    out=decide_shadow_policy_role(_evaluation(),independent_windows=1)
    assert out.role == "CHALLENGER"
    assert out.allocation_cap <= Decimal("0.10")


def test_stable_candidate_can_be_shadow_champion_after_repeated_holdouts():
    out=decide_shadow_policy_role(_evaluation(),independent_windows=3,incumbent_eval_mean_bps=Decimal("1"))
    assert out.role == "CHAMPION"


def test_failed_candidate_is_rejected():
    out=decide_shadow_policy_role(_evaluation(action="NO_TRADE",eval_mean="-1"),independent_windows=5)
    assert out.role == "REJECTED"


def test_policy_promotion_is_shadow_only():
    assert_shadow_only_environment("SHADOW")
    with pytest.raises(PermissionError):
        assert_shadow_only_environment("LIVE")
