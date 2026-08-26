from __future__ import annotations

import os
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

_STARTED_MONOTONIC = time.monotonic()
_STARTED_AT = datetime.now(UTC)


def _safe_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _runtime_path() -> str:
    path = os.getenv("VETO_MCP_PATH", "/mcp").strip() or "/mcp"
    if not path.startswith("/"):
        path = f"/{path}"
    return path


def get_runtime_status() -> dict[str, Any]:
    """Return non-secret operational metadata for public MCP health diagnostics.

    This intentionally does not test market-data readiness. Market/evidence readiness is
    instrument-specific and belongs to get_analysis_readiness.
    """
    uptime_seconds = max(0, int(time.monotonic() - _STARTED_MONOTONIC))
    return {
        "status": "OK",
        "service": "veto-chatgpt-mcp",
        "transport": "streamable-http",
        "mcp_path": _runtime_path(),
        "started_at": _STARTED_AT.isoformat(),
        "uptime_seconds": uptime_seconds,
        "deployment": {
            "environment": os.getenv("VETO_ENV", os.getenv("ENVIRONMENT", "unknown")),
            "release": os.getenv("VETO_RELEASE", os.getenv("RAILWAY_GIT_COMMIT_SHA", "unknown")),
            "region": os.getenv("RAILWAY_REGION", os.getenv("REGION", "unknown")),
        },
        "boundaries": {
            "read_only": True,
            "trade_execution": False,
            "private_portfolio_enabled": _safe_bool("VETO_PRIVATE_PORTFOLIO_ENABLED", False),
        },
        "note": (
            "Service health only. Use get_analysis_readiness for symbol-specific evidence freshness "
            "and private-state availability."
        ),
    }
