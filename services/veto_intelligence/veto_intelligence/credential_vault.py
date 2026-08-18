from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol


CREDENTIAL_VAULT_VERSION = "credential-vault-contract-v1"


@dataclass(slots=True, frozen=True)
class CredentialReference:
    reference_id: str
    user_id: str
    venue: str
    account_label: str | None
    scopes: tuple[str, ...]
    key_fingerprint: str
    created_at_iso: str
    version: str = CREDENTIAL_VAULT_VERSION


class CredentialVault(Protocol):
    def store_exchange_credential(
        self,
        *,
        user_id: str,
        venue: str,
        api_key: str,
        api_secret: str,
        passphrase: str | None,
        scopes: tuple[str, ...],
        account_label: str | None = None,
    ) -> CredentialReference: ...

    def resolve_for_runtime(self, reference_id: str) -> dict[str, str]: ...

    def revoke(self, reference_id: str) -> None: ...


def validate_scopes(scopes: tuple[str, ...]) -> None:
    normalized = {scope.upper() for scope in scopes}
    if any("WITHDRAW" in scope for scope in normalized):
        raise ValueError("Withdrawal permission is forbidden for VETO credentials")
    allowed = {"MARKET_READ", "ACCOUNT_READ", "TRADE"}
    unknown = normalized - allowed
    if unknown:
        raise ValueError(f"Unsupported credential scopes: {sorted(unknown)}")
    if "TRADE" in normalized and "ACCOUNT_READ" not in normalized:
        raise ValueError("Trade scope requires account-read scope for reconciliation")


def assert_server_only_secret(secret: str) -> None:
    if not secret or len(secret) < 8:
        raise ValueError("Exchange secret must be present server-side")
