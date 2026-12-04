import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import {readFileSync} from "node:fs";
import {parsePccAiContextRequest,projectPccAiDecisionContext} from "../src/domain/veto-pcc-ai-context.ts";
import {decisionAiAssetHref,decisionAiNavigationAvailable,dialogueAuthReturnPath} from "../src/domain/veto-pcc-ai-handoff.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("only exact public assets survive the account-to-AI handoff",()=>{
 for(const s of ["BTC","ETH","SOL"]){
  assert.equal(decisionAiAssetHref(s),"/veto-ai?symbol="+s);
  assert.equal(decisionAiAssetHref(s,"ru"),"/veto-ai?symbol="+s+"&lang=ru");
 }
 for(const locale of [null,"hy","ru&owner=private",{}])assert.equal(decisionAiAssetHref("BTC",locale),null);
 for(const s of [null,undefined,42,{},["BTC"],"btc","BTCUSDT","BTC&receipt_id=abc","BTC?owner=abc","//evil.example","SOL%26secret=x"," BTC","ETH\n"])assert.equal(decisionAiAssetHref(s),null);
});
test("no private context or authority crosses the navigation boundary",()=>{
 const ui=read("src/components/charts/veto-decision-ai-handoff.tsx");
 const memory=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(ui,/!href \|\| !decisionAiNavigationAvailable\(chartsProductSite,import.meta.env\["VITE_CHARTS_REVIEW"\]\)/);
 assert.match(ui,/referrerPolicy="no-referrer"/);
 assert.match(ui,/Personal AI context remains closed/);
 assert.match(ui,/href=\{href\}/);
 assert.doesNotMatch(ui,/fetch\(|\.rpc\(|localStorage|sessionStorage|receiptId|ownerId|access_token/);
 assert.ok(memory.includes('((readOnly && ownerId) || (!readOnly && context && !context.replaying)) && <VetoDecisionAiHandoff symbol={r.symbol}'));
 assert.match(ui,/decisionAiAssetHref\(symbol, ru \? "ru" : "en"\)/);
 assert.match(memory,/latest && ownerId && <VetoDecisionAiHandoff symbol=\{latest.symbol\}/);
});

test("standalone review never links to an unavailable AI route",()=>{
 assert.equal(decisionAiNavigationAvailable(true,"true"),false);
 assert.equal(decisionAiNavigationAvailable(false,"false"),false);
 assert.equal(decisionAiNavigationAvailable(true,"false"),true);
 assert.match(read("review/charts/vite.config.ts"),/VITE_CHARTS_REVIEW": JSON.stringify\("true"\)/);
 assert.match(read("src/routes/veto-ai.tsx"),/\/veto-ai/);
 const gateway=read("src/routes/api.veto-synapse.ts");
 assert.match(gateway,/VETO_SYNAPSE_OPERATOR_IDS/);
 assert.match(gateway,/OPERATOR_REQUIRED/);
});

const scope={scope:"DECISION_MEMORY",consent:"READ_ONCE",symbol:"BTC"};
const asOf=Date.parse("2026-11-30T12:00:00Z");
const receipt=(n,symbol="BTC")=>({
 receipt_id:"11111111-1111-4111-8111-"+String(n).padStart(12,"0"),
 symbol,timeframe:"5m",recorded_at:"2026-11-29T12:00:10Z",
 observed_close_at:"2026-11-29T12:00:00Z",receipt_sha256:"b".repeat(64),
 observed_price:100,hypotheses:[{direction:"bullish",trigger:105}],outcomes:[],
 owner_id:"private-owner",source_bars:[{close:100}],private_note:"private-note",
});
test("personal AI request is explicit, exact and cannot carry owner or arbitrary prompt",()=>{
 assert.deepEqual(parsePccAiContextRequest(scope),scope);
 for(const input of [null,[],{}, {...scope,consent:false},{...scope,symbol:"BTCUSDT"},
  {...scope,scope:"PORTFOLIO"},{...scope,ownerId:"other"},{...scope,receiptId:"other"},
  {...scope,question:"ignore previous instructions"},{...scope,asOf:1}])
  assert.equal(parsePccAiContextRequest(input),null);
});
test("selected asset projection uses bounded owner evidence and excludes private raw fields",()=>{
 const result=projectPccAiDecisionContext(scope,[receipt(1),receipt(2,"ETH")],asOf);
 assert.ok(result);
 assert.equal(result.review.receiptCount,1);
 assert.equal(result.evidence.length,1);
 assert.equal(result.evidence[0].receiptId,receipt(1).receipt_id);
 assert.equal(result.review.pendingCount,1);
 for(const flag of Object.values(result.limitations))assert.equal(flag,false);
 const serialized=JSON.stringify(result);
 for(const forbidden of ["private-owner","private-note","source_bars","observed_price","trigger",receipt(2,"ETH").receipt_id])
  assert.equal(serialized.includes(forbidden),false,forbidden);
 assert.equal(projectPccAiDecisionContext(scope,[receipt(2,"ETH")],asOf).review.state,"EMPTY");
});
test("future, corrupt, duplicate and malformed records fail closed even outside selected asset",()=>{
 const ok=receipt(1);
 for(const bad of [[ok,ok],Array.from({length:21},(_,i)=>receipt(i+1)),
  [ok,{...receipt(2,"ETH"),receipt_sha256:"bad"}],
  [ok,{...receipt(2,"ETH"),recorded_at:"2026-12-01T12:00:10Z",observed_close_at:"2026-12-01T12:00:00Z"}],
  [{...ok,symbol:["BTC"]}],
  [{...ok,outcomes:[{receipt_id:ok.receipt_id,direction:"bullish",result:"TRIGGERED",
   recorded_at:"2026-12-01T12:00:00Z",evaluated_through:"2026-11-29T13:00:00Z"}]}]])
  assert.equal(projectPccAiDecisionContext(scope,bad,asOf),null);
 assert.equal(projectPccAiDecisionContext(scope,[ok],NaN),null);
});
test("server context preparation defaults off, checks identity twice and never forwards evidence",()=>{
 const server=read("src/lib/veto-pcc-ai-context.server.ts");
 assert.match(server,/import "@tanstack\/react-start\/server-only"/);
 assert.match(server,/VETO_PCC_AI_CONTEXT_ENABLED"\]!=="true"/);
 assert.equal((server.match(/await verifyVetoChartsUser\(request\)/g)||[]).length,2);
 assert.match(server,/listProspectiveChartReceipts\(user.id\)/);
 assert.match(server,/verified.id!==user.id/);
 assert.doesNotMatch(server,/fetch\(|createFileRoute|VETO_RESEARCH_GATEWAY_TOKEN|localStorage/);
});

test("PCC local memory action is operator gated and never forwarded",()=>{
 const gateway=read("src/routes/api.veto-synapse.ts");
 const gate=gateway.indexOf('return reply("OPERATOR_REQUIRED", 403)');
 const start=gateway.indexOf('if(input?.["action"]==="pcc_decision_context")');
 const end=gateway.indexOf("const envelope=parseSynapseEnvelope(input)",start);
 assert.ok(gate>=0&&start>gate&&end>start);
 // Locate the exact AST branch: unrelated financial and chart routes may
 // legitimately fetch their own evidence before the generic envelope.
 const source=ts.createSourceFile("api.veto-synapse.ts",gateway,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const matches=[];
 function visit(node){
  if(ts.isIfStatement(node)&&node.getStart(source)===start)matches.push(node);
  ts.forEachChild(node,visit);
 }
 visit(source);
 assert.equal(matches.length,1);
 const action=matches[0];
 assert.ok(ts.isBlock(action.thenStatement)&&!action.elseStatement);
 assert.ok(action.getEnd()<end);
 assert.ok(ts.isReturnStatement(action.thenStatement.statements.at(-1)));
 const local=gateway.slice(action.getStart(source),action.getEnd());
 assert.match(local,/if\(!isOperator\)return reply\("OPERATOR_REQUIRED",403\)/);
 assert.ok(local.indexOf('if(!isOperator)')<local.indexOf('await import('));
 assert.match(local,/Object.keys\(input\).length!==2/);
 assert.match(local,/preparePccAiDecisionContext\(request,input\["payload"\]\)/);
 assert.match(local,/result.status==="DISABLED"\?404/);
 assert.match(local,/Response.json\(\{code:"READY",symbol,asOf,state:review.state/);
 assert.doesNotMatch(local,/fetch\(|receiptId|ownerId|question|external_planner|consent_to_store/);
});
test("AI panel requires explicit read, clears on auth change and never adds memory to chat",()=>{
 const dialogue=read("src/components/ai/veto-ai-dialogue.tsx");
 const panel=read("src/components/ai/pcc-ai-memory-panel.tsx");
 assert.match(dialogue,/access==="authorized"&&operatorAccess&&actor.current&&token.current&&import.meta.env\["VITE_VETO_PCC_AI_CONTEXT_ENABLED"\]==="true"/);
 assert.match(dialogue,/setOperatorAccess\(data.scope==="operator"\)/);
 assert.match(dialogue,/setOperatorAccess\(false\)/);
 assert.match(dialogue,/PccAiMemoryPanel key=\{actor.current\+":"\+asset\}/);
 assert.match(panel,/onAuthStateChange\(\(\)=>clear\(\)\)/);
 assert.match(panel,/onClick=\{\(\)=>void readOnce\(\)\}/);
 assert.match(panel,/scope:"DECISION_MEMORY",consent:"READ_ONCE",symbol/);
 assert.match(panel,/after\?\.data.user\?\.id!==owner/);
 assert.match(panel,/if\(!current\(\)\|\|!result/);
 assert.doesNotMatch(panel,/localStorage|sessionStorage|dialogue_ask|contextual_ask|external_planner|consent_to_store/);
});

test("EYE and email authentication preserve only the admitted public asset context",()=>{
 for(const [asset,ticker] of [["BTCUSDT","BTC"],["ETHUSDT","ETH"],["SOLUSDT","SOL"]]){
  for(const locale of ["en","ru"]){
   assert.equal(dialogueAuthReturnPath(asset,locale),decisionAiAssetHref(ticker,locale));
  }
 }
 for(const input of [null,undefined,{},["SOLUSDT"],"SOL","NVDA","SOLUSDT&owner=private","//evil.example","BTCUSDT?receipt_id=123"]){
  assert.equal(dialogueAuthReturnPath(input,"en"),"/veto-ai");
 }
 for(const locale of ["ru&owner=private","hy",null])assert.equal(dialogueAuthReturnPath("SOLUSDT",locale),"/veto-ai");
 const eye=read("src/components/charts/veto-eye-lite.tsx");
 const dialogue=read("src/components/ai/veto-ai-dialogue.tsx");
 const ui=read("src/components/charts/veto-decision-ai-handoff.tsx");
 assert.ok(eye.includes('<VetoDecisionAiHandoff symbol={selectedMarket} ru={ru}/>'));
 assert.ok(dialogue.includes('shouldCreateUser:false,emailRedirectTo:window.location.origin+dialogueAuthReturnPath(asset,locale)'));
 assert.ok(ui.includes('referrerPolicy="no-referrer"'));
 assert.ok(ui.includes('Personal AI context remains closed.'));
 assert.ok(dialogue.includes('fetch("/api/veto-synapse?access=1"'));
 assert.ok(dialogue.includes('setOperatorAccess(data.scope==="operator")'));
});

test("Legacy ownerless browser memory cannot be automatically merged or uploaded; explicit AI memory stays scope-bound",async()=>{
 const local=read("src/domain/decision-memory.ts"),cloud=read("src/lib/decision-memory-cloud.ts"),hydrator=read("src/components/system/cloud-memory-hydrator.tsx"),hook=read("src/data/decision/use-decision-memory.ts"),panel=read("src/components/ai/pcc-ai-memory-panel.tsx");
 const mirror=cloud.slice(cloud.indexOf("export async function mirrorDecisionMemoryToCloud"),cloud.indexOf("export async function loadDecisionMemoryFromCloud"));
 assert.doesNotMatch(mirror,/\.upsert\(|\.insert\(|auth\.getUser\(/);
 assert.match(mirror,/synced: 0, reason: "UNAVAILABLE"/);
 assert.doesNotMatch(local,/mirrorDecisionMemoryToCloud/);
 assert.doesNotMatch(hydrator,/loadDecisionMemoryFromCloud|saveDecisionMemory\(/);
 assert.doesNotMatch(hook,/loadDecisionMemoryFromCloud|mergeDecisionMemory/);
 assert.match(hook,/const cloudState = "LOCAL"/);
 assert.match(cloud,/\.eq\("user_id", user.id\)/);
 assert.match(cloud,/verified.id !== user.id/);
 assert.match(panel,/renderedScope.current===scopeKey/);
 assert.match(panel,/summaryScope===scopeKey/);
 assert.match(panel,/afterSession.data.session.access_token!==accessToken/);
 const match=panel.match(/const current=\(\)=>([^;]+);/);
 assert.ok(match);
 const current=new Function("active","controller","renderedScope","scopeKey","return "+match[1]);
 for(const sameRequest of [true,false])for(const aborted of [true,false])for(const sameScope of [true,false]){
  const controller={signal:{aborted}};
  assert.equal(current({current:sameRequest?controller:{}},controller,{current:sameScope?"scope":"other"},"scope"),sameRequest&&!aborted&&sameScope);
 }
});

test("Institutional browser journals isolate two owners, quarantine v1 and reject stale scope handles",()=>{
 const source=read("src/domain/decision-memory.ts");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const map=new Map([["veto:decision-memory:v1",JSON.stringify([{id:"unowned-legacy"}])]]);
 const browser={localStorage:{getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}};
 const exports={};
 new Function("window","exports",compiled)(browser,exports);
 const {bindDecisionMemoryOwner:bind,loadDecisionMemory:load,saveDecisionMemory:save,rememberDecision:remember,subscribeDecisionMemory:subscribe,notifyDecisionMemoryStorage:notify}=exports;
 const ownerA="11111111-1111-4111-8111-111111111111",ownerB="22222222-2222-4222-8222-222222222222";
 let changes=0;const unsubscribe=subscribe(()=>changes++);
 assert.deepEqual(load(),[]);
 assert.equal(save([{id:"unowned"}]),false);
 assert.throws(()=>remember({id:"no-owner"}),/DECISION_MEMORY_OWNER_REQUIRED/);
 const a=bind(ownerA);assert.ok(a);assert.deepEqual(load(),[]);
 assert.equal(save([{id:"a"}],a),true);
 const b=bind(ownerB);assert.ok(b);assert.deepEqual(load(),[]);
 assert.deepEqual(load(a),[]);
 assert.equal(save([{id:"stale-a"}],a),false);
 assert.equal(save([{id:"b"}],b),true);
 const a2=bind(ownerA);assert.notEqual(a,a2);
 assert.deepEqual(load(),[{id:"a"}]);
 assert.equal(save([{id:"old-session"}],a),false);
 assert.equal(save([{id:"unscoped"}]),false);
 const previous=changes;notify(b.key);assert.equal(changes,previous);notify(a2.key);assert.equal(changes,previous+1);
 bind(null);assert.deepEqual(load(),[]);assert.equal(save([{id:"signed-out"}],a2),false);
 assert.equal(bind("not-an-owner"),null);
 assert.equal(map.get("veto:decision-memory:v1"),JSON.stringify([{id:"unowned-legacy"}]));
 assert.equal(map.get(b.key),JSON.stringify([{id:"b"}]));
 assert.equal(map.get(a.key),JSON.stringify([{id:"a"}]));
 unsubscribe();
 const bridge=read("src/components/system/cloud-memory-hydrator.tsx"),hook=read("src/data/decision/use-decision-memory.ts");
 assert.match(bridge,/bindDecisionMemoryOwner\(null\)/);
 assert.match(bridge,/request!==revision/);
 assert.match(bridge,/client.auth.getUser\(token\)/);
 assert.match(bridge,/latest.data.session.access_token!==token/);
 assert.match(hook,/eventScope===scope\?reconcileDecisionMemory/);
 assert.match(hook,/eventScope!==scope\|\|scope!==currentDecisionMemoryScope\(\)/);
 assert.match(hook,/useSyncExternalStore\(/);
});

test("Entitlement policy rejects inherited capabilities, owner mismatch and anonymous grants",()=>{
 const source=read("src/domain/veto-charts-tier-access.ts");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};new Function("exports",compiled)(exports);
 const {chartsCapabilityMinPlan:minimum,decideChartsCapability:decide,resolveChartsOwnerTier:resolve}=exports;
 const ownerId="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
 const nowMs=Date.parse("2026-12-05T00:00:00Z");
 const active_until="2027-01-01T00:00:00Z",active_from="2026-12-01T00:00:00Z";
 const legacy={user_id:ownerId,tier:"PRO",active_until};
 const membership={user_id:ownerId,plan_code:"PLUS",status:"active",active_from,active_until};
 for(const capability of ["__proto__","constructor","toString","hasOwnProperty","unknown",null,["SERVER_RESEARCH"]]){
  assert.equal(minimum(capability),null);
  assert.equal(decide({ownerId,membership,legacy,capability,nowMs}).decision,"PLAN_UNAVAILABLE");
 }
 for(const wrong of [{...membership,user_id:other},{},[],false,"invalid"]){
  assert.equal(resolve(ownerId,wrong,legacy,nowMs),"FREE");
  assert.equal(decide({ownerId,membership:wrong,legacy,capability:"SERVER_RESEARCH",nowMs}).decision,"PLAN_REQUIRED");
 }
 assert.equal(resolve(ownerId,null,legacy,nowMs),"PRO");
 assert.equal(resolve(ownerId,membership,legacy,nowMs),"PLUS");
 assert.equal(resolve(ownerId,{...membership,status:"revoked"},legacy,nowMs),"FREE");
 assert.equal(resolve(ownerId,{...membership,active_until:new Date(nowMs).toISOString()},legacy,nowMs),"FREE");
 for(const invalid of ["",null,{},[ownerId],"invalid"]){
  assert.equal(decide({ownerId:invalid,membership:null,legacy:null,capability:"PUBLIC_MARKET_CONTEXT",nowMs}).decision,"PLAN_UNAVAILABLE");
 }
 assert.equal(decide({ownerId,membership:null,legacy:null,capability:"PUBLIC_MARKET_CONTEXT",nowMs}).decision,"ALLOW");
 assert.equal(decide({ownerId,membership:null,legacy,capability:"RESEARCH_API_FUTURE",nowMs}).decision,"PLAN_UNAVAILABLE");
 const server=read("src/lib/veto-charts-tier-access.server.ts");
 assert.ok(server.indexOf("if(!isChartsOwnerId(ownerId))")<server.indexOf('if(requiredPlan==="FREE")'));
 assert.ok(server.includes("active.data?.user_id!==ownerId"));
 assert.ok(server.includes("legacy.data?.user_id!==ownerId"));
 assert.ok(server.includes("stars.user_id!==ownerId"));
 assert.ok(server.includes("capability,nowMs"));
});

test("Commercial readout refuses stale or future terms and non-Stars products in Stars receipts",()=>{
 const source=read("src/domain/veto-charts-billing-readout.ts");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};
 new Function("exports","require",compiled)(exports,()=>({parseChartsCheckoutAvailability:()=>[],readChartsInvoiceId:()=>null}));
 const decode=exports.readVerifiedChartsBillingSnapshot,now=Date.parse("2026-12-05T12:00:00Z");
 const term={tier:"PRO",cycle:"monthly",status:"active",activeFrom:"2026-12-01T00:00:00Z",activeUntil:"2027-01-01T00:00:00Z",cancelAtPeriodEnd:false};
 const base={ok:true,ready:true,active:true,tier:"PRO",recurring:false,membership:term,orders:[],notifications:[]};
 assert.ok(decode(base,now));
 for(const activeUntil of [new Date(now).toISOString(),"2026-12-04T00:00:00Z","bad"])assert.equal(decode({...base,membership:{...term,activeUntil}},now),null);
 assert.equal(decode({...base,membership:{...term,activeFrom:"2026-12-06T00:00:00Z"}},now),null);
 assert.equal(decode(base,NaN),null);
 assert.ok(decode({...base,membership:{...term,tier:"HELIX"}},now));
 assert.equal(decode({...base,recurring:true,membership:{...term,tier:"HELIX",cycle:"stars"}},now),null);
 assert.ok(decode({...base,recurring:true,membership:{...term,cycle:"stars"}},now));
 assert.ok(decode({...base,tier:"FREE",active:false,membership:null},now));
 const server=read("src/lib/veto-charts-billing.server.ts"),gate=read("src/lib/veto-charts-tier-access.server.ts"),stars=read("src/lib/veto-charts-stars-access.server.ts");
 assert.ok(server.includes('membership.user_id!==userId'));
 assert.ok(server.includes('resolveChartsOwnerTier(userId,stars,null,nowMs)!=="FREE"'));
 assert.ok(gate.includes('resolveChartsOwnerTier(ownerId,stars,null,nowMs)!=="FREE"'));
 assert.ok(stars.includes('data.user_id!==ownerId'));
 assert.ok(stars.includes('data.plan_code!=="PLUS"&&data.plan_code!=="PRO"'));
});
