import pytest

from veto_intelligence.external_provider_registry import load_external_provider_registry


def test_external_registry_is_safe_by_default(monkeypatch) -> None:
    for name in (
        "VETO_KRONOS_ENABLED",
        "VETO_FINGPT_ENABLED",
        "VETO_FINRL_ENABLED",
        "VETO_TRADING_AGENTS_ENABLED",
    ):
        monkeypatch.delenv(name, raising=False)
    rows = load_external_provider_registry()
    assert rows
    assert all(row.enabled is False for row in rows)
    assert all(row.grants_decision_authority is False for row in rows)
    assert all(row.grants_risk_authority is False for row in rows)
    assert all(row.grants_execution_authority is False for row in rows)


def test_provider_enablement_never_changes_authority(monkeypatch) -> None:
    monkeypatch.setenv("VETO_KRONOS_ENABLED", "true")
    kronos = next(row for row in load_external_provider_registry() if row.provider == "KRONOS")
    assert kronos.enabled is True
    assert kronos.grants_decision_authority is False
    assert kronos.grants_execution_authority is False
