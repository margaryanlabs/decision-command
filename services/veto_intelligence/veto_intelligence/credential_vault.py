from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Protocol

from .execution import ExecutionCredentials


class CredentialProvider(Protocol):
    async def load(self, exchange: str, alias: str = "default") -> ExecutionCredentials: ...
    async def revoke(self, exchange: str, alias: str = "default") -> None: ...


@dataclass(frozen=True)
class EnvironmentCredentialProvider:
    """Minimal server-side provider for deployment secrets.

    Production deployments should map these names to a managed secret store. This implementation
    deliberately refuses to infer permissions: trade, withdrawal and IP-restriction flags must be
    declared explicitly so LIVE cannot accidentally arm with an unsafe key.
    """

    prefix: str = "VETO_EXCHANGE"

    async def load(self, exchange: str, alias: str = "default") -> ExecutionCredentials:
        key = f"{self.prefix}_{exchange.upper()}_{alias.upper()}"
        api_key = os.getenv(f"{key}_API_KEY", "")
        api_secret = os.getenv(f"{key}_API_SECRET", "")
        passphrase = os.getenv(f"{key}_PASSPHRASE")
        if not api_key or not api_secret:
            raise RuntimeError(f"credential alias not configured: {exchange}/{alias}")
        creds = ExecutionCredentials(
            api_key=api_key,
            api_secret=api_secret,
            passphrase=passphrase,
            trade_enabled=os.getenv(f"{key}_TRADE_ENABLED", "false").lower() == "true",
            withdrawals_enabled=os.getenv(f"{key}_WITHDRAWALS_ENABLED", "false").lower() == "true",
            ip_restricted=os.getenv(f"{key}_IP_RESTRICTED", "false").lower() == "true",
            testnet=os.getenv(f"{key}_TESTNET", "true").lower() == "true",
        )
        return creds

    async def revoke(self, exchange: str, alias: str = "default") -> None:
        # Environment-backed secrets cannot be mutated safely at runtime. The kill switch must halt
        # the session immediately; key revocation/rotation is performed in the managed secret store.
        return None


def assert_live_credential_policy(credentials: ExecutionCredentials) -> None:
    credentials.assert_live_safe()
    if credentials.testnet:
        raise PermissionError("LIVE environment cannot arm with testnet credentials")
