from datetime import datetime, timedelta, timezone

from services.veto_intelligence.veto_intelligence.operator_command_center import AccountSignal, classify_operator_item


def test_churn_risk_is_critical_today():
    item=classify_operator_item(AccountSignal("c1","Fund A","WATCH",40,renewal_state="CHURN_RISK",sla_state="HEALTHY"))
    assert item.queue=="CRITICAL_TODAY"
    assert item.priority>=95


def test_sla_breach_beats_expansion():
    item=classify_operator_item(AccountSignal("c2","Fund B","HEALTHY",50,renewal_state="EXPAND",sla_state="BREACH",expansion_candidates=("users",)))
    assert item.queue=="SLA_BREACH"
    assert item.priority>=90


def test_expansion_ready_requires_no_higher_risk():
    item=classify_operator_item(AccountSignal("c3","Fund C","HEALTHY",30,renewal_state="EXPAND",sla_state="HEALTHY",expansion_candidates=("accounts","api")))
    assert item.queue=="EXPANSION_READY"
    assert item.priority>=60


def test_due_renewal_beats_expansion():
    item=classify_operator_item(AccountSignal("c4","Fund D","HEALTHY",20,renewal_state="EXPAND",sla_state="HEALTHY",renewal_due_at=datetime.now(timezone.utc)-timedelta(days=1),expansion_candidates=("users",)))
    assert item.queue=="RENEWAL_DUE"


def test_monitor_stays_low_priority():
    item=classify_operator_item(AccountSignal("c5","Fund E","HEALTHY",20,renewal_state="HOLD",sla_state="HEALTHY"))
    assert item.queue=="MONITOR"
    assert item.priority<50
