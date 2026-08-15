from decimal import Decimal

from veto_intelligence.cross_asset_knowledge_criticality import KnowledgeCriticalityAssessment
from veto_intelligence.cross_asset_knowledge_criticality_gate import (
    KnowledgeMonitoringObservation,
    evaluate_critical_knowledge_monitoring,
)


def crit(state="SYSTEMIC", drift="0.05", age=6, windows=6):
    return KnowledgeCriticalityAssessment(
        "h", "CTX", state, 1, 5, 3, Decimal("0.6"), Decimal("0.9"), Decimal(drift), age, windows, "x"
    )


def test_systemic_stale_knowledge_blocks():
    d = evaluate_critical_knowledge_monitoring(crit(), KnowledgeMonitoringObservation("h", Decimal("7"), Decimal("0.01"), 6, Decimal("0.95")))
    assert d.state == "STALE"
    assert d.size_multiplier == 0


def test_systemic_drift_blocks():
    d = evaluate_critical_knowledge_monitoring(crit(), KnowledgeMonitoringObservation("h", Decimal("2"), Decimal("0.06"), 6, Decimal("0.95")))
    assert d.state == "CRITICAL_DRIFT"
    assert d.size_multiplier == 0


def test_systemic_low_confidence_only_tiny_watch():
    d = evaluate_critical_knowledge_monitoring(crit(), KnowledgeMonitoringObservation("h", Decimal("2"), Decimal("0.01"), 6, Decimal("0.90")))
    assert d.state == "WATCH"
    assert d.size_multiplier == Decimal("0.05")


def test_low_criticality_can_use_looser_floor():
    c = crit(state="LOW", drift="0.25", age=72, windows=3)
    d = evaluate_critical_knowledge_monitoring(c, KnowledgeMonitoringObservation("h", Decimal("24"), Decimal("0.10"), 3, Decimal("0.70")))
    assert d.state == "FRESH"


def test_missing_windows_fail_closed():
    d = evaluate_critical_knowledge_monitoring(crit(), KnowledgeMonitoringObservation("h", Decimal("1"), Decimal("0.01"), 2, Decimal("0.99")))
    assert d.state == "INSUFFICIENT"
    assert d.size_multiplier == 0
