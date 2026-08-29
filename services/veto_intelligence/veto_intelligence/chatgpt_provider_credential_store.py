from __future__ import annotations

import json
import os
from pathlib import Path

from .chatgpt_provider_credentials import FileCredentialResolver


class FileCredentialStore:
    """Write provider credentials into the mounted secret directory atomically.

    This is a deployment boundary, not a general-purpose secret manager. Production
    should mount VETO_PROVIDER_CREDENTIAL_DIR on encrypted persistent storage with
    filesystem permissions restricted to the provider-sync/onboarding service user.
    """

    def __init__(self, root: str | None = None):
        raw = root if root is not None else os.getenv("VETO_PROVIDER_CREDENTIAL_DIR", "")
        if not raw:
            raise RuntimeError("VETO_PROVIDER_CREDENTIAL_DIR is required")
        self.root = Path(raw).expanduser().resolve()
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)

    async def put(self, reference: str, version: str, *, api_key: str, api_secret: str) -> None:
        clean_reference = FileCredentialResolver._validate_reference(reference)
        clean_version = str(version or "").strip()
        if not clean_version or len(clean_version) > 80:
            raise ValueError("credential version is required and must be bounded")
        path = (self.root / f"{clean_reference}.json").resolve()
        path.relative_to(self.root)
        existing: dict = {"versions": {}}
        if path.exists():
            try:
                payload = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(payload, dict) and isinstance(payload.get("versions"), dict):
                    existing = payload
            except Exception as exc:
                raise ValueError("existing credential document is unreadable") from exc
        existing["versions"][clean_version] = {"api_key": api_key, "api_secret": api_secret}
        tmp = path.with_suffix(".json.tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(existing, handle, separators=(",", ":"), sort_keys=True)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp, path)
            os.chmod(path, 0o600)
        finally:
            if tmp.exists():
                tmp.unlink(missing_ok=True)

    async def delete_reference(self, reference: str) -> None:
        clean_reference = FileCredentialResolver._validate_reference(reference)
        path = (self.root / f"{clean_reference}.json").resolve()
        path.relative_to(self.root)
        path.unlink(missing_ok=True)
