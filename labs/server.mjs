import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { authorize, config, verifySupabaseUser } from "./auth.mjs";
import { project, selectRegistry, renderRegistry } from "./registry.mjs";
import { missionProject, renderMission } from "./mission.mjs";
import { infrastructureProject, renderInfra } from "./infrastructure.mjs";
import { operationsProject, auditRoute, requireAudit, renderOperations } from "./operations.mjs";
import { vaultProject,renderVault } from "./vault.mjs";
import { capitalProject,renderCapital } from "./capital.mjs";
import { scienceProject,renderScience } from "./science.mjs";
import { laboratoryProject,renderLaboratory } from "./laboratories.mjs";
import { genomeProject,renderGenome } from "./genome.mjs";
import { verificationProject,renderVerification } from "./verification.mjs";
import { edgeProject,renderEdge } from "./edge.mjs";
import { worldProject,renderWorld } from "./world.mjs";
import { knowledgeProject,renderKnowledge } from "./knowledge.mjs";
import { researchProject,renderResearch } from "./autonomous.mjs";
import { collectiveProject,renderCollective } from "./collective.mjs";
import { simulationProject,renderSimulation } from "./simulation.mjs";
const css = `*{box-sizing:border-box}body{margin:0;background:#0A0A0C;color:#F5F5F6;font:15px system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:32px}header{border-bottom:1px solid #303036;padding-bottom:22px;margin-bottom:30px}small{color:#A1A1AA;letter-spacing:.08em}h1{font-size:clamp(28px,4vw,44px);margin:10px 0}h2{font-size:18px}p{line-height:1.6;color:#A1A1AA}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px}section{background:#19191D;border:1px solid #303036;border-radius:12px;padding:22px}strong{font-size:32px}.accent{border-left:4px solid #681A2B}footer{margin-top:30px}a{color:inherit}@media(prefers-color-scheme:light){body{background:#F5F5F6;color:#19191D}section{background:white;border-color:#D4D4D8}small,p{color:#52525B}header{border-color:#D4D4D8}}@media(max-width:600px){main{padding:18px}}`;
const styleHash = createHash("sha256").update(css).digest("base64");
const headers = {"cache-control":"no-store, private","pragma":"no-cache","x-content-type-options":"nosniff","x-frame-options":"DENY","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow, noarchive","content-security-policy":"default-src 'none'; style-src 'sha256-"+styleHash+"'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'","permissions-policy":"camera=(), microphone=(), geolocation=()"};
const loadReceipt = () => JSON.parse(readFileSync(new URL("./recovery/INVENTORY_RECEIPT.json", import.meta.url),"utf8"));
const loadRegistry = () => project(JSON.parse(readFileSync(new URL("./recovery/technology-snapshot.json",import.meta.url),"utf8")),JSON.parse(readFileSync(new URL("./recovery/frontier-recovery-index.json",import.meta.url),"utf8")));
const wrapRegistry = (body,ru) => '<!doctype html><html lang="'+(ru?"ru":"en")+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VETO LABS</title><style>'+css+'</style><main>'+body+'</main></html>';
const loadMission = () => missionProject(JSON.parse(readFileSync(new URL("./recovery/mission-snapshot.json",import.meta.url),"utf8")));
const loadInfrastructure = () => infrastructureProject(JSON.parse(readFileSync(new URL("./recovery/render-snapshot.json",import.meta.url),"utf8")));
const loadOperations = () => operationsProject(JSON.parse(readFileSync(new URL("./recovery/operations-ledger.json",import.meta.url),"utf8")));
const loadVault=()=>vaultProject(JSON.parse(readFileSync(new URL("./recovery/vault-index.json",import.meta.url),"utf8")));
const loadCapital=()=>capitalProject(JSON.parse(readFileSync(new URL("./recovery/capital-index.json",import.meta.url),"utf8")));
const loadScience=()=>scienceProject(JSON.parse(readFileSync(new URL("./recovery/science-index.json",import.meta.url),"utf8")));
const loadLaboratories=()=>laboratoryProject(JSON.parse(readFileSync(new URL("./recovery/laboratories-index.json",import.meta.url),"utf8")),loadRegistry());
const safeInt = n => Number.isSafeInteger(n) && n >= 0 ? String(n) : "N/A";
function render(receipt, ru) {
 const t = (en, r) => ru ? r : en;
 return '<!doctype html><html lang="'+(ru?"ru":"en")+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VETO LABS</title><style>'+css+'</style><main><header><small>VETO / LABS · CONFIDENTIAL</small><h1>'+t("Founder Command","Командный центр")+'</h1><p>'+t("Recovery snapshot · 2026-12-01 · not live telemetry","Снимок инвентаризации · 01.12.2026 · не текущая телеметрия")+'</p><a href="/?lang='+(ru?"en":"ru")+'">'+(ru?"English":"Русский")+'</a></header><div class="grid"><section class="accent"><small>'+t("BRANCHES","ВЕТКИ")+'</small><h2><strong>'+safeInt(receipt.branches?.unique)+'</strong></h2></section><section><small>PULL REQUESTS</small><h2><strong>'+safeInt(receipt.pullRequests?.unique)+'</strong></h2></section><section><small>'+t("RELEASE","РЕЛИЗ")+'</small><h2>HOLD</h2><p>'+t("No deployment authority","Нет полномочий на деплой")+'</p></section></div><section style=""><h2>'+t("Intellectual capital","Интеллектуальный капитал")+'</h2><p><a href="/mission">Mission Control</a> · <a href="/infrastructure">Infrastructure</a> · <a href="/release">Release Command</a> · <a href="/operations">Operations</a> · <a href="/security">Security</a> · <a href="/technologies">Technology Registry</a> · <a href="/research">Research Registry</a> · <a href="/data">Data Vault</a> · <a href="/rights">Data Rights</a> · <a href="/knowledge">Knowledge Vault</a> · <a href="/ip">IP Vault</a> · <a href="/models">Model Registry</a> · <a href="/library">Scientific Library</a> · <a href="/experiments">Experiment Memory</a> · <a href="/failures">Failure Intelligence</a> · <a href="/benchmark">Benchmark Center</a> · <a href="/protocol">Experiment Protocol</a> · <a href="/ai-lab">AI Laboratory</a> · <a href="/quant-lab">HELIX Quant</a> · <a href="/frontier">Frontier</a> · <a href="/genome">Financial Decision Genome</a> · <a href="/verification">Verification Network</a> · <a href="/edge">Financial Edge Discovery</a> · <a href="/world">Financial World Model</a> · <a href="/knowledge-graph">Knowledge Graph &amp; Market DNA</a> · <a href="/autonomous-research">Autonomous Research</a> · <a href="/collective">Collective Intelligence</a> · <a href="/simulation">Simulation &amp; Counterfactual</a> · Evidence · Failure Intelligence</p><p>'+t("Integration pending; no readiness claims.","Интеграция ожидается; готовность не подтверждена.")+'</p></section><footer><small>FOUNDER ONLY · READ ONLY · PHASE ZERO</small></footer></main></html>';
}
export function createApp({cfg = null, verifyUser = verifySupabaseUser, checkSession = null, receipt = loadReceipt, registry = loadRegistry, mission = loadMission, infrastructure = loadInfrastructure, operations = loadOperations, vault = loadVault, capital = loadCapital, science = loadScience, laboratories = loadLaboratories, audit = null, clock = Date.now} = {}) {
 const hits = new Map();
 return createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:12000}, async (req,res) => {
   const send = (status, body, type="text/plain; charset=utf-8") => {res.writeHead(status,{...headers,"content-type":type});res.end(body);};
   const now = clock(), ip = req.socket.remoteAddress || "unknown";
   for (const [k,v] of hits) if (v.until <= now) hits.delete(k);
   const h = hits.get(ip) || {count:0,until:now+60000};
   if (hits.size >= 1024 && !hits.has(ip)) return send(429,"Rate limited");
   h.count++; hits.set(ip,h);
   if (h.count > 60) return send(429,"Rate limited");
   if (req.method !== "GET") return send(405,"Method not allowed");
   const status = await authorize(req.headers.authorization,cfg,verifyUser,checkSession,now);
   let route="OTHER";
   try { route=auditRoute(new URL(req.url,"http://localhost").pathname); } catch {}
   if (!await requireAudit(audit,{event:"LABS_ACCESS",route,status,at:new Date(now).toISOString()})) return send(503,"Unavailable");
   if (status !== 200) return send(status,status===503?"Unavailable":"Access denied");
   try {
     const url = new URL(req.url,"http://localhost");
     if (url.pathname === "/") return send(200,render(receipt(),url.searchParams.get("lang")==="ru"),"text/html; charset=utf-8");
     if (url.pathname === "/mission") return send(200,wrapRegistry(renderMission(mission(),url.searchParams.get("lang")==="ru"),url.searchParams.get("lang")==="ru"),"text/html; charset=utf-8");
     if (url.pathname === "/infrastructure" || url.pathname === "/release") {
       const ru=url.searchParams.get("lang")==="ru";
       return send(200,wrapRegistry(renderInfra(infrastructure(),url.pathname==="/release",ru),ru),"text/html; charset=utf-8");
     }
     if (url.pathname === "/api/infrastructure") return send(200,JSON.stringify(infrastructure()),"application/json; charset=utf-8");
     if (url.pathname === "/api/release") return send(200,JSON.stringify(infrastructure().manifest),"application/json; charset=utf-8");
     if (url.pathname === "/operations" || url.pathname === "/security") {
       const ru=url.searchParams.get("lang")==="ru";
       return send(200,wrapRegistry(renderOperations(operations(),url.pathname==="/security",ru),ru),"text/html; charset=utf-8");
     }
     if (url.pathname === "/api/operations") return send(200,JSON.stringify(operations()),"application/json; charset=utf-8");
     if (url.pathname === "/api/security") {
       const x=operations();
       return send(200,JSON.stringify({previewStatus:x.previewStatus,gates:x.gates,durableAudit:"NOT_CONFIGURED",writeAuthority:false}),"application/json; charset=utf-8");
     }
     if (["/data","/rights","/knowledge"].includes(url.pathname)) {
       const ru=url.searchParams.get("lang")==="ru";
       return send(200,wrapRegistry(renderVault(vault(),url.pathname.slice(1),ru),ru),"text/html; charset=utf-8");
     }
     if (["/api/data","/api/rights","/api/knowledge"].includes(url.pathname)) {
       const x=vault(),k={"/api/data":"datasets","/api/rights":"rights","/api/knowledge":"knowledge"}[url.pathname];
       return send(200,JSON.stringify({observedDate:x.observedDate,scope:x.scope,entries:x[k],live:false,writeAuthority:false}),"application/json; charset=utf-8");
     }
     if (["/ip","/models","/library","/experiments","/failures"].includes(url.pathname)) {
       const ru=url.searchParams.get("lang")==="ru";
       return send(200,wrapRegistry(renderCapital(capital(),url.pathname.slice(1),ru),ru),"text/html; charset=utf-8");
     }
     if (["/api/ip","/api/models","/api/library","/api/experiments","/api/failures"].includes(url.pathname)) {
       const x=capital(),k=url.pathname.slice(5);
       return send(200,JSON.stringify({observedDate:x.observedDate,scope:x.scope,entries:x[k],live:false,writeAuthority:false}),"application/json; charset=utf-8");
     }
     if (["/benchmark","/protocol"].includes(url.pathname)) {
       const ru=url.searchParams.get("lang")==="ru";
       return send(200,wrapRegistry(renderScience(science(),url.pathname.slice(1),ru),ru),"text/html; charset=utf-8");
     }
     if (url.pathname === "/api/science") return send(200,JSON.stringify(science()),"application/json; charset=utf-8");
     if (["/ai-lab","/quant-lab","/frontier"].includes(url.pathname)) {
       const ru=url.searchParams.get("lang")==="ru",kind={"/ai-lab":"ai","/quant-lab":"helix","/frontier":"frontier"}[url.pathname];
       return send(200,wrapRegistry(renderLaboratory(laboratories(),kind,ru),ru),"text/html; charset=utf-8");
     }
     if (url.pathname === "/genome") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderGenome(genomeProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/verification") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderVerification(verificationProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/edge") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderEdge(edgeProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/world") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderWorld(worldProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/knowledge-graph") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderKnowledge(knowledgeProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/autonomous-research") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderResearch(researchProject(registry(),science()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/collective") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderCollective(collectiveProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/simulation") { const ru=url.searchParams.get("lang")==="ru"; return send(200,wrapRegistry(renderSimulation(simulationProject(registry()),ru),ru),"text/html; charset=utf-8"); }
     if (url.pathname === "/api/simulation") return send(200,JSON.stringify(simulationProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/collective") return send(200,JSON.stringify(collectiveProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/autonomous-research") return send(200,JSON.stringify(researchProject(registry(),science())),"application/json; charset=utf-8");
     if (url.pathname === "/api/knowledge-graph") return send(200,JSON.stringify(knowledgeProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/world") return send(200,JSON.stringify(worldProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/edge") return send(200,JSON.stringify(edgeProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/verification") return send(200,JSON.stringify(verificationProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/genome") return send(200,JSON.stringify(genomeProject(registry())),"application/json; charset=utf-8");
     if (url.pathname === "/api/laboratories") return send(200,JSON.stringify(laboratories()),"application/json; charset=utf-8");
     if (url.pathname === "/api/mission") return send(200,JSON.stringify(mission()),"application/json; charset=utf-8");
     if (url.pathname === "/api/inventory") {
       const r = receipt();
       return send(200,JSON.stringify({observedDate:r.observedDate,branches:r.branches?.unique,pullRequests:r.pullRequests?.unique,status:"PARTIAL",live:false}),"application/json; charset=utf-8");
     }
     if (url.pathname === "/api/technologies" || url.pathname.startsWith("/api/technologies/") || url.pathname === "/api/research") {
       const data=selectRegistry(registry(),url.pathname);
       return data ? send(200,JSON.stringify(data),"application/json; charset=utf-8") : send(404,"Not found");
     }
     if (url.pathname === "/technologies" || url.pathname.startsWith("/technologies/") || url.pathname === "/research") {
       const ru=url.searchParams.get("lang")==="ru", body=renderRegistry(registry(),url.pathname,ru);
       return body ? send(200,wrapRegistry(body,ru),"text/html; charset=utf-8") : send(404,"Not found");
     }
     return send(404,"Not found");
   } catch { return send(503,"Unavailable"); }
 });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 // No hosted session verifier is approved yet. Real startup remains fail-closed.
 // No browser login, token exchange, or deployment is enabled by this tranche.
 const cfg = config(process.env);
 createApp({cfg}).listen(Number(process.env.PORT||8787),"127.0.0.1");
}
