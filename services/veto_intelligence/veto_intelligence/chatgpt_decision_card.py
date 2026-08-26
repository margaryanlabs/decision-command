from __future__ import annotations

from typing import Any

from mcp.types import CallToolResult, TextContent

from .chatgpt_service import VetoEvidenceUnavailable, explain_decision
from .chatgpt_tool_runtime import run_guarded_tool

DECISION_CARD_URI = "ui://veto/decision-card-v1.html"
DECISION_CARD_MIME = "text/html;profile=mcp-app"

DECISION_CARD_HTML = r'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>VETO Decision</title>
<style>
:root{color-scheme:light dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;padding:10px;background:transparent;color:CanvasText}.card{border:1px solid color-mix(in srgb,CanvasText 14%,transparent);border-radius:18px;padding:16px;background:color-mix(in srgb,Canvas 96%,CanvasText 4%);box-shadow:0 10px 30px rgba(0,0,0,.06)}
.top{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.brand{font-size:11px;letter-spacing:.2em;font-weight:800;opacity:.62}.market{margin-top:5px;font-size:15px;font-weight:700}.verdict{font-size:31px;line-height:1;font-weight:900;letter-spacing:-.045em}.meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}.pill{font-size:12px;padding:6px 9px;border-radius:999px;background:color-mix(in srgb,CanvasText 7%,transparent);border:1px solid color-mix(in srgb,CanvasText 9%,transparent)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}.section{padding:11px;border-radius:13px;background:color-mix(in srgb,CanvasText 4%,transparent)}h3{font-size:11px;text-transform:uppercase;letter-spacing:.11em;margin:0 0 7px;opacity:.55}.row{font-size:12px;line-height:1.42;margin:6px 0}.pos{font-weight:750}.muted{opacity:.62}.footer{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-top:13px;padding-top:11px;border-top:1px solid color-mix(in srgb,CanvasText 10%,transparent);font-size:10px;opacity:.58}.empty{font-size:12px;opacity:.62}.unavailable{font-size:14px;line-height:1.45}.unavailable b{display:block;margin-bottom:6px}.actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}.action{appearance:none;border:1px solid color-mix(in srgb,CanvasText 13%,transparent);background:transparent;color:inherit;border-radius:10px;padding:7px 10px;font-size:11px;cursor:pointer}.action:hover{background:color-mix(in srgb,CanvasText 6%,transparent)}
@media(max-width:520px){.grid{grid-template-columns:1fr}.verdict{font-size:27px}.card{padding:14px}}
</style>
</head>
<body>
<div id="root" class="card"><div class="empty">Waiting for a VETO decision…</div></div>
<script>
const root=document.getElementById('root');
const esc=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr=(v)=>Array.isArray(v)?v:[];
function pct(v){const n=Number(v);if(!Number.isFinite(n))return '—';return `${Math.round((n<=1?n*100:n))}%`}
function dominantRegime(p){if(!p||typeof p!=='object')return 'Unobserved';let best=['Unobserved',-Infinity];for(const [k,v] of Object.entries(p)){const n=Number(v);if(Number.isFinite(n)&&n>best[1])best=[k,n]}return best[0]}
function section(title,items,empty='No observed items'){return `<div class="section"><h3>${esc(title)}</h3>${items.length?items.map(x=>`<div class="row">${esc(x)}</div>`).join(''):`<div class="empty">${esc(empty)}</div>`}</div>`}
function normalize(raw){if(raw&&raw.structuredContent)return raw.structuredContent;if(raw&&raw.result&&raw.result.structuredContent)return raw.result.structuredContent;if(raw&&raw.toolOutput)return raw.toolOutput;return raw}
function render(input){const d=normalize(input)||{};if(d.status==='DECISION_UNAVAILABLE'){root.innerHTML=`<div class="unavailable"><b>VETO · Decision unavailable</b>${esc(d.reason||'Evidence is unavailable or stale.')}</div>`;return}
const proposal=d.proposal||{};const factors=arr(d.factors).slice(0,4).map(f=>`${f.factor||'Factor'} · ${Number(f.contribution||0)>=0?'+':''}${Number(f.contribution||0).toFixed(2)} — ${f.evidence||'observed evidence'}`);
const counters=arr(d.counter_evidence).slice(0,4);const risks=arr(d.risks).slice(0,4);const conditions=arr(d.reconsideration_conditions).slice(0,4).map(c=>c.description||`${c.metric||'metric'} ${c.operator||''} ${c.threshold??''}`);
const request=d._veto_request||{};root.innerHTML=`<div class="top"><div><div class="brand">VETO DECISION INTELLIGENCE</div><div class="market">${esc(d.instrument_id||'Unknown')} · ${esc(proposal.direction||'')} · ${esc(proposal.horizon||'')}</div></div><div class="verdict">${esc(d.decision||'UNAVAILABLE')}</div></div><div class="meta"><span class="pill">Confidence ${pct(d.confidence)}</span><span class="pill">Regime ${esc(dominantRegime(d.regime_probabilities))}</span><span class="pill">Evidence only</span></div><div class="grid">${section('Why',factors)}${section('Counter-evidence',counters)}${section('Risks',risks)}${section('Changes my mind',conditions)}</div><div class="actions"><button class="action" data-prompt="Explain this VETO decision in plain language">Explain</button><button class="action" data-prompt="Challenge this VETO decision with a thesis stress test">Challenge thesis</button><button class="action" data-prompt="What conditions would make VETO reconsider this decision?">What changes your mind?</button></div><div class="footer"><span>${esc(d.decision_id||'')}</span><span>${request.latency_ms!=null?`${esc(request.latency_ms)} ms`:''}</span></div>`;
root.querySelectorAll('[data-prompt]').forEach(btn=>btn.addEventListener('click',()=>{const prompt=btn.getAttribute('data-prompt');if(window.openai&&typeof window.openai.sendFollowUpMessage==='function')window.openai.sendFollowUpMessage({prompt});}));}
if(window.openai&&window.openai.toolOutput)render(window.openai.toolOutput);
window.addEventListener('message',event=>{const msg=event.data||{};if(msg.method==='ui/notifications/tool-result'){const p=msg.params||{};render(p.result||p)}});
</script>
</body>
</html>'''


def compact_decision_card_payload(decision: dict[str, Any]) -> dict[str, Any]:
    """Keep the widget/model payload compact and evidence-bounded."""
    return {
        "decision_id": decision.get("decision_id"),
        "instrument_id": decision.get("instrument_id"),
        "proposal": decision.get("proposal") or {},
        "decision": decision.get("decision"),
        "confidence": decision.get("confidence"),
        "regime_probabilities": decision.get("regime_probabilities") or {},
        "data_quality": decision.get("data_quality") or {},
        "counter_evidence": list(decision.get("counter_evidence") or [])[:4],
        "risks": list(decision.get("risks") or [])[:4],
        "factors": list(decision.get("factors") or [])[:4],
        "reconsideration_conditions": list(decision.get("reconsideration_conditions") or [])[:4],
        "created_at": decision.get("created_at"),
        "expires_at": decision.get("expires_at"),
        "boundary": decision.get("boundary"),
    }


async def build_decision_card_payload(decision_id: str) -> dict[str, Any]:
    result = await run_guarded_tool(
        "render_decision_card",
        lambda: explain_decision(decision_id),
        expected_errors=(VetoEvidenceUnavailable, ValueError),
    )
    if result.get("status") == "DECISION_UNAVAILABLE":
        return result
    request_meta = result.pop("_veto_request", None)
    payload = compact_decision_card_payload(result)
    if request_meta is not None:
        payload["_veto_request"] = request_meta
    return payload


def register_decision_card(server: Any, read_only_annotations: Any) -> None:
    """Register a decoupled MCP Apps decision renderer on an existing FastMCP server."""

    @server.resource(
        DECISION_CARD_URI,
        name="VETO Decision Card",
        description="Compact evidence-grounded VETO decision card for ChatGPT.",
        mime_type=DECISION_CARD_MIME,
    )
    def decision_card_resource() -> str:
        return DECISION_CARD_HTML

    @server.tool(
        name="render_decision_card",
        description=(
            "Use this after a persisted VETO decision exists and the user would benefit from a compact visual decision card. "
            "It reads the immutable decision and renders evidence, counter-evidence, risks and reconsideration conditions; it never creates a new trade verdict."
        ),
        annotations=read_only_annotations,
        meta={
            "ui": {"resourceUri": DECISION_CARD_URI},
            "openai/outputTemplate": DECISION_CARD_URI,
            "openai/toolInvocation/invoking": "Rendering VETO decision…",
            "openai/toolInvocation/invoked": "VETO decision rendered",
        },
    )
    async def render_decision_card(decision_id: str) -> CallToolResult:
        payload = await build_decision_card_payload(decision_id)
        if payload.get("status") == "DECISION_UNAVAILABLE":
            narration = f"VETO decision card unavailable: {payload.get('reason', 'evidence unavailable')}"
        else:
            narration = (
                f"Rendered VETO {payload.get('decision', 'decision')} for {payload.get('instrument_id', 'market')} "
                "from persisted evidence."
            )
        return CallToolResult(
            content=[TextContent(type="text", text=narration)],
            structuredContent=payload,
            _meta={
                "ui": {"resourceUri": DECISION_CARD_URI},
                "openai/widgetDescription": (
                    "VETO decision card showing verdict, confidence, evidence, counter-evidence, risks and conditions for reconsideration."
                ),
            },
        )
