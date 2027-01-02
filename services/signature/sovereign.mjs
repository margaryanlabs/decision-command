// Founder-only operational view. No sample market figures, user controls or financial actions.
import { quantDiagnostics } from "./quant-origin.mjs";

const names = {twelve_data:"Twelve Data · EUR/USD",fred:"FRED · US 10-year Treasury",
  bea:"BEA · US GDP",bls:"BLS · CPI index"};
const esc = v => String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const utc = ms => Number.isSafeInteger(ms) && ms>0 && ms<4102444800000
  ? new Date(ms).toISOString().replace("T"," ").slice(0,19)+" UTC" : "—";
const indicator = status => '<span class="status '+(["READY","LIVE","COMPLETE"].includes(status)?"ok":"wait")+'">'+esc(status)+'</span>';

export function renderDiagnostics(d) {
  const h = d.health, coverage = d.history, macro = d.providers;
  const rows = Object.keys(names).map(k=>{
    const row=macro?.find(x=>x.provider===k);
    return '<tr><th>'+names[k]+'</th><td>'+indicator(row?.status || "UNAVAILABLE")+
      '</td><td>'+utc(row?.period_ms)+'</td><td>'+utc(row?.received_ms)+'</td></tr>';
  }).join("");
  const check = '<strong>'+indicator(h.status)+'</strong><small>'+utc(h.checkedAt)+'</small>';
  const observed = coverage ? coverage.observed+" / "+coverage.expected : "—";
  const missing = coverage ? coverage.missing+" missing" : "Coverage unavailable";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1,viewport-fit=cover"><title>SOVEREIGN · VETO</title>
<style>
:root{color-scheme:dark;--bg:#0a0a0c;--panel:#151518;--line:#29292e;--text:#f5f5f6;--sub:#a2a3ad;--accent:#d9c29b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.6 system-ui,sans-serif}header,main{max-width:1050px;margin:auto;padding:16px clamp(14px,3vw,30px)}header{display:flex;gap:14px;align-items:center;border-bottom:1px solid var(--line)}header b{letter-spacing:3px;font-size:19px}header a{margin-left:auto}a{color:var(--accent);text-decoration:none}h1{font-size:clamp(21px,4vw,29px);font-weight:500;margin:8px 0}h2{font-size:16px;font-weight:550;margin:0 0 12px}p,small{color:var(--sub)}small{display:block;font-size:12px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:10px;overflow:hidden;margin:22px 0}.cell{padding:16px;background:var(--panel)}strong{display:block;font-size:20px;font-weight:500;margin:8px 0;font-variant-numeric:tabular-nums}.status{font-size:12px;font-weight:650;letter-spacing:.04em}.ok{color:#62b69b}.wait{color:var(--accent)}.section{border-top:1px solid var(--line);padding:20px 0}.table{overflow-x:auto}table{border-collapse:collapse;width:100%;text-align:left;font-variant-numeric:tabular-nums}td,th{padding:11px 8px;border-bottom:1px solid var(--line);font-size:12px;white-space:nowrap}th{font-weight:500;color:var(--sub)}a:focus-visible{outline:2px solid var(--accent);outline-offset:3px}.actions{display:flex;gap:18px;align-items:center;flex-wrap:wrap}.eyebrow{font-size:11px;color:var(--accent);letter-spacing:1.5px}
</style></head><body><header><b>VETO</b><span class="eyebrow">FOUNDER</span><a href="/today">Back to TODAY</a></header><main>
<div class="eyebrow">SOVEREIGN</div><h1>System status</h1><p>Authenticated read-only checks · VPS Quant V3 · ${utc(h.observedAt)}</p>
<div class="grid"><div class="cell"><small>Quant API · authenticated</small>${check}</div><div class="cell"><small>Binance BTC perpetual · 1h history</small><strong>${esc(observed)}</strong><small>${esc(missing)}</small></div><div class="cell"><small>Execution authorization</small><strong>Disabled</strong><small>Internal data licence</small></div></div>
<section class="section"><h2>Macro receipt registry</h2><p>Last recorded provider receipts · period and received time in UTC.</p><div class="table"><table><thead><tr><th>Provider / series</th><th>Freshness</th><th>Period</th><th>Received</th></tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="section"><h2>Scope of verification</h2><p>API readiness confirms access to the required read-only database tables. History coverage is an independent check of 300 requested hourly intervals. Collector, Shadow study, backup, live order-flow and portfolio readiness require their own evidence.</p><div class="actions"><a href="/sovereign">Refresh checks</a><a href="/veto-charts">Open Terminal</a></div></section>
</main></body></html>`;
}

export async function sovereign(env) {
  return new Response(renderDiagnostics(await quantDiagnostics(env)),{headers:{
    "Content-Type":"text/html;charset=utf-8",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    "Cache-Control":"private,no-store"
  }});
}
