from decimal import Decimal

from veto_intelligence.experiment_balance_auditor import StratifiedAssignment, audit_experiment_balance
from veto_intelligence.stratified_experiment_scheduler import StratumTraffic, choose_stratified_assignment


def row(arm, regime="TREND", vol="HIGH", liq="DEEP", session="US", symbol="BTCUSDT"):
    return StratifiedAssignment(arm, symbol, regime, vol, liq, session)


def test_balanced_strata_pass():
    rows = [row("INCUMBENT") for _ in range(30)] + [row("CHALLENGER") for _ in range(30)]
    result = audit_experiment_balance(rows)
    assert result.decision == "BALANCED"


def test_hard_stratum_imbalance_pauses():
    rows = [row("INCUMBENT") for _ in range(50)] + [row("CHALLENGER") for _ in range(5)]
    result = audit_experiment_balance(rows)
    assert result.decision == "PAUSE"


def test_targeted_rebalance_prefers_underrepresented_challenger():
    rows = [row("INCUMBENT") for _ in range(20)] + [row("CHALLENGER") for _ in range(10)]
    balance = audit_experiment_balance(rows, hard_pause_gap=Decimal("0.50"))
    assert balance.decision == "REBALANCE"
    key = row("INCUMBENT").stratum
    decision = choose_stratified_assignment(
        family_id="f1",
        episode_id="e1",
        context_key="ctx",
        stratum_key=key,
        challenger_ids=["c1"],
        traffic=[StratumTraffic(key, 20, 10)],
        balance=balance,
        family_incumbent=90,
        family_challenger=10,
    )
    assert decision.arm == "CHALLENGER"
    assert decision.challenger_id == "c1"


def test_pause_never_assigns_challenger():
    rows = [row("INCUMBENT") for _ in range(50)] + [row("CHALLENGER") for _ in range(5)]
    balance = audit_experiment_balance(rows)
    key = row("INCUMBENT").stratum
    decision = choose_stratified_assignment(
        family_id="f2",
        episode_id="e2",
        context_key="ctx",
        stratum_key=key,
        challenger_ids=["c1", "c2"],
        traffic=[StratumTraffic(key, 50, 5)],
        balance=balance,
    )
    assert decision.arm == "INCUMBENT"


def test_rebalance_cannot_override_family_exploration_cap():
    rows = [row("INCUMBENT") for _ in range(20)] + [row("CHALLENGER") for _ in range(10)]
    balance = audit_experiment_balance(rows, hard_pause_gap=Decimal("0.50"))
    key = row("INCUMBENT").stratum
    decision = choose_stratified_assignment(
        family_id="f3",
        episode_id="e3",
        context_key="ctx",
        stratum_key=key,
        challenger_ids=["c1"],
        traffic=[StratumTraffic(key, 20, 10)],
        balance=balance,
        family_incumbent=80,
        family_challenger=20,
        family_challenger_cap=Decimal("0.20"),
    )
    assert decision.arm == "INCUMBENT"
    assert "cap" in decision.reason
