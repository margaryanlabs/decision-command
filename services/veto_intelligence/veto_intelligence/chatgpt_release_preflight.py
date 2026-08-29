from __future__ import annotations

import asyncio
import json
import os
import sys
from dataclasses import asdict, dataclass

from .chatgpt_auth_smoke import run_smoke
from .chatgpt_production_config import (
    validate_auth_gateway_config,
    validate_mcp_config,
    validate_onboarding_config,
    validate_provider_sync_config,
)


@dataclass(frozen=True)
class PreflightCheck:
    name: str
    ok: bool
    detail: str


def _config_checks() -> list[PreflightCheck]:
    results: list[PreflightCheck] = []
    for validator in (
        validate_auth_gateway_config,
        validate_mcp_config,
        validate_onboarding_config,
        validate_provider_sync_config,
    ):
        check = validator()
        detail_parts = []
        if check.errors:
            detail_parts.append("errors=" + "; ".join(check.errors))
        if check.warnings:
            detail_parts.append("warnings=" + "; ".join(check.warnings))
        detail = " | ".join(detail_parts) or "configuration valid"
        results.append(PreflightCheck(f"config:{check.service}", check.ready, detail[:500]))
    return results


async def run_release_preflight(*, include_live_smoke: bool = True, access_token: str | None = None) -> tuple[PreflightCheck, ...]:
    results = _config_checks()
    if include_live_smoke:
        required = [os.getenv("VETO_OIDC_ISSUER", "").strip(), os.getenv("VETO_SMOKE_GATEWAY_URL", "").strip()]
        if all(required):
            smoke = await run_smoke(access_token=access_token)
            results.extend(PreflightCheck(f"live:{item.check}", item.ok, item.detail) for item in smoke)
        else:
            results.append(
                PreflightCheck(
                    "live:smoke",
                    False,
                    "VETO_OIDC_ISSUER and VETO_SMOKE_GATEWAY_URL are required for live release validation",
                )
            )
    return tuple(results)


def main() -> None:
    token = None
    if not sys.stdin.isatty():
        token = sys.stdin.read().strip() or None
    include_live = os.getenv("VETO_PREFLIGHT_SKIP_LIVE", "0").strip().lower() not in {"1", "true", "yes"}
    try:
        results = asyncio.run(run_release_preflight(include_live_smoke=include_live, access_token=token))
    except Exception as exc:
        print(json.dumps({"status": "FAIL", "error": str(exc)[:500]}, separators=(",", ":")))
        raise SystemExit(2)
    payload = {
        "status": "PASS" if all(item.ok for item in results) else "FAIL",
        "checks": [asdict(item) for item in results],
    }
    print(json.dumps(payload, separators=(",", ":")))
    if payload["status"] != "PASS":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
