from __future__ import annotations

import html
import json
from typing import Any, Mapping

PROVIDER_CONNECTION_CARD_URI = "ui://veto/provider-connection-card-v1.html"
PROVIDER_CONNECTION_CARD_MIME = "text/html;profile=mcp-app"


def project_provider_connection_status(payload: Mapping[str, Any]) -> dict[str, Any]:
    """Project only non-secret connection metadata into the ChatGPT widget."""
    providers = []
    for item in payload.get("providers") or []:
        if not isinstance(item, Mapping):
            continue
        providers.append({
            "provider": str(item.get("provider") or "UNKNOWN")[:32],
            "status": str(item.get("status") or "UNKNOWN")[:32],
            "last_sync_at": item.get("last_sync_at"),
            "verified_read_only_at": item.get("verified_read_only_at"),
        })
    return {
        "status": str(payload.get("status") or "PUBLIC_ONLY")[:40],
        "readiness": str(payload.get("readiness") or payload.get("portfolio_status") or "UNAVAILABLE")[:40],
        "providers": providers[:8],
        "boundary": "Read-only portfolio observation. VETO cannot place, modify, route, or execute trades.",
    }


def register_provider_connection_card(mcp: Any, read_only_annotations: Any) -> None:
    @mcp.resource(PROVIDER_CONNECTION_CARD_URI, mime_type=PROVIDER_CONNECTION_CARD_MIME)
    def provider_connection_card_resource() -> str:
        return """<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>
<style>body{font-family:ui-sans-serif,system-ui;margin:0;background:#0b0d10;color:#f4f7fb}.c{padding:18px;border:1px solid #252a31;border-radius:18px}.k{font-size:11px;letter-spacing:.14em;color:#8d98a8}.s{font-size:24px;font-weight:750;margin:6px 0 14px}.p{padding:10px 0;border-top:1px solid #222831}.n{font-weight:700}.m{font-size:12px;color:#9ba6b5;margin-top:4px}.b{font-size:11px;color:#7f8a98;margin-top:14px}</style></head><body><div class='c'><div class='k'>VETO PRIVATE CONNECTION</div><div id='status' class='s'>Checking…</div><div id='providers'></div><div class='b'>Read-only portfolio observation. No trade execution.</div></div>
<script>function render(d){document.getElementById('status').textContent=(d.status||'PUBLIC_ONLY')+' · '+(d.readiness||'UNAVAILABLE');const root=document.getElementById('providers');root.innerHTML='';(d.providers||[]).forEach(p=>{const x=document.createElement('div');x.className='p';const n=document.createElement('div');n.className='n';n.textContent=p.provider+' · '+p.status;const m=document.createElement('div');m.className='m';m.textContent=p.last_sync_at?'Last sync: '+p.last_sync_at:'No successful sync yet';x.append(n,m);root.appendChild(x)});}window.addEventListener('message',e=>{const d=e.data&&e.data.params&&e.data.params.structuredContent;if(d)render(d)});</script></body></html>"""

    @mcp.tool(
        name="render_private_connection_card",
        description="Render safe read-only VETO private-connection metadata as a compact ChatGPT status card. This tool never exposes credentials, balances, holdings, owner IDs, tenant IDs, or external account IDs.",
        annotations=read_only_annotations,
        meta={"ui": {"resourceUri": PROVIDER_CONNECTION_CARD_URI}},
    )
    def render_private_connection_card(status_payload: dict[str, Any]) -> dict[str, Any]:
        return project_provider_connection_status(status_payload)
