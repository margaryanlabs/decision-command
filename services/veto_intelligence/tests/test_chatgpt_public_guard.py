import os
from unittest.mock import patch

import pytest

from veto_intelligence.chatgpt_public_guard import (
    PublicRateLimitExceeded,
    begin_public_request,
    finish_public_request,
    rate_limit_config,
    reset_rate_limits_for_tests,
)


def setup_function():
    reset_rate_limits_for_tests()


def test_default_rate_limit_config():
    with patch.dict(os.environ, {}, clear=True):
        assert rate_limit_config() == {"window_seconds": 60, "max_calls_per_tool": 120}


def test_request_metadata_has_id_tool_and_latency():
    with patch.dict(os.environ, {}, clear=True):
        ctx = begin_public_request("get_market_state", now=100.0)
        result = finish_public_request(ctx, {"status": "OK"}, now=100.125)
    assert result["status"] == "OK"
    assert result["_veto_request"]["tool"] == "get_market_state"
    assert result["_veto_request"]["request_id"].startswith("veto_")
    assert result["_veto_request"]["latency_ms"] == 125


def test_rate_limit_fails_closed_per_tool():
    with patch.dict(
        os.environ,
        {"VETO_MCP_RATE_WINDOW_SECONDS": "60", "VETO_MCP_RATE_MAX_CALLS": "2"},
        clear=True,
    ):
        begin_public_request("scan_opportunities", now=10.0)
        begin_public_request("scan_opportunities", now=11.0)
        with pytest.raises(PublicRateLimitExceeded):
            begin_public_request("scan_opportunities", now=12.0)
        # A different tool gets its own bounded bucket.
        begin_public_request("get_market_state", now=12.0)


def test_rate_window_expires_old_calls():
    with patch.dict(
        os.environ,
        {"VETO_MCP_RATE_WINDOW_SECONDS": "10", "VETO_MCP_RATE_MAX_CALLS": "1"},
        clear=True,
    ):
        begin_public_request("deep", now=1.0)
        begin_public_request("deep", now=12.0)
