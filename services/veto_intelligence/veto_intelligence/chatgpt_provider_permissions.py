from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping


@dataclass(frozen=True)
class ProviderPermissionVerification:
    provider: str
    verified_read_only: bool
    reasons: tuple[str, ...]


def verify_binance_permissions(payload: Mapping[str, Any]) -> ProviderPermissionVerification:
    """Evaluate Binance API restriction payload conservatively.

    Any enabled trading/withdrawal capability makes the credential ineligible for
    Portfolio VETO. Missing expected permission fields also fails closed.
    """
    required = {"enableReading", "enableWithdrawals", "enableSpotAndMarginTrading", "enableFutures"}
    if not required.issubset(payload.keys()):
        return ProviderPermissionVerification("BINANCE", False, ("permission payload incomplete",))
    reasons: list[str] = []
    if payload.get("enableReading") is not True:
        reasons.append("read permission is not enabled")
    if payload.get("enableWithdrawals") is True:
        reasons.append("withdrawal permission is enabled")
    if payload.get("enableSpotAndMarginTrading") is True:
        reasons.append("spot/margin trading permission is enabled")
    if payload.get("enableFutures") is True:
        reasons.append("futures trading permission is enabled")
    return ProviderPermissionVerification("BINANCE", not reasons, tuple(reasons))


def verify_bybit_permissions(payload: Mapping[str, Any]) -> ProviderPermissionVerification:
    """Evaluate Bybit API-key permission metadata conservatively."""
    read_only = payload.get("readOnly")
    permissions = payload.get("permissions")
    if read_only not in {0, 1, False, True} or not isinstance(permissions, dict):
        return ProviderPermissionVerification("BYBIT", False, ("permission payload incomplete",))
    reasons: list[str] = []
    # Bybit represents readOnly=1 as read-only. Fail closed on any explicit write-ish permission label.
    if int(read_only) != 1:
        reasons.append("API key is not marked read-only")
    write_tokens = {"order", "trade", "withdraw", "transfer", "deposit"}
    for category, values in permissions.items():
        if not isinstance(values, list):
            reasons.append(f"permission category {category} is malformed")
            continue
        for value in values:
            label = str(value).lower()
            if any(token in label for token in write_tokens):
                reasons.append(f"write-capable permission present: {category}/{value}")
    return ProviderPermissionVerification("BYBIT", not reasons, tuple(reasons))
