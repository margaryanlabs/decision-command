from decimal import Decimal

from veto_intelligence.restart_bootstrap import RestartBootstrapResult
from veto_intelligence.autopilot_service import AutopilotServiceConfig


def test_restart_bootstrap_result_is_fail_closed_until_clean():
    blocked=RestartBootstrapResult(
        session_id='00000000-0000-0000-0000-000000000001',
        open_orders=2,
        open_positions=1,
        unknown_orders=1,
        unprotected_positions=1,
        reconciliation_fresh=False,
        can_resume=False,
        reasons=('unknown','unprotected','stale reconciliation'),
    )
    assert blocked.can_resume is False
    assert blocked.unknown_orders == 1
    assert blocked.unprotected_positions == 1
    clean=RestartBootstrapResult(
        session_id=blocked.session_id,
        open_orders=0,
        open_positions=0,
        unknown_orders=0,
        unprotected_positions=0,
        reconciliation_fresh=True,
        can_resume=True,
        reasons=(),
    )
    assert clean.can_resume is True


def test_autopilot_config_defaults_to_shadow_and_positive_loss_limit(monkeypatch):
    monkeypatch.setenv('VETO_AUTOPILOT_ENABLED','true')
    monkeypatch.setenv('VETO_AUTOPILOT_SESSION_ID','00000000-0000-0000-0000-000000000001')
    monkeypatch.delenv('VETO_AUTOPILOT_MODE',raising=False)
    monkeypatch.delenv('VETO_AUTOPILOT_DAILY_LOSS_USD',raising=False)
    cfg=AutopilotServiceConfig.from_env()
    assert cfg.mode == 'SHADOW'
    assert cfg.daily_loss_limit_usd == Decimal('250')


def test_live_modes_are_explicit(monkeypatch):
    monkeypatch.setenv('VETO_AUTOPILOT_ENABLED','true')
    monkeypatch.setenv('VETO_AUTOPILOT_SESSION_ID','00000000-0000-0000-0000-000000000001')
    monkeypatch.setenv('VETO_AUTOPILOT_MODE','TINY_LIVE')
    cfg=AutopilotServiceConfig.from_env()
    assert cfg.mode == 'TINY_LIVE'
