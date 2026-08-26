from veto_intelligence.chatgpt_autopsy import classify_autopsy


def test_true_approval_is_good_decision_good_outcome():
    assert classify_autopsy(decision="ENTER", counterfactual="TRUE_APPROVAL") == "GOOD_DECISION_GOOD_OUTCOME"


def test_false_approval_is_bad_decision_bad_outcome():
    assert classify_autopsy(decision="ENTER", counterfactual="FALSE_APPROVAL") == "BAD_DECISION_BAD_OUTCOME"


def test_true_veto_rewards_correctly_blocked_trade():
    assert classify_autopsy(decision="VETO", counterfactual="TRUE_VETO") == "GOOD_BLOCKED_DECISION"


def test_false_veto_identifies_missed_opportunity():
    assert classify_autopsy(decision="WAIT", counterfactual="FALSE_VETO") == "MISSED_OPPORTUNITY_OR_OVERCAUTIOUS_VETO"


def test_indeterminate_stays_indeterminate():
    assert classify_autopsy(decision="WAIT", counterfactual="INDETERMINATE") == "INDETERMINATE"
