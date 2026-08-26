from __future__ import annotations

import hmac
import os
from collections.abc import Iterable

GATEWAY_SECRET_HEADER = b"x-veto-gateway-secret"
PRIVATE_PRINCIPAL_HEADER = b"x-veto-principal"
PRIVATE_SIGNATURE_HEADER = b"x-veto-principal-signature"


class GatewayTrustError(ValueError):
    pass


def _shared_secret(explicit: str | None = None) -> str:
    value = explicit if explicit is not None else os.getenv("VETO_TRUSTED_GATEWAY_SHARED_SECRET", "")
    if len(value) < 32:
        raise GatewayTrustError("trusted gateway shared secret is not configured securely")
    return value


def authorize_and_strip_gateway_headers(
    headers: Iterable[tuple[bytes, bytes]],
    *,
    shared_secret: str | None = None,
) -> list[tuple[bytes, bytes]]:
    """Accept private identity headers only from a separately authenticated gateway.

    The public MCP endpoint is internet-facing. HMAC-valid principal headers are still
    considered private authentication material and must not be accepted directly from
    arbitrary callers. A trusted gateway must supply its own independent shared secret.
    That gateway secret is stripped before the MCP layer can observe request headers.
    """
    items = list(headers)
    lowered = [(name.lower(), value) for name, value in items]
    private_present = any(name in {PRIVATE_PRINCIPAL_HEADER, PRIVATE_SIGNATURE_HEADER} for name, _ in lowered)
    gateway_values = [value.decode("utf-8", "ignore").strip() for name, value in lowered if name == GATEWAY_SECRET_HEADER]

    if private_present:
        if len(gateway_values) != 1:
            raise GatewayTrustError("private principal headers require trusted gateway authentication")
        expected = _shared_secret(shared_secret)
        if not hmac.compare_digest(gateway_values[0], expected):
            raise GatewayTrustError("trusted gateway authentication failed")
    elif gateway_values:
        # Do not let callers probe or forward gateway credentials on otherwise-public requests.
        raise GatewayTrustError("gateway authentication header is not valid on a public request")

    return [(name, value) for name, value in items if name.lower() != GATEWAY_SECRET_HEADER]
