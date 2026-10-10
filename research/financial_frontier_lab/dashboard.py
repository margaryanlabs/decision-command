"""Static research dashboard from actual evidence. Read-only, offline, no APIs."""
from __future__ import annotations
import json
from pathlib import Path

from .engine import Registry
from .autonomy import CycleLedger


def export_dashboard(home: Path, output: Path) -> dict:
    if not (home / "registry.sqlite3").is_file():
        dataset = {"initialized": False, "hypotheses": [], "experiments": [],
                   "cycles": [], "questions": [], "discoveries": []}
    else:
        registry = Registry(home / "registry.sqlite3")
        try:
            state = registry.summary()
            ledger = CycleLedger(registry.con)
            cycles = ledger.status()
            dataset = {"initialized": True, "hypotheses": state["hypotheses"],
                "experiments": state["experiments"],
                "cycles": [{
                    "id": item["id"], "recorded_at": item["recorded_at"],
                    "record": {
                        "state": ledger.load(item["id"])["science_state"],
                        "results": ledger.load(item["id"])["evidence"]["actual_results"],
                        "production_decision": ledger.load(item["id"])["production_decision"],
                    }
                } for item in cycles["completed_cycles"]],
                "questions": cycles["proposed_questions"], "discoveries": []}
        finally:
            registry.con.close()
    # Only recorded, integrity-checked scientific mission artifacts are displayed.
    from .engine import digest
    mission_records = []
    for filename in sorted((home / "missions").glob("*.json"))[:50]:
        if filename.stat().st_size > 250_000:
            raise ValueError("Oversized scientific mission evidence")
        item = json.loads(filename.read_text(encoding="utf-8"))
        expected = digest({k: v for k, v in item.items() if k != "payload_sha256"})
        if item.get("payload_sha256") != expected or filename.stem != item.get("mission_id"):
            raise ValueError("Scientific mission provenance/integrity mismatch")
        mission_records.append({
            "id": item["mission_id"], "status": item["status"],
            "assets": [{"symbol": x["symbol"], "brier_delta": x["brier_delta"],
                        "ci_includes_zero": x["ci_includes_zero"]}
                       for x in item["runs"]],
            "production_gate": item["production_gate"],
        })
    dataset["missions"] = mission_records
    # No script-end injection through untrusted hypothesis metadata.
    embedded = json.dumps(dataset, ensure_ascii=False, sort_keys=True).replace("&", "\\u0026").replace("<", "\\u003c").replace(">", "\\u003e")
    html = r'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">
<title>Margaryan Labs / Research Command Center</title><style>
:root{--red:#fa4659;--bg:#0c0d11;--panel:#16171e;--border:#30313b;--fg:#eeeff1;--muted:#9294a0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:Inter,-apple-system,system-ui,sans-serif;letter-spacing:-.025em}
header{display:flex;align-items:center;gap:17px;padding:20px 4%;border-bottom:1px solid var(--border);background:#0c0d11f0;position:sticky;top:0;z-index:5}
.brand{height:37px;width:37px;border:1px solid #ba434f;border-radius:9px;display:grid;place-items:center;font-weight:900;color:#fff;box-shadow:inset 0 0 18px #ec475325}
.name{font-size:12px;font-weight:800;letter-spacing:.15em}.name small{display:block;font-size:9px;letter-spacing:.17em;color:var(--muted);margin-top:4px}
.badge{margin-left:auto;font-size:10px;color:#f3a0ac;letter-spacing:.12em;border:1px solid #633940;background:#29171d;border-radius:5px;padding:9px 12px}
.layout{display:grid;grid-template-columns:212px minmax(0,1fr);min-height:calc(100vh - 78px)}aside{border-right:1px solid var(--border);padding:30px 14px}
nav{display:grid;gap:7px}nav button{border:1px solid transparent;padding:14px 14px;text-align:left;background:transparent;color:#989aa5;border-radius:8px;cursor:pointer;font:inherit;font-size:12px}
nav button:hover,nav button.on{background:#1a1c23;border-color:var(--border);color:#fff}nav button.on{box-shadow:inset 3px 0 var(--red)}
aside p{color:var(--muted);font-size:11px;line-height:1.9;margin:40px 13px}
main{width:100%;padding:48px 5% 90px;max-width:1600px;margin:auto}.eyebrow{font-size:10px;font-weight:800;letter-spacing:.22em;color:var(--red)}
h1{font-size:clamp(35px,4.1vw,62px);font-weight:650;letter-spacing:-.067em;line-height:1.04;margin:20px 0 15px}p.lead{color:#a0a2ae;line-height:1.8;max-width:730px;font-size:14px;margin:0 0 38px}
.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:13px}.card,.block{border:1px solid var(--border);background:linear-gradient(140deg,#1a1b21,#121319);border-radius:10px}
.card{padding:23px 24px;min-height:138px}.label{font-size:10px;letter-spacing:.13em;color:var(--muted);text-transform:uppercase}.val{font-size:44px;font-weight:620;letter-spacing:-.06em;margin-top:14px}.card:last-child .val{color:var(--red)}
h2{font-size:19px;letter-spacing:-.04em;margin:40px 0 15px}.pipeline{display:grid;grid-template-columns:repeat(5,1fr)}.step{padding:23px 16px;border-right:1px solid var(--border)}.step:last-child{border-right:0}.step em{font-size:10px;font-style:normal;color:var(--red)}.step strong{display:block;font-size:13px;margin-top:17px}.step small{display:block;color:var(--muted);font-size:11px;margin-top:7px}
.item{padding:19px 22px;border-bottom:1px solid var(--border);display:flex;gap:14px;align-items:flex-start;justify-content:space-between}.item:last-child{border-bottom:0}.item b{font-size:13px;font-weight:650}.item span{display:block;color:var(--muted);font-size:11px;margin-top:7px;line-height:1.6}
.item code{color:#e8b38b;font-size:10px;white-space:nowrap}.empty{padding:35px 23px;color:var(--muted);font-size:12px;line-height:1.7}
.safety{display:grid;grid-template-columns:1fr 1fr;gap:14px}.safe{padding:25px}.safe strong{font-size:13px}.safe p{color:#a7a8b3;font-size:12px;line-height:1.8}footer{border-top:1px solid var(--border);padding-top:26px;color:#797b86;font-size:11px;margin-top:60px;line-height:1.8}
.hide{display:none!important}@media(max-width:900px){.cards{grid-template-columns:repeat(2,1fr)}.layout{grid-template-columns:150px 1fr}.pipeline{grid-template-columns:repeat(3,1fr)}}
@media(max-width:600px){header{padding:14px}.badge{font-size:9px}.layout{display:block}aside{padding:10px;border-right:0;border-bottom:1px solid var(--border)}nav{display:flex;overflow:auto}nav button{white-space:nowrap;padding:10px 13px}aside p{display:none}main{padding:33px 17px 65px}h1{font-size:41px}.cards{gap:8px}.card{min-height:110px;padding:17px}.val{font-size:34px}.pipeline{grid-template-columns:repeat(2,1fr)}.step{padding:16px}.safety{grid-template-columns:1fr}.item{flex-wrap:wrap}}
</style></head><body><header><div class="brand">M</div><div class="name">MARGARYAN LABS<small>FINANCIAL FRONTIER / PROJECT ZERO</small></div><div class="badge">● RESEARCH ONLY</div></header>
<div class="layout"><aside><nav>
<button class="on" data-view="overview">01 / Overview</button>
<button data-view="hypotheses">02 / Hypotheses</button>
<button data-view="experiments">03 / Experiments</button>
<button data-view="missions">04 / Missions</button>
<button data-view="questions">05 / Questions</button>
<button data-view="safety">06 / Governance</button>
</nav><p>OFFLINE SCIENTIFIC INFRASTRUCTURE<br>NO EXECUTION AUTHORITY<br>NO CLAIMED DISCOVERIES</p></aside><main>
<div class="eyebrow">/ AUTONOMOUS SCIENTIFIC DISCOVERY SYSTEM</div><h1>Research beyond<br>conventional models.</h1>
<p class="lead">A falsification-first financial research laboratory. New questions are welcome; new scientific claims require independent evidence. No trading decisions are made here.</p>
<div class="cards"><div class="card"><div class="label">Hypotheses</div><div class="val" id="h">0</div></div><div class="card"><div class="label">Experiments</div><div class="val" id="e">0</div></div><div class="card"><div class="label">Research cycles</div><div class="val" id="c">0</div></div><div class="card"><div class="label">Verified discoveries</div><div class="val" id="d">0</div></div></div>
<section data-sections="overview"><h2>Scientific discovery pipeline</h2><div class="block pipeline">
<div class="step"><em>01 / INGEST</em><strong>Market data</strong><small>Provenance and integrity</small></div>
<div class="step"><em>02 / FORMALIZE</em><strong>Hypothesize</strong><small>Null and falsification</small></div>
<div class="step"><em>03 / EXECUTE</em><strong>Experiment</strong><small>Reproducible metrics</small></div>
<div class="step"><em>04 / ATTACK</em><strong>Red team</strong><small>Negative controls</small></div>
<div class="step"><em>05 / REVIEW</em><strong>Replicate</strong><small>Independent evidence</small></div>
</div></section>
<section data-sections="overview hypotheses"><h2>Hypothesis registry</h2><div class="block" id="hyp-list"></div></section>
<section data-sections="overview experiments"><h2>Executed experiments & cycles</h2><div class="block" id="exp-list"></div></section>
<section data-sections="overview missions"><h2>Multi-asset scientific missions</h2><div class="block" id="mission-list"></div></section>
<section data-sections="questions"><h2>Unverified research questions</h2><div class="block" id="q-list"></div></section>
<section data-sections="overview safety"><h2>Scientific governance</h2><div class="safety"><div class="block safe"><strong>No manufactured discoveries</strong><p>Backtest uplift, hypothetical models, language-model responses and genuine empirical replication are never conflated.</p></div><div class="block safe"><strong>VETO firewall</strong><p>This file has no HTTP server, production credentials, trading access, write-back actions or hidden background jobs.</p></div></div></section>
<footer>FINANCIAL FRONTIER / RESEARCH COMMAND CENTER v0.4<br>Static read-only snapshot generated from actual local SQLite evidence. No live monitoring is implied.</footer></main></div>
<script type="application/json" id="data">__DATA__</script>
<script>(()=>{'use strict';const d=JSON.parse(document.getElementById('data').textContent);
const $=id=>document.getElementById(id),mk=(tag,txt,cls)=>{let n=document.createElement(tag);n.textContent=String(txt);if(cls)n.className=cls;return n};
const item=(parent,title,info,state)=>{let outer=mk('div','','item'),left=mk('div','');left.append(mk('b',title),mk('span',info));outer.append(left,mk('code',state));parent.append(outer)};
$('h').textContent=d.hypotheses.length;$('e').textContent=d.experiments.length;$('c').textContent=d.cycles.length;$('d').textContent=d.discoveries.length;
if(!d.hypotheses.length)$('hyp-list').append(mk('div','No research hypotheses registered.','empty'));
d.hypotheses.forEach(x=>item($('hyp-list'),x.title,x.id+' · '+x.source,x.status));
if(!d.cycles.length)$('exp-list').append(mk('div','No completed research cycles. This is not a live background process.','empty'));
d.cycles.forEach(x=>item($('exp-list'),'Experiment '+x.id.slice(0,16),'Brier Δ: '+String(x.record.results.delta_extended_minus_baseline)+' · '+x.recorded_at,x.record.production_decision));
if(!d.missions.length)$('mission-list').append(mk('div','No scientific missions completed. No multi-asset analysis can be claimed.','empty'));
d.missions.forEach(m=>item($('mission-list'),'Mission '+m.id.slice(0,16),
    m.assets.map(a=>a.symbol+' / Brier delta '+a.brier_delta+' / CI crosses zero: '+a.ci_includes_zero).join(' · '),
    m.production_gate));
if(!d.questions.length)$('q-list').append(mk('div','No queued scientific proposals. Proposals require a new approved protocol.','empty'));
d.questions.forEach(x=>item($('q-list'),x.id.slice(0,24),x.parent_cycle,x.status));
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('[data-sections]').forEach(x=>x.classList.toggle('hide',!x.dataset.sections.split(' ').includes(b.dataset.view)));window.scrollTo(0,0)});
})();</script></body></html>'''
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html.replace("__DATA__", embedded), encoding="utf-8")
    return {"path": str(output), "status": "READ_ONLY_STATIC_REPORT",
            "hypotheses": len(dataset["hypotheses"]), "cycles": len(dataset["cycles"]),
            "confirmed_discoveries": 0, "network_calls": 0, "trading_access": False}
