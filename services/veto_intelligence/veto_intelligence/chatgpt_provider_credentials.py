from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Mapping


class FileCredentialResolver:
    """Resolve provider credentials from root-owned/mounted JSON secret files.

    credential_reference must be a simple logical name, not an arbitrary path. The
    resolver never falls back to plaintext environment variables containing API keys.
    Expected file shape: {"versions":{"v1":{"api_key":"...","api_secret":"..."}}}
    under VETO_PROVIDER_CREDENTIAL_DIR/<reference>.json.
    """

    def __init__(self, root: str | None = None):
        raw = root if root is not None else os.getenv("VETO_PROVIDER_CREDENTIAL_DIR", "")
        self.root = Path(raw).expanduser().resolve() if raw else None

    @staticmethod
    def _validate_reference(reference: str) -> str:
        value = str(reference or "").strip()
        if not value or len(value) > 120:
            raise ValueError("credential reference is required and must be bounded")
        if not all(ch.isalnum() or ch in {"-", "_", "."} for ch in value):
            raise ValueError("credential reference contains unsupported characters")
        if value.startswith(".") or ".." in value:
            raise ValueError("credential reference must not contain traversal segments")
        return value

    async def resolve(self, reference: str, version: str) -> Mapping[str, str]:
        if self.root is None:
            raise RuntimeError("VETO_PROVIDER_CREDENTIAL_DIR is required for provider sync")
        clean_reference = self._validate_reference(reference)
        clean_version = str(version or "").strip()
        if not clean_version or len(clean_version) > 80:
            raise ValueError("credential version is required and must be bounded")

        path = (self.root / f"{clean_reference}.json").resolve()
        try:
            path.relative_to(self.root)
        except ValueError as exc:
            raise ValueError("credential path escaped configured secret directory") from exc
        if not path.is_file():
            raise ValueError("credential reference is unavailable")

        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError("credential document is unreadable") from exc
        versions = payload.get("versions") if isinstance(payload, dict) else None
        selected = versions.get(clean_version) if isinstance(versions, dict) else None
        if not isinstance(selected, dict):
            raise ValueError("requested credential version is unavailable")
        result = {str(key): str(value) for key, value in selected.items() if value is not None}
        if "api_key" not in result or "api_secret" not in result:
            raise ValueError("credential version is missing required provider keys")
        return result
