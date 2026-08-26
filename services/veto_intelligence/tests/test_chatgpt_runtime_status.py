import os
from unittest.mock import patch

from veto_intelligence.chatgpt_runtime_status import get_runtime_status


def test_runtime_status_is_public_and_read_only():
    with patch.dict(
        os.environ,
        {
            "VETO_ENV": "production",
            "VETO_RELEASE": "abc123",
            "VETO_MCP_PATH": "mcp",
            "VETO_PRIVATE_PORTFOLIO_ENABLED": "false",
        },
        clear=True,
    ):
        result = get_runtime_status()

    assert result["status"] == "OK"
    assert result["service"] == "veto-chatgpt-mcp"
    assert result["transport"] == "streamable-http"
    assert result["mcp_path"] == "/mcp"
    assert result["deployment"]["environment"] == "production"
    assert result["deployment"]["release"] == "abc123"
    assert result["boundaries"]["read_only"] is True
    assert result["boundaries"]["trade_execution"] is False
    assert result["boundaries"]["private_portfolio_enabled"] is False
    assert "secret" not in str(result).lower()


def test_runtime_status_private_flag_is_explicit_only():
    with patch.dict(os.environ, {"VETO_PRIVATE_PORTFOLIO_ENABLED": "true"}, clear=True):
        result = get_runtime_status()
    assert result["boundaries"]["private_portfolio_enabled"] is True
