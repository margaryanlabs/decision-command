import os
from unittest.mock import patch

import pytest

from veto_intelligence.chatgpt_mcp_app import _runtime_port


def test_runtime_port_defaults_to_8000():
    with patch.dict(os.environ, {}, clear=True):
        assert _runtime_port() == 8000


def test_runtime_port_prefers_platform_port():
    with patch.dict(os.environ, {"PORT": "9123", "VETO_MCP_PORT": "8001"}, clear=True):
        assert _runtime_port() == 9123


def test_runtime_port_rejects_invalid_value():
    with patch.dict(os.environ, {"PORT": "not-a-port"}, clear=True):
        with pytest.raises(RuntimeError):
            _runtime_port()


def test_runtime_port_rejects_out_of_range_value():
    with patch.dict(os.environ, {"PORT": "70000"}, clear=True):
        with pytest.raises(RuntimeError):
            _runtime_port()
