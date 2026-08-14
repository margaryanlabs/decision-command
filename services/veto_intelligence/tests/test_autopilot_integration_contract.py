from decimal import Decimal

import pytest

from veto_intelligence.autopilot_runtime import RuntimeHeartbeat
from veto_intelligence.autopilot_service import AutopilotServiceConfig


def test_shadow_can_auto_create_session_when_enabled(monkeypatch):
    monkeypatch.setenv("VETO_AUTOPILOT_ENABLED","true")
    monkeypatch.setenv("VETO_AUTOPILOT_MODE","SHADOW")
    monkeypatch.delenv("VETO_AUTOPILOT_SESSION_ID",raising=False)
    config=AutopilotServiceConfig.from_env()
    assert config.session_id is None
    assert config.mode == "SHADOW"


def test_live_capital_requires_explicit_session(monkeypatch):
    monkeypatch.setenv("VETO_AUTOPILOT_ENABLED","true")
    monkeypatch.setenv("VETO_AUTOPILOT_MODE","TINY_LIVE")
    monkeypatch.delenv("VETO_AUTOPILOT_SESSION_ID",raising=False)
    with pytest.raises(RuntimeError,match="SESSION_ID"):
        AutopilotServiceConfig.from_env()


def test_autopilot_config_defaults_to_shadow(monkeypatch):
    monkeypatch.setenv("VETO_AUTOPILOT_ENABLED","true")
    monkeypatch.setenv("VETO_AUTOPILOT_SESSION_ID","00000000-0000-0000-0000-000000000001")
    monkeypatch.delenv("VETO_AUTOPILOT_MODE",raising=False)
    config=AutopilotServiceConfig.from_env()
    assert config.mode=="SHADOW"
    assert config.daily_loss_limit_usd==Decimal("250")


def test_runtime_heartbeat_shape_is_fail_closed_ready():
    hb=RuntimeHeartbeat(
        "SHADOW",False,False,False,False,False,Decimal("0"),Decimal("250"),False,1,False
    )
    assert not hb.private_stream_fresh
    assert not hb.stop_coverage_ok
    assert hb.unknown_orders==1
