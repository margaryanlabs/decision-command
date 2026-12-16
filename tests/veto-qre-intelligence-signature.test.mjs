import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {intelligenceDisplayLabel as label} from "../src/domain/veto-intelligence-display.mjs";
test("signature labels cover decisions, session states, assumptions, revision comparisons and blind findings",()=>{
 const codes=["UP","DOWN","RANGE","NEUTRAL","WAIT","CONTINUE_RESEARCH","NO_TRADE","FINISHED","EXPIRED","CONTEXT_CHANGED","CAPACITY","ACTIVE","NO_DIRECTIONAL_HYPOTHESIS","INCONCLUSIVE_RANGE","DIRECTION_CONSISTENT","DIRECTION_CONFLICT","NOT_NEW_EVIDENCE","NO_PRIOR_DIRECTIONAL_HYPOTHESIS","UNCHANGED_DIRECTIONAL_RELATION","NEW_DIRECTIONAL_CONFLICT","NEW_DIRECTIONAL_CONSISTENCY","BECAME_INCONCLUSIVE","RANGE_NOT_DIRECTION","REPLAY_ONLY","VIEW_BEHIND_ANALYSIS","BROKEN_OBJECT","UNCONFIRMED_OBJECT","OPPOSING_BOS","SHIFT_CANDIDATE"];
 for(const code of codes){
  assert.notEqual(label(code,false),code);
  assert.match(label(code,true),/[А-Яа-яЁё]/);
 }
 for(const v of [null,undefined,""]){assert.equal(label(v,true),"—");assert.equal(label(v,false),"—");}
 assert.equal(label("FUTURE_RECEIPT_STATE",true),"FUTURE_RECEIPT_STATE");
 assert.equal(label("constructor",false),"constructor");
 assert.equal(label("NEW_DIRECTIONAL_CONFLICT",true),"Новое противоречие направления");
});
test("signature stays presentation-only, reports actual coverage and respects reduced motion",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const fusion=read("src/components/charts/veto-copilot-eye-context.tsx"),report=read("src/components/charts/veto-copilot-decision-report.tsx"),panel=read("src/components/charts/veto-charts-context-panel.tsx"),css=read("src/components/charts/veto-intelligence-signature.css");
 assert.ok(fusion.includes('src="/veto-mark.svg"'));
 assert.ok(fusion.includes('fusion.ma.sections.filter(s=>s.state==="OBSERVED").length+"/3":"—"'));
 assert.ok(fusion.includes('busy&&<p role="status"'));
 assert.ok(fusion.includes('disabled={staticReview||!key||busy}'));
 assert.ok(fusion.includes('MA is not a causal explanation or trade signal'));
 assert.ok(report.includes('JSON.stringify(current,null,2)'));
 assert.ok(report.includes('label(revision.comparison)'));
 assert.ok(report.includes('Directional consistency is not forecast validation'));
 assert.ok(panel.includes('import "./veto-intelligence-signature.css";'));
 assert.ok(css.includes('var(--v19-text'));
 assert.ok(css.includes('data-theme="light"'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
 assert.ok(css.includes('min-height:var(--veto-ds-research-touch,44px)'));
 assert.ok(css.includes('160ms'));
 assert.ok(css.includes('focus-visible'));
});

test("CoPilot keeps native Ask accessible before advanced tools without remounting collapsed sessions",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const panel=read("src/components/charts/veto-charts-context-panel.tsx"),css=read("src/components/charts/veto-intelligence-signature.css");
 const ask=panel.slice(panel.indexOf('        {space === "charts" && tab === "ask" && ('),panel.indexOf('<footer className="v10-panel-footer">'));
 assert.ok(ask.indexOf('className="v10-composer"')<ask.indexOf('className="v10-transcript vsi-native-transcript"'));
 assert.ok(ask.indexOf('className="v10-transcript vsi-native-transcript"')<ask.indexOf('className="vsi-tools"'));
 for(const [group,components] of Object.entries({ai:["VetoCopilotModes"],evidence:["VetoCopilotEyeContext"],research:["VetoCopilotResearchSession","VetoCopilotScenarioComparison","VetoCopilotBlindSpots"],observer:["VetoCopilotObserver","VetoCopilotWatchIntent"]})){
  const start=ask.indexOf('data-vsi-tool-group="'+group+'"'),end=ask.indexOf("</details>",start);
  assert.ok(start>=0&&end>start);
  const section=ask.slice(start,end);
  assert.ok(section.includes("<summary>"));
  for(const component of components){assert.ok(section.includes("<"+component+" "));assert.equal(ask.split("<"+component+" ").length,2);}
 }
 assert.ok(ask.includes("<VetoCopilotResearchSession key={copilotOwnerKey}"));
 assert.ok(ask.includes("<VetoCopilotObserver key={copilotOwnerKey}"));
 assert.ok(ask.includes("<VetoCopilotWatchIntent key={copilotOwnerKey}"));
 assert.ok(ask.includes('key={copilotOwnerKey+":"+(context.replaying?"replay":"live")+":"+copilotPointNonce}'));
 assert.ok(ask.includes('!context.replaying&&copilotProjection.status==="READY_LOCAL"'));
 assert.ok(ask.includes('submitAndReveal(input,"scroll")'));
 assert.ok(ask.includes('submitAndReveal(q,"focus")'));
 assert.ok(ask.includes('Rule-based mode · LLM not connected'));
 assert.ok(panel.includes('if(!reveal)return;'));
 assert.ok(panel.includes('revealAskAnswer.current=null;'));
 assert.ok(panel.includes('if(reveal==="focus")answer?.focus({preventScroll:true})'));
 assert.ok(panel.includes('answer?.scrollIntoView({block:"nearest",behavior:"auto"})'));
 assert.ok(css.includes('.v10-panel[data-v46-tab="ask"] .v10-composer{position:relative;bottom:auto'));
 assert.ok(css.includes('details.vsi-tool-group[open]>summary::after'));
 assert.ok(css.includes('prefers-reduced-motion:reduce'));
});

test("Premium market brief connects existing AA AC MA AI chapters and discloses historical scope",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const panel=read("src/components/charts/veto-charts-context-panel.tsx");
 const css=read("src/components/charts/veto-chart-design-recovery.css");
 const nav=panel.slice(panel.indexOf('<nav className="vcd-intelligence-path"'),panel.indexOf('</nav>',panel.indexOf('<nav className="vcd-intelligence-path"')));
 for(const [step,tab] of Object.entries({aa:"overview",ac:"structure",ma:"context",ai:"ask"})){
  assert.ok(nav.includes('data-vcd-intelligence-step="'+step+'"'));
  assert.ok(nav.includes('onClick={()=>setTab("'+tab+'")}'));
 }
 const expr=panel.match(/const briefBehindLatest=([^;]+);/);
 assert.ok(expr);
 const behind=new Function("context","return "+expr[1]);
 for(const replaying of [true,false])for(const visible of [null,100,200,300])for(const latest of [null,100,200,300]){
  const ctx={replaying,visibleWindow:visible===null?null:{lastCloseTime:visible},result:{lastCloseTime:latest}};
  assert.equal(behind(ctx),!replaying&&visible!==null&&latest!==null&&visible<latest);
 }
 assert.ok(panel.includes('data-vcd-brief-scope="latest-not-visible"'));
 assert.ok(panel.includes('(!recoveryLayout||ready)&&(["resistance_zone", "support_zone"]'));
 assert.ok(panel.includes('Boundaries withheld until the source is verified.'));
 assert.ok(css.includes('.vcd-intelligence-path>button:focus-visible'));
 assert.ok(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
 assert.ok(css.includes('.vcd-intelligence-path{grid-template-columns:minmax(0,1fr)}'));
});

test("Decision chapter navigation distinguishes scenario browsing, tracking and Watch setup",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const shell=read("src/components/charts/veto-charts-experience.tsx");
 const cockpit=read("src/components/charts/veto-decision-cockpit.tsx");
 const css=read("src/components/charts/veto-chart-design-recovery.css");
 const context=read("src/components/charts/veto-charts-context-panel.tsx");
 const open=shell.slice(shell.indexOf("const openTab ="),shell.indexOf("function askSelectedCandle"));
 assert.ok(open.includes('next==="scenarios"'));
 assert.ok(open.includes('setDecisionChapter("scenarios")'));
 const follow=shell.slice(shell.indexOf("const followDecisionScenario ="),shell.indexOf("const askAboutReplay"));
 assert.ok(follow.indexOf('openTab("scenarios")')<follow.indexOf('setDecisionChapter("watch")'));
 assert.ok(follow.includes('candidate.contextKey!==chartSliceKey(context)'));
 assert.ok(shell.includes('onTrackOpened:()=>setDecisionChapter("watch")'));
 assert.ok(shell.includes('onWatch={() => { openTab("scenarios"); if(designActive)setDecisionChapter("watch");'));
 const snippet=cockpit.match(/if\(currentTrack\?\.scenario\.id===item\.id\)\{onTrackOpened\?\.\(\);return;\}\s+const next = trackChartSetup\(context, item, sliceKey\);\s+if \(next\)\{setTracked\(next\);onTrackOpened\?\.\(\);\}/);
 assert.ok(snippet);
 for(const existing of [true,false])for(const valid of [true,false]){
  let opens=0,saves=0,calls=0;
  new Function("currentTrack","item","trackChartSetup","context","sliceKey","setTracked","onTrackOpened",snippet[0])(existing?{scenario:{id:"a"}}:null,{id:"a"},()=>{calls++;return valid?{scenario:{id:"a"}}:null;},{}, "slice",()=>saves++,()=>opens++);
  assert.equal(opens,existing||valid?1:0);
  assert.equal(saves,!existing&&valid?1:0);
  assert.equal(calls,existing?0:1);
 }
 assert.ok(cockpit.includes('className="vdc-observation-history"'));
 assert.ok(cockpit.includes('className="vdc-historical-proof"'));
 assert.ok(css.includes('[data-vcd-decision-chapter]:not([data-vcd-decision-chapter="watch"]) .vdc-observation-history{display:none}'));
 assert.ok(css.includes('[data-vcd-decision-chapter]:not([data-vcd-decision-chapter="evidence"]) .vdc-historical-proof{display:none}'));
 assert.ok(context.includes('resolveChartScenarioWatchPrefill('));
 assert.ok(cockpit.includes('data-trade-authorized="false"'));
});

test("LIVE REST receipts fail closed offline or hidden and never renew expired source stamps",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const futures=read("src/components/charts/veto-binance-futures-context.tsx");
 const cex=read("src/components/charts/veto-charts-cex-flow.tsx");
 const active=futures.match(/const active=(enabled&&[^;]+);/);
 assert.ok(active);
 const gate=new Function("enabled","document","navigator","return "+active[1]);
 for(const enabled of [true,false])for(const visibilityState of ["visible","hidden"])for(const onLine of [true,false]){
  assert.equal(gate(enabled,{visibilityState},{onLine}),enabled&&visibilityState==="visible"&&onLine);
 }
 const expr=futures.match(/function fresh<T>\([^\n]+\{\n\s*return ([\s\S]+?);\n\}/);
 assert.ok(expr);
 const fresh=new Function("part","now","BINANCE_CONTEXT_MAX_AGE_MS","return "+expr[1]);
 const now=100000, max=30000;
 for(const state of ["VERIFIED","UNAVAILABLE"])for(const observedAt of [null,0,NaN,Infinity,69999,70000,99999,100000,100001,99999.5]){
  const data={price:1};
  assert.equal(fresh({state,observedAt,data},now,max),state==="VERIFIED"&&Number.isSafeInteger(observedAt)&&observedAt>=now-max&&observedAt<=now?data:null);
 }
 assert.ok(futures.includes("const clock=Date.now();"));
 assert.ok(futures.includes("const snapshot = active && data?.instrumentId === symbol"));
 assert.ok(futures.includes('status === "PAUSED"'));
 for(const event of ["visibilitychange","offline","online"])assert.ok(futures.includes('addEventListener("'+event+'",tick)'));
 assert.ok(cex.includes('(Bid − Ask) / total · displayed orders'));
 assert.ok(cex.includes('data-cex-trades-current={tradesCurrent} data-current={tradesCurrent}'));
 assert.ok(cex.includes('data-cex-book-current={bookCurrent} data-current={bookCurrent}'));
 assert.ok(cex.includes('data-trade-authorized="false"'));
});

test("More directory uses existing product routes and preserves account admission policy",async()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const shell=read("src/components/charts/veto-charts-experience.tsx"),routes=read("src/routeTree.gen.ts"),css=read("src/components/charts/veto-chart-design-recovery.css");
 const directory=shell.slice(shell.indexOf('<div className="vcd-more-directory">'),shell.indexOf('<details className="vcd-paper-workspace"'));
 const {chartAiAssetHref}=await import("../src/domain/veto-pcc-ai-handoff.ts");
 const {continuityHref}=await import("../src/domain/veto-global-continuity.ts");
 for(const symbol of ["BTC","ETH","SOL"]){
  assert.equal(chartAiAssetHref(symbol,"en"),"/veto-ai?symbol="+symbol);
  assert.equal(continuityHref("atlas",symbol,true),"/eye-lite?symbol="+symbol+"&lang=ru");
 }
 assert.match(directory,/currentContinuityAllowed\(replay,.*?decisionAiNavigationAvailable\(.*?href=\{chartAiAssetHref\(symbol,/);
 assert.match(directory,/currentContinuityAllowed\(replay,.*?href=\{continuityHref\("atlas",symbol,ru\)/);
 for(const route of ["/veto-ai","/eye-lite"])assert.ok(routes.includes("fullPath: '"+route+"'"));
 assert.doesNotMatch(directory,/\/portfolio\b/);
 for(const route of ["/markets","/support"]){
  assert.ok(directory.includes('to="'+route+'"'));
  assert.ok(routes.includes("fullPath: '"+route+"'"));
 }
 const policy=directory.match(/to=\{(memberSignedIn\?"\/account":existingUserOnly\?"\/login":"\/register")\}/);
 assert.ok(policy);
 const select=new Function("memberSignedIn","existingUserOnly","return "+policy[1]);
 for(const signed of [true,false])for(const existing of [true,false])assert.equal(select(signed,existing),signed?"/account":existing?"/login":"/register");
 for(const route of ["/account","/login","/register","/auth"])assert.ok(routes.includes("fullPath: '"+route+"'"));
 assert.ok(directory.includes('href="/auth?next=%2Fveto-charts"'));
 assert.ok(directory.includes('chooseSettingsCategory("workspace");setToolsExpanded(true)'));
 const popup=shell.slice(shell.indexOf('<div id="v64-mobile-more"'),shell.indexOf('<VetoChartsCommandPalette open='));
 for(const space of ["radar","research"])assert.ok(popup.includes('{!designActive&&<button type="button" onClick={() => chooseSpace("'+space+'")}'));
 assert.ok(popup.includes('{!designActive&&memberExperienceEnabled && <Link'));
 assert.ok(css.includes('.vcd-more-directory :is(a,button).vcd-section-action:focus-visible'));
});

test("EYE globe ignores cancelled and foreign pointer events, and respects the active visible layer",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const globe=read("src/components/world/veto-world-eye.tsx"),eye=read("src/components/charts/veto-eye-lite.tsx"),css=read("src/components/charts/veto-eye-workspace.css");
 const release=globe.slice(globe.indexOf("const release="),globe.indexOf("const changeZoom="));
 const guard=release.match(/if\(pointer\.current\?\.id!==event\.pointerId\)return;\s*const tapped=([^;]+);/);
 assert.ok(guard);
 const tap=new Function("pointer","event",guard[0]+"return tapped;");
 for(const type of ["pointerup","pointercancel","lostpointercapture"])for(const pointerId of [1,2])for(const distance of [0,6,7,20]){
  assert.equal(tap({current:{id:1,distance}},{type,pointerId}),pointerId!==1?undefined:type==="pointerup"&&distance<7);
 }
 assert.equal(tap({current:null},{type:"pointerup",pointerId:1}),undefined);
 assert.ok(release.includes('if(liteMode&&liteLayer==="policy"){\n      const source=visiblePolicyDocs.map'));
 assert.ok(release.includes('if(bounds.width<=0||bounds.height<=0)return;'));
 assert.equal((globe.match(/onLostPointerCapture=\{release\}/g)||[]).length,2);
 assert.ok(globe.includes("if(!parent.clientWidth)return;"));
 assert.ok(globe.includes("if(!workspaceVisible||document.hidden)return;"));
 assert.ok(globe.includes("if(!spinning||!workspaceVisible)return;"));
 assert.ok(globe.includes('stopInertia();pointer.current=null;setDragging(false);setSpinning(false);'));
 assert.ok(globe.includes('workspaceVisible=true'));
 assert.ok(eye.includes('workspaceVisible={workspace==="world"}'));
 assert.ok(css.includes('.vel-shell :is(.vel-workspace-shortcuts,.vel-research-footer)[hidden]{display:none!important}'));
 assert.ok(css.includes('min-height:44px;min-width:44px'));
});

test("EYE annual comparisons disclose unequal periods and daily charts preserve calendar spacing",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const annual=read("src/components/charts/veto-eye-world-economy.tsx"),daily=read("src/components/charts/veto-eye-daily-relationship.tsx");
 const expr=annual.match(/\{(\(status==="partial"\|\|\(status==="ready"&&!compare\)\)&&data)&&<div/);
 assert.ok(expr);
 const show=new Function("status","compare","data","return "+expr[1]);
 for(const status of ["idle","loading","unavailable","partial","ready"])for(const compare of [null,{}])for(const data of [null,{}]){
  assert.equal(!!show(status,compare,data),!!data&&(status==="partial"||(status==="ready"&&!compare)));
 }
 assert.ok(annual.includes("no spread is calculated."));
 assert.ok(annual.includes("data-eye-annual-period-mismatch"));
 assert.ok(annual.includes("compare.latest.year"));
 const dateX=daily.match(/const timeX=\(date:string\)=>([^;]+);/);
 assert.ok(dateX);
 const calc=new Function("firstDate","lastDate","date","return "+dateX[1]);
 const start=Date.parse("2026-11-02"),end=Date.parse("2026-11-09");
 for(let i=0;i<=7;i++)assert.equal(calc(start,end,new Date(start+i*86400000).toISOString().slice(0,10)),12+48*i);
 assert.ok(daily.includes('data-eye-date-scale="calendar"'));
 assert.ok(daily.includes('timeX(p.date).toFixed(2)'));
 assert.ok(daily.includes('Missing observations are not filled.'));
});

test("Invest preserves exact SEC error codes only with matching HTTP status and exposes filing scope",async()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("src/routes/_shell.invest.tsx"),css=read("src/components/markets/veto-invest-filings.css");
 const start=route.indexOf("const payload:unknown=await response.json();");
 const end=route.indexOf("return payload as Result;",start);
 assert.ok(start>=0&&end>start);
 const body=route.slice(start,end+"return payload as Result;".length).replace("const payload:unknown=","const payload=").replaceAll(" as Result","");
 const decode=new Function("response","return (async()=>{"+body+"})()");
 for(const status of [200,400,404,503])for(const code of ["INVEST_ISSUER_UNSUPPORTED","SEC_SOURCE_BUSY","SEC_ACCESS_NOT_CONFIGURED","SEC_DIRECTORY_UNAVAILABLE","SEC_SOURCE_UNAVAILABLE","INVENTED"]){
  const valid=(status===404&&code==="INVEST_ISSUER_UNSUPPORTED")||(status===503&&["SEC_SOURCE_BUSY","SEC_ACCESS_NOT_CONFIGURED","SEC_DIRECTORY_UNAVAILABLE","SEC_SOURCE_UNAVAILABLE"].includes(code));
  let value=null;try{value=await decode({status,ok:status===200,json:async()=>({ok:false,code})});}catch{}
  assert.equal(value?.code??null,valid?code:null);
 }
 for(const payload of [null,{},[],{ok:"true"},{ok:false}]){
  let failed=false;try{await decode({status:200,ok:true,json:async()=>payload});}catch{failed=true;}assert.equal(failed,true);
 }
 const success={ok:true,issuer:{symbol:"NVDA"}};
 assert.equal(await decode({status:200,ok:true,json:async()=>success}),success);
 assert.ok(route.includes('data-invest-period-receipt'));
 assert.ok(route.includes('statement.end'));
 assert.ok(route.includes('statement.filed'));
 assert.ok(route.includes('not a point-in-time backtest'));
 assert.equal((route.match(/href=\{statement\.filingUrl\}/g)||[]).length,1);
 assert.ok(route.includes('href={trailing.annual.filingUrl}'));
 assert.ok(css.includes('.veto-invest-period-receipt>a'));
});

test("Portfolio Ledger protects unvalidated CSV edits and reports dated valuation coverage",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const ledger=read("src/components/portfolio/portfolio-ledger.tsx"),scenario=read("src/routes/_shell.portfolio-scenarios.tsx"),css=read("src/components/markets/veto-portfolio-ledger.css");
 const expr=ledger.match(/const draftDirty=([^;]+);/);
 assert.ok(expr);
 const dirty=new Function("csv","committed","return "+expr[1]);
 for(const csv of ["header","header\\nrow",""])for(const committed of ["header","header\\nrow",""])assert.equal(dirty(csv,committed),csv!==committed);
 for(const part of ['if(draftDirty)return;','if(draftDirty||!report)return;','if (draftDirty||performance?.status !== "ready") return;','disabled={!report||draftDirty} onClick={save}','disabled={draftDirty} onClick={restore}','disabled={draftDirty} onClick={openPerformance}','type="submit" disabled={draftDirty}','setCsv(committed);setError(null);setNotice("")','data-ledger-report={draftDirty?"previous-validated":"validated"}','data-ledger-coverage={report.missingMarks>0?"partial":"complete"}','report.positions.length-report.missingMarks','Historical user-entered valuations, not live quotes.'])assert.ok(ledger.includes(part),part);
 assert.ok(scenario.includes("An empty allocation means zero for that scenario"));
 assert.ok(scenario.includes('placeholder={input.id==="shockPct"?tr("Required","Обязательно"):"0"}'));
 assert.ok(css.includes(".veto-ledger-draft-warning,.veto-ledger-coverage"));
});
