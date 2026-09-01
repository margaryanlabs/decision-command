import pytest

from veto_intelligence.external_provider_registry import load_external_provider_registry


def test_external_registry_is_safe_by_default(monkeypatch) -> None:
    for name in (
        "VETO_KRONOS_ENABLED",
        "VETO_FINGPT_ENABLED",
        "VETO_FINRL_ENABLED",
        "VETO_TRADING_AGENTS_ENABLED",
        "VETO_KRONOS_API_TOKEN",
        "VETO_KRONOS_TIMEOUT_SECONDS",
    ):
        monkeypatch.delenv(name, raising=False)
    rows = load_external_provider_registry()
    assert rows
    assert all(row.enabled is False for row in rows)
    assert all(row.grants_decision_authority is False for row in rows)
    assert all(row.grants_risk_authority is False for row in rows)
    assert all(row.grants_execution_authority is False for row in rows)
    kronos = next(row for row in rows if row.provider == "KRONOS")
    assert kronos.api_token is None
    assert kronos.timeout_seconds == 45.0


def test_provider_enablement_and_transport_secret_never_change_authority(monkeypatch) -> None:
    monkeypatch.setenv("VETO_KRONOS_ENABLED", "true")
    monkeypatch.setenv("VETO_KRONOS_API_TOKEN", "transport-secret")
    monkeypatch.setenv("VETO_KRONOS_TIMEOUT_SECONDS", "60")
    kronos = next(row for row in load_external_provider_registry() if row.provider == "KRONOS")
    assert kronos.enabled is True
    assert kronos.api_token == "transport-secret"
    assert kronos.timeout_seconds == 60.0
    assert kronos.grants_decision_authority is False
    assert kronos.grants_risk_authority is False
    assert kronos.grants_execution_authority is False


def test_provider_timeout_is_bounded(monkeypatch) -> None:
    monkeypatch.setenv("VETO_KRONOS_TIMEOUT_SECONDS", "999")
    with pytest.raises(RuntimeError, match="1..120"):
        load_external_provider_registry()
