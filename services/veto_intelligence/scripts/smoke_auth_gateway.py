from __future__ import annotations

import argparse
import json
import sys

import httpx


def main() -> int:
    parser = argparse.ArgumentParser(description="Smoke-test a deployed VETO Auth Gateway without printing bearer tokens.")
    parser.add_argument("--gateway", required=True, help="Public HTTPS gateway origin, e.g. https://veto.example.com")
    parser.add_argument("--token", help="Optional OIDC access token for authenticated smoke test")
    args = parser.parse_args()

    base = args.gateway.rstrip("/")
    if not base.startswith("https://"):
        print("FAIL: gateway must use HTTPS", file=sys.stderr)
        return 2

    with httpx.Client(timeout=20.0, follow_redirects=False) as client:
        health = client.get(base + "/healthz")
        ready = client.get(base + "/readyz")
        print("healthz", health.status_code, health.text[:200])
        print("readyz", ready.status_code, ready.text[:500])
        if health.status_code != 200 or ready.status_code != 200:
            return 1

        headers = {"accept": "application/json, text/event-stream", "content-type": "application/json"}
        if args.token:
            headers["authorization"] = "Bearer " + args.token
        payload = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "veto-release-smoke", "version": "1"},
            },
        }
        response = client.post(base + "/mcp", headers=headers, content=json.dumps(payload))
        print("mcp_initialize", response.status_code, response.text[:1000])
        if response.status_code >= 400:
            return 1

    print("PASS: gateway health/readiness and MCP initialize responded successfully")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
