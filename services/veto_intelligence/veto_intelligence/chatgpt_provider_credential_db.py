from __future__ import annotations

import base64
import json
import os
import secrets
from typing import Mapping

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .chatgpt_provider_credentials import FileCredentialResolver


class DatabaseCredentialStore:
    """AES-GCM credential store backed by the private Postgres schema.

    The encryption key is supplied out-of-band through VETO_PROVIDER_CREDENTIAL_MASTER_KEY
    as urlsafe-base64 encoded 32 bytes. Only ciphertext is persisted in Postgres.
    """

    def __init__(self, pool, *, master_key: str | None = None, key_version: str | None = None):
        raw = master_key if master_key is not None else os.getenv("VETO_PROVIDER_CREDENTIAL_MASTER_KEY", "")
        if not raw:
            raise RuntimeError("VETO_PROVIDER_CREDENTIAL_MASTER_KEY is required")
        try:
            key = base64.urlsafe_b64decode(raw.encode())
        except Exception as exc:
            raise RuntimeError("VETO_PROVIDER_CREDENTIAL_MASTER_KEY must be urlsafe-base64") from exc
        if len(key) != 32:
            raise RuntimeError("VETO_PROVIDER_CREDENTIAL_MASTER_KEY must decode to exactly 32 bytes")
        self.pool = pool
        self.aead = AESGCM(key)
        self.key_version = (key_version if key_version is not None else os.getenv("VETO_PROVIDER_CREDENTIAL_KEY_VERSION", "v1")).strip()
        if not self.key_version or len(self.key_version) > 80:
            raise RuntimeError("VETO_PROVIDER_CREDENTIAL_KEY_VERSION must be 1..80 characters")

    @staticmethod
    def _version(version: str) -> str:
        value = str(version or "").strip()
        if not value or len(value) > 80:
            raise ValueError("credential version is required and must be bounded")
        return value

    async def put(self, reference: str, version: str, *, api_key: str, api_secret: str) -> None:
        clean_reference = FileCredentialResolver._validate_reference(reference)
        clean_version = self._version(version)
        payload = json.dumps({"api_key": api_key, "api_secret": api_secret}, separators=(",", ":"), sort_keys=True).encode()
        nonce = secrets.token_bytes(12)
        aad = f"{clean_reference}:{clean_version}:{self.key_version}".encode()
        ciphertext = self.aead.encrypt(nonce, payload, aad)
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into private.veto_provider_credentials
                   (credential_reference,credential_version,ciphertext,nonce,key_version,rotated_at,revoked_at)
                   values($1,$2,$3,$4,$5,now(),null)
                   on conflict (credential_reference,credential_version) do update
                   set ciphertext=excluded.ciphertext, nonce=excluded.nonce, key_version=excluded.key_version,
                       rotated_at=now(), revoked_at=null""",
                clean_reference, clean_version, ciphertext, nonce, self.key_version,
            )

    async def resolve(self, reference: str, version: str) -> Mapping[str, str]:
        clean_reference = FileCredentialResolver._validate_reference(reference)
        clean_version = self._version(version)
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """select ciphertext,nonce,key_version
                   from private.veto_provider_credentials
                   where credential_reference=$1 and credential_version=$2 and revoked_at is null""",
                clean_reference, clean_version,
            )
        if row is None:
            raise ValueError("credential reference is unavailable")
        if str(row["key_version"]) != self.key_version:
            raise ValueError("credential key version is not active in this service")
        aad = f"{clean_reference}:{clean_version}:{self.key_version}".encode()
        try:
            plaintext = self.aead.decrypt(bytes(row["nonce"]), bytes(row["ciphertext"]), aad)
            payload = json.loads(plaintext.decode())
        except Exception as exc:
            raise ValueError("credential decryption failed") from exc
        if not isinstance(payload, dict) or not payload.get("api_key") or not payload.get("api_secret"):
            raise ValueError("credential payload is incomplete")
        return {"api_key": str(payload["api_key"]), "api_secret": str(payload["api_secret"])}

    async def delete_reference(self, reference: str) -> None:
        clean_reference = FileCredentialResolver._validate_reference(reference)
        async with self.pool.acquire() as conn:
            await conn.execute(
                "update private.veto_provider_credentials set revoked_at=now() where credential_reference=$1 and revoked_at is null",
                clean_reference,
            )
