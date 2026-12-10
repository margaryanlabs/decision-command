import test from "node:test";
import "./veto-charts-v129-paper-dock.test.mjs";
import "./veto-charts-v138-risk-budget.test.mjs";
import "./veto-charts-v139-paper-review.test.mjs";
import "./veto-charts-v140-paper-chain.test.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(file)=>readFileSync(new URL(file,import.meta.url),"utf8");
test("V125 conditional map remains source-bound and refuses replay/historical windows",()=>{
 const s=read("../src/domain/veto-charts-v125-decision-surface.ts");
 for(const phrase of ["context.replaying","result.status!==\"READY\"","HISTORICAL_PAN",
   "chartSliceKey(context)","TWO_FUTURE_CONSECUTIVE_CLOSES","readV62EffortResult"])
   assert.ok(s.includes(phrase),phrase);
});
test("owner Paper access reuses existing RPC and has no exchange orders",()=>{
 const acc=read("../src/components/charts/veto-charts-account.tsx");
 const pulse=read("../src/components/charts/veto-charts-paper-pulse.tsx");
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.match(acc,/member\?<Suspense/);
 assert.match(acc,/embedded\s+initialRunId=\{selectedBotRunId\}\s+onClose/);
 assert.match(pulse,/veto_chart_paper_dashboard/);
 assert.match(paper,/veto_chart_paper_control/);
 assert.doesNotMatch(pulse,/exchangeOrder|submitOrder|service_role/i);
});
test("clean chart mode does not force decision overlay",()=>{
 const s=read("../src/components/charts/veto-charts-experience.tsx");
 assert.match(s,/view.mode!=="clean" && !researchOnlySelected && <VetoChartsV125DecisionSurface/);
});

test("Risk Lens is an opt-in user-input-only preview, with no execution API",()=>{
 const surface=read("../src/components/charts/veto-charts-v125-decision-surface.tsx");
 const risk=read("../src/components/charts/veto-charts-v125-risk-lens.tsx");
 assert.match(surface,/VetoChartsV125RiskLens/);
 assert.match(risk,/tradeRiskPreview/);
 assert.match(risk,/<details className="v125-risk-lens"/);
 assert.match(risk,/Number\(notional\)/);
 assert.doesNotMatch(risk,/\.rpc\(|fetch\(|executeOrder|submitOrder/);
});

test("V126 Radar is source derived, expires on a timer, and opens real Flow evidence",()=>{
 const strip=read("../src/components/charts/veto-live-market-strip.tsx");
 const pulse=read("../src/domain/veto-live-pulse.ts");
 assert.match(strip,/const pairing=derivePairedLivePulse\(\{symbol,now,tradesCurrent,bookCurrent,/);
 assert.match(strip,/prints:state\.flowPrints,book:currentBook\}/);
 assert.match(strip,/const pulse=pairing\.pulse/);
 assert.match(strip,/setSourceClock\(Date\.now\(\)\)/);
 assert.match(strip,/const now=Date\.now\(\)/);
 assert.match(strip,/state\.quote===quote/);
 assert.match(strip,/state\.trades\[0\]\?\.symbol===symbol&&state\.trades\[0\]\?\.time===state\.tradesAt/);
 assert.match(strip,/document\.visibilityState==="visible"/);
 assert.match(strip,/navigator\.onLine/);
 assert.match(strip,/liveMarketStampCurrent\(state\.tradesAt,now\)/);
 assert.match(strip,/liveMarketStampCurrent\(state\.bookAt,now\)/);
 assert.match(pulse,/const pulse=deriveVetoLivePulse\(/);
 assert.match(pulse,/t\.time>bookAt/);
 assert.match(pulse,/bookAt-lastTradeAt>LIVE_PULSE_PAIR_MS/);
 assert.match(strip,/setExpanded\(true\);setView\("flow"\)/);
 assert.match(strip,/data-v126-radar=\{pulse\.kind\}/);
 assert.match(pulse,/VETO_LIVE_FRESH_MS = 15_000/);
});

test("Paper workspace deep-links to the same authenticated account tab",()=>{
 const account=read("../src/components/charts/veto-charts-account.tsx");
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 const routes=read("../src/domain/veto-charts-account-route.ts");
 assert.match(account,/readAccountTab\(window\.location\.search\)/);
 assert.match(routes,/"bots","watch","profile","watchlist","cloud","journal"/);
 assert.match(routes,/"exchange","quant","membership"/);
 assert.match(paper,/\/account\/\?view=bots/);
 assert.doesNotMatch(paper,/exchange\.order|placeOrder/);
});

test("V127 Watch Center reads validated device archive only; no phantom background monitoring",()=>{
 const account=read("../src/components/charts/veto-charts-account.tsx");
 const center=read("../src/components/charts/veto-charts-v127-watch-center.tsx");
 const watch=read("../src/components/charts/veto-charts-scenario-watch.tsx");
 const archive=read("../src/domain/veto-watch-archive.ts");
 assert.match(account,/tab==="watch"/);
 assert.match(center,/readWatchArchive\(window\.localStorage/);
 assert.match(center,/window\.addEventListener\("storage"/);
 const watchLabels=read("../src/lib/veto-watch-center-copy.ts");
  assert.match(center,/copy\.footnote/);
  assert.match(watchLabels,/сохранены только в этом браузере/);
 assert.match(center,/copy\.warningLead/);
  assert.match(watchLabels,/Работает только при открытом терминале/);
 // The sole timer advances the local display clock; it cannot evaluate a watch.
 const displayClock='useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),15000);return()=>window.clearInterval(timer);},[]);';
 assert.equal(center.split(displayClock).length,2);
 assert.doesNotMatch(center.replace(displayClock,""),/setInterval\(|setTimeout\(|requestAnimationFrame\(/);
 assert.doesNotMatch(center,/fetchCandles|fetch\s*\(|\.rpc\(|writeWatchArchive|evaluateWatch|localStorage\.setItem/);
 assert.match(center,/watchObservationOverdue\(w\.status,w\.lastEvaluatedAt,AUTO_CHART_INTERVALS\[w\.interval\],now\)/);
 assert.match(archive,/VETO_WATCH_STORAGE_KEY = "veto-charts-scenario-watches-v1"/);
 assert.match(watch,/const STORAGE_KEY\s*=\s*watchArchiveKey\(owner\)/);
 assert.match(watch,/key=\{watchArchiveKey\(props.owner\)\}/);
 assert.match(center,/const storageKey\s*=\s*watchArchiveKey\(owner\)/);
 assert.match(center,/key=\{watchArchiveKey\(owner\)\}/);
 assert.match(archive,/:v2:guest/);
 assert.match(archive,/:v2:account:"\+encodeURIComponent\(owner\)/);
 assert.doesNotMatch(watch,/const STORAGE_KEY\s*=\s*VETO_WATCH_STORAGE_KEY/);
 assert.match(account,/readAccountTab\(window\.location\.search\)/);
});

test("V128 personal Paper cards show per-run equity without implied portfolio P&L",()=>{
 const account=read("../src/components/charts/veto-charts-account.tsx");
 const pulse=read("../src/components/charts/veto-charts-paper-pulse.tsx");
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.match(pulse,/data-v128-bot-card/);
 assert.match(pulse,/r\.equity-r\.initial/);
 assert.match(pulse,/ordered\.slice\(0,3\)/);
 assert.match(pulse,/onOpenBot\(r\.id\)/);
 assert.match(pulse,/now-Date\.parse\(s\)<160000/);
 assert.doesNotMatch(pulse,/reduce\(.*equity|reduce\(.*initial|submitOrder|placeOrder/);
 assert.match(account,/setSelectedBotRunId\(runId\);setTab\("bots"\)/);
 assert.match(account,/initialRunId=\{selectedBotRunId\}/);
 assert.match(paper,/personal\.find\(item=>item\.id===initialRunId\)/);
});

test("V129 Paper Dock never exposes a user-unverified paper run on the chart",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const account=read("../src/components/charts/veto-charts-account.tsx");
 const dock=read("../src/components/charts/veto-charts-v129-paper-dock.tsx");
 assert.match(chart,/memberSignedIn&&!replaying&&/);
 assert.match(chart,/VetoChartsV129PaperDock/);
 assert.match(chart,/initialRunId=\{focusedPaperRunId\}/);
 assert.match(account,/readAccountRun\(window\.location\.search\)/);
 assert.match(dock,/veto_chart_paper_dashboard/);
 assert.match(dock,/verify\.data\.user\?\.id!==ownerId/);
 assert.match(dock,/runs:parseVerifiedPrivatePaperPulse\(answer\.data\)/);
 assert.doesNotMatch(dock,/runs:parsePaperDockOwnerRuns\(answer\.data\)/);
 assert.match(dock,/paperDockRunStatus\(run,now\)/);
 assert.doesNotMatch(dock,/exchangeOrder|submitOrder|service_role|fakeFills|fetchCandles/);
});

test("V132 real-auth QA uses exact Charts publishable client and existing-user OTP only",()=>{
 const account=read("../src/components/charts/veto-charts-account.tsx");
 const client=read("../src/lib/veto-charts-identity.ts");
 assert.match(account,/VITE_VETO_CHARTS_EXISTING_USER_QA/);
 assert.match(account,/existingUserOnly\?"login":initialMode/);
 assert.match(account,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
 assert.match(account,/\{!existingUserOnly&&<button/);
 assert.match(account,/data-v132-real-auth-qa/);
 assert.match(client,/verifiedVetoChartsPublicConfig/);
 assert.doesNotMatch(account,/VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY/);
});

test("V133 real Charts account revokes stale owner data after session switch",()=>{
 const src=read("../src/components/charts/veto-charts-account.tsx");
 assert.match(src,/isCurrentChartsMember\(generation,authGenerationRef.current/);
 assert.match(src,/authGenerationRef.current\+\+/);
 assert.match(src,/const nextOwner=session\?\.user\?\.id\?\?null;/);
 assert.match(src,/const ownerChanged=authOwnerRef\.current!==nextOwner;/);
 assert.match(src,/authOwnerRef\.current=nextOwner;/);
 assert.match(src,/setMember\(previous=>previous\?\.user\.id===nextOwner\?previous:null\)/);
 assert.match(src,/if\(ownerChanged\|\|!nextOwner\)\{\s*setName\(""\);setSymbol\(""\);setSelectedBotRunId\(null\);setPaperStrategy\(null\);/);
});

test("V133 owner Paper Pulse re-verifies authenticated identity after RPC",()=>{
 const src=read("../src/components/charts/veto-charts-paper-pulse.tsx");
 const first=src.indexOf("const first=await withPaperReadDeadline(");
 const dashboard=src.indexOf('client.rpc("veto_chart_paper_dashboard")');
 const second=src.indexOf("const second=await withPaperReadDeadline(");
 const parse=src.indexOf("parseVerifiedPrivatePaperPulse(data,portfolio||risk,!portfolio&&!risk)");
 assert.ok(first>=0&&dashboard>first&&second>dashboard&&parse>second);
 assert.match(src.slice(first,dashboard),/client\.auth\.getUser\(\)[\s\S]*?if\(first\.error\|\|first\.data\.user\?\.id!==userId\)throw/);
 assert.match(src.slice(second,parse),/client\.auth\.getUser\(\)[\s\S]*?if\(!active\|\|request!==version\)return;\s*if\(second\.error\|\|second\.data\.user\?\.id!==userId\)throw/);
 assert.match(src,/auth\.onAuthStateChange[\s\S]*?verifiedOwnerRef\.current=null;\s*version\+\+;\s*activeRequest=null;\s*setState\(\{kind:"loading",runs:\[\]\}\)/);
});

test("V133 Paper overlay blocks stale private runs after owner switch",()=>{
 const src=read("../src/components/charts/veto-auto-paper-live.tsx");
 const dashboard=src.indexOf('supabase.rpc("veto_chart_paper_dashboard")');
 const reverify=src.indexOf("const verifiedUser=await withPaperReadDeadline(");
 const commit=src.indexOf("setRuns(personal)");
 assert.ok(dashboard>=0&&reverify>dashboard&&commit>reverify);
 assert.match(src.slice(reverify,commit),/supabase\.auth\.getUser\(\)[\s\S]*?if\(request!==generation\.current\)return;\s*if\(verifiedUser\.error\|\|verifiedUser\.data\.user\?\.id!==userId\)\{[\s\S]*?formerOwner\.current=null;\s*setOwner\(null\);setRuns\(\[\]\);setSelected\("observer"\);[\s\S]*?throw Error\("PAPER_OWNER_CHANGED"\)/);
 assert.match(src,/auth\.onAuthStateChange[\s\S]*?generation\.current\+\+;\s*activeRefreshRef\.current=null;\s*formerOwner\.current=null;[\s\S]*?setRuns\(\[\]\);\s*setOwner\(null\);[\s\S]*?setSelected\("observer"\)/);
});

test("V134 production member experience is independent from developer-only review mode",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 assert.match(chart,/VITE_VETO_CHARTS_MEMBER_EXPERIENCE"\] === "true"/);
 assert.match(chart,/if\(!memberExperienceEnabled\)return/);
 assert.match(chart,/memberExperienceEnabled&&memberSignedIn&&!replaying&&/);
 assert.match(chart,/memberExperienceEnabled && autoTradeOpen/);
 assert.match(chart,/memberExperienceEnabled && autoTradeOpen && !researchOnlySelected && <div id="v74-auto-trade-native" data-v74-native-host>/);
 assert.equal([...chart.matchAll(/memberExperienceEnabled&&<button type="button" className="vcd-section-action" onClick=\{\(\)=>\{setPaperReview\(null\);setFocusedPaperRunId\(null\);setAutoTradeOpen\(true\);\}\}>Paper Bot/g)].length,1);
 assert.match(chart,/memberExperienceEnabled \? <Link className="v18-signin/);
 assert.match(chart,/const perfProbe=standaloneReview&&/);
 assert.doesNotMatch(chart,/\{standaloneReview && autoTradeOpen/);
});

test("V134 controlled public access never creates accounts in browser",()=>{
 const account=read("../src/components/charts/veto-charts-account.tsx");
 assert.match(account,/VITE_VETO_CHARTS_EXISTING_USER_ONLY/);
 assert.match(account,/existingUserOnly\?"login":initialMode/);
 assert.match(account,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
 assert.match(account,/\{!existingUserOnly&&<button type="button"/);
 // V172 replaces the obsolete public-access badge with a focused sign-in state.
 assert.match(account,/!authenticated&&existingUserOnly&&/);
 const authLabels=read("../src/lib/veto-account-auth-copy.ts");
  assert.match(account,/auth\.existingOnly/);
  assert.match(authLabels,/Вход доступен для существующих аккаунтов/);
 assert.doesNotMatch(account,/data-v134-controlled-access/);
});

test("V134 Paper overlay cannot bypass controlled-launch no-signup access",()=>{
 const account=read("../src/components/charts/veto-charts-account.tsx");
 const overlay=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.match(account,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
 assert.match(overlay,/shouldCreateUser:!controlledAccountAccess/);
 assert.match(overlay,/VITE_VETO_CHARTS_EXISTING_USER_QA/);
 assert.match(overlay,/VITE_VETO_CHARTS_EXISTING_USER_ONLY/);
 assert.match(overlay,/emailRedirectTo:window.location.origin/);
});

test("V134 controlled Paper auth uses one account code flow, not unverified magic links",()=>{
 const src=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.match(src,/data-v134-paper-login-route/);
 assert.match(src,/window.location.assign\("\/login\/"\)/);
 assert.match(src,/controlledAccountAccess\?/);
 assert.match(src,/shouldCreateUser:!controlledAccountAccess/);
});

test("V137 one named Paper Bot entry opens the native terminal workspace",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.equal([...chart.matchAll(/memberExperienceEnabled&&<button type="button" className="vcd-section-action" onClick=\{\(\)=>\{setPaperReview\(null\);setFocusedPaperRunId\(null\);setAutoTradeOpen\(true\);\}\}>Paper Bot/g)].length,1);
 assert.match(chart,/memberExperienceEnabled && autoTradeOpen && !researchOnlySelected && <div id="v74-auto-trade-native" data-v74-native-host>/);
 assert.match(chart,/<VetoPrivateAutoTrade ru=\{ru\} initialSymbol=\{symbol\}/);
 assert.doesNotMatch(chart,/className="v74-auto-trade-entry"/);
 assert.doesNotMatch(chart,/data-v136-paper-entry|data-v136-open-paper/);
 assert.match(chart,/memberExperienceEnabled && autoTradeOpen/);
 assert.match(chart,/existingUserOnly\?"\/login":"\/register"/);
 assert.match(paper,/veto_chart_paper_observer/);
 assert.match(paper,/veto_chart_paper_public_runs/);
 assert.match(paper,/public_observer===true/);
 assert.match(paper,/veto_chart_paper_dashboard/);
});
test("V137 chart-first mobile layout and in-chart verified WAIT panel",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const hud=read("../src/components/charts/veto-charts-v137-chart-decision-hud.tsx");
 const surface=read("../src/components/charts/veto-charts-v125-decision-surface.tsx");
 const domain=read("../src/domain/veto-charts-v125-decision-surface.ts");
 const chartIndex=chart.indexOf('className="v17-lens-stage"');
 const researchIndex=chart.indexOf('className="v137-secondary-research"');
 const dockIndex=chart.indexOf("<VetoChartsV129PaperDock");
 const extraIndex=chart.indexOf('className="v52-market-read"');
 assert.ok(chartIndex>0&&researchIndex>chartIndex&&dockIndex>chartIndex&&extraIndex>chartIndex,
   "The chart must come before the expanded research, paper dock and market brief");
 // Clean suppresses the legacy on-chart HUD. The owner recovery workspace
 // exposes the same guarded calculation only inside Decisions, in all modes.
 assert.match(chart,/const designHud=\(\(designActive\|\|view\.mode!=="clean"\) && !researchOnlySelected && <VetoChartsV137DecisionHud/);
 assert.match(chart,/\{!designActive&&designHud\}/);
 assert.match(chart,/\{designActive&&<div className="vcd-decision-detail">\{designHud\}<\/div>\}/);
 assert.match(hud,/open=\{embedded\?true:undefined\}/);
 assert.match(hud,/if\(!embedded && dismissForOtherSurface/);
 assert.match(hud,/defaultExpanded=\{embedded\}/);
 assert.match(chart,/view.mode!=="clean" && !researchOnlySelected && <VetoChartsV125DecisionSurface/);
 assert.match(hud,/data-v137-chart-hud/);
 assert.match(hud,/WAIT/);
 assert.match(hud,/WHY NO TRADE/);
 assert.match(hud,/Nearest condition/);
 assert.match(hud,/Alternative/);
 assert.match(hud,/onScenario\(s\)/);
 assert.match(domain,/context.replaying/);
 assert.match(domain,/HISTORICAL_PAN/);
 assert.match(domain,/TWO_FUTURE_CONSECUTIVE_CLOSES/);
 assert.match(surface,/VetoChartsV125RiskLens/);
 assert.doesNotMatch(surface,/data-v136-decision-card/);
 assert.doesNotMatch(hud,/submitOrder|placeOrder|exchangeOrder|guaranteed profit/i);
});
test("V136 Paper and consumer account retain Charts product labels",()=>{
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 const account=read("../src/components/charts/veto-charts-account.tsx");
 assert.match(paper,/<span>VETO<\/span><span>\/<\/span><span>CHARTS<\/span><span>\/<\/span><strong>PAPER BOT<\/strong>/);
 assert.match(paper,/VIRTUAL · PAPER ONLY/);
 assert.ok(!paper.includes("VETO INTELLIGENCE / FORWARD PAPER"));
 assert.ok(account.includes("MARGARYAN LABS <i/> CHARTS"));
});

test("V135 Render Charts storefront uses Charts landing and consumer OTP pages",()=>{
 const home=read("../src/routes/index.tsx");
 const root=read("../src/routes/__root.tsx");
 const account=read("../src/routes/_shell.account.tsx");
 const shell=read("../src/routes/_shell.tsx");
 const login=read("../src/routes/login.tsx");
 const register=read("../src/routes/register.tsx");
 const smoke=read("../scripts/veto-charts-v131-local-ssr-smoke.mjs");
 assert.match(home,/VETO_CHARTS_PRODUCT_SITE/);
 assert.match(home,/VetoChartsLanding/);
 assert.match(root,/!chartsProductSite&&pathname!==/);
 assert.match(root,/landing&&!chartsProductSite/);
 assert.match(account,/chartsProductSite\)return <VetoChartsAccountPage/);
 assert.match(shell,/pathname\s*===\s*"\/account"/);
 assert.match(login,/VetoChartsAccountPage initialMode="login"/);
 assert.match(register,/VetoChartsAccountPage initialMode="register"/);
 assert.match(smoke,/PASS V135 actual storefront SSR/);
});

test("Design recovery phase 2 composes existing real controls without altering market state",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const market=read("../src/components/charts/veto-terminal-v18.tsx");
 const canvas=read("../src/components/charts/veto-charts-canvas.tsx");
 const cockpit=read("../src/components/charts/veto-decision-cockpit.tsx");
 const css=read("../src/components/charts/veto-chart-design-recovery.css");
 assert.match(chart,/compact=\{designActive\} chartActions=\{designActive\?designActions:undefined\}/);
 assert.match(market,/\{compact&&sourceReceipt\}/);
 assert.match(market,/\{compact&&chartActions\}/);
 assert.match(chart,/\{designActive&&designCatalog\}/);
 assert.match(chart,/\{!designActive&&designCatalog\}/);
 assert.match(chart,/Кратко.*Половина.*Полностью/);
 assert.match(cockpit,/open=\{recoveryLayout\?true:undefined\}/);
 assert.match(canvas,/window\.visualViewport\?\.height/);
 assert.match(canvas,/setRecoveryPlotHeight\(Math\.max/);
 assert.match(canvas,/className="vcd-ohlcv"/);
 assert.match(canvas,/!recoveryLayout \|\| \(!g\.followsMarket&&recoveryAxisLabels\.has\("closed"\)\)/);
 assert.match(css,/data-vcd-size="peek".*vdc-body/);
 assert.match(css,/data-vcd-size="half".*vdc-mtf/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:html|body|\*)\s*\{[^}]*overflow-x\s*:\s*hidden/);
 assert.doesNotMatch(css,/\.v17-price-canvas[^{]*\{[^}]*transform\s*:/);
});


test("Phase 3 keeps a single compact drawing and quote surface and measures Fold plot share",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const canvas=read("../src/components/charts/veto-charts-canvas.tsx");
 const market=read("../src/components/charts/veto-terminal-v18.tsx");
 const quote=read("../src/components/charts/veto-live-mid-quote.tsx");
 const css=read("../src/components/charts/veto-chart-design-recovery.css");
 const browser=read("./veto-chart-design-recovery-browser.mjs");
 assert.match(chart,/data-vcd-primary-drawing="true"/);
 assert.match(chart,/\.filter\(\(\)=>!designActive\)\.map/);
 assert.match(canvas,/\{!recoveryLayout&&<div className="v85-mobile-tools"/);
 assert.match(canvas,/className="vcd-ohlcv" hidden=\{pinnedVisible\}/);
 assert.match(market,/\{!compact&&<span className="v18-chart-caption"/);
 assert.match(market,/condition=\{condition\} compact=\{compact\}/);
 assert.match(quote,/className="vcd-quote-popover">\{quoteDetails\}/);
 assert.match(quote,/data-v195-price-kind="closed"/);
 assert.match(canvas,/object\.price===label\.trigger&&priceLabelPositions\.has/);
 assert.match(css,/@media\(min-width:600px\) and \(max-width:900px\)/);
 assert.match(css,/\.vcd-group\[data-vcd-group="more"\] \{height:auto/);
 assert.match(browser,/geometry\.plotShare>=\.55/);
 assert.match(browser,/1920,1080/);
 assert.match(browser,/chart remounted/);
});


test("Phase 4 keeps settings outside plot flow and moves the original Watch into Decisions",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const panel=read("../src/components/charts/veto-charts-context-panel.tsx");
 const canvas=read("../src/components/charts/veto-charts-canvas.tsx");
 const css=read("../src/components/charts/veto-chart-design-recovery.css");
 const browser=read("./veto-chart-design-recovery-browser.mjs");
 assert.match(chart,/data-vcd-tools=\{designActive\?"true":undefined\}/);
 assert.match(css,/\[data-vcd-tools="true"\]\.is-expanded\s*\{\s*display:block;position:fixed/);
 assert.match(chart,/className="vcd-decision-watch" ref=\{setDesignDecisionTarget\}/);
 assert.match(panel,/recoveryLayout&&decisionTarget&&createPortal/);
 assert.match(panel,/\{scenarioWatch\}\s*<\/>,decisionTarget\)/);
 assert.equal((panel.match(/<VetoChartsScenarioWatch\b/g)||[]).length,1);
 assert.match(panel,/resolveChartScenarioWatchPrefill\(/);
 assert.match(panel,/filter\(name=>!recoveryLayout\|\|name!=="scenarios"\)/);
 assert.match(panel,/data-vcd-inspector=\{recoveryLayout\?"true":undefined\}/);
 assert.match(chart,/setDesignDesktop\(name==="chart"\?null:name\)/);
 assert.match(canvas,/recoveryEvidencePriority\.zones\.get\(item\.price\)!==item\.id/);
 assert.match(canvas,/data-vcd-salience=/);
 assert.match(canvas,/id:"closed".*priority:100/);
 assert.match(canvas,/id:"mid".*priority:99/);
 assert.match(chart,/data-viewport-provenance="current-snapshot"/);
 assert.match(chart,/including later bars\. Use Replay to avoid look-ahead/);
 assert.match(css,/\.v21-candle-ribbon,\.v20-candle-inspector,\.v22-scenario-focus/);
 assert.match(browser,/Settings displaced SVG/);
 assert.match(browser,/Rotation remounted SVG/);
 assert.match(browser,/1920,1080/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:html|body|\*)\s*\{[^}]*overflow-x\s*:\s*hidden/);
});


test("Design freeze keeps one Intelligence action set and protects Decisions scroll without changing SVG",()=>{
 const terminal=read("../src/components/charts/veto-terminal-v18.tsx");
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const css=read("../src/components/charts/veto-chart-design-recovery.css");
 assert.ok(terminal.includes('(!embedded && !compactReview) || moreContextOpen'));
 assert.ok(terminal.includes('!embedded&&<button type="button" onClick={onAnalyze}'));
 assert.ok(terminal.includes('!embedded&&<button type="button" onClick={onAsk}'));
 assert.ok(terminal.includes('(!embedded||selectedObjectLabel)'));
 assert.ok(chart.includes('onEvidence={() => selected ? inspect(selected.id,false,true)'));
 assert.ok(chart.includes('onClick={()=>designNavigate(designDesktop===name?"chart":name)}'));
 assert.ok(css.includes('[data-vcd-salience="secondary"][opacity="0.58"] {opacity:.74}'));
 assert.ok(css.includes('[data-vcd-context="open"] [data-vcd-group="intelligence"] .vcd-group-body {display:none}'));
 assert.ok(css.includes('scroll-padding-block-end:16px'));
});


test("Final UI system keeps exclusive review overlays and presentation-only precision",async()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const picker=read("../src/components/charts/veto-market-picker.tsx");
 const css=read("../src/components/charts/veto-chart-design-recovery.css");
 assert.ok(chart.includes('asset:false,panel:false,more:false,quick:false,tools:false,chartMore:false,chartMode:false,timeframe:false,[key]:true'));
 assert.ok(chart.includes('setAssetOpen(false);setQuickOpen(false);'));
 assert.ok(picker.includes('onOpenChange?.(!controlledOpen)'));
 assert.ok(picker.includes('document.body.style.overflow=old'));
 assert.ok(css.includes('[data-vcd-overlay="asset"]'));
 const {formatDrawingEditorPrice,resolveDrawingEditorPrice}=await import("../src/domain/veto-price-format.ts");
 const b={venue:"Binance",kind:"spot",tickSize:"0.05000000"},h={venue:"Hyperliquid",kind:"perp",szDecimals:3};
 assert.equal(formatDrawingEditorPrice(123.478123,b),"123.50");
 assert.equal(resolveDrawingEditorPrice("123.50",123.478123,b),123.478123);
 assert.equal(resolveDrawingEditorPrice("124.05",123.478123,b),124.05);
 assert.equal(formatDrawingEditorPrice(1234.5678,h),"1234.6");
});


test("Review auxiliary surfaces follow visual viewport without changing plot geometry",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const css=read("../src/components/charts/veto-chart-design-recovery.css");
 assert.ok(chart.includes('visual?.addEventListener("resize",sync)'));
 assert.ok(chart.includes('visual?.removeEventListener("resize",sync)'));
 assert.ok(chart.includes('root.style.setProperty("--vcd-visual-height"'));
 assert.ok(css.includes('var(--vcd-visual-height,100dvh)'));
 assert.ok(css.includes('var(--vcd-visual-inset,0px)'));
});


test("Review timeframe participates in unified overlay arbitration",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const terminal=read("../src/components/charts/veto-terminal-v18.tsx");
 const tf=read("../src/components/charts/veto-professional-timeframes.tsx");
 assert.ok(chart.includes('timeframe:setter("timeframe")'));
 assert.ok(chart.includes('setTimeframeOpen(false)'));
 assert.ok(terminal.includes('controlledOpen:timeframeOpen'));
 assert.ok(tf.includes('onOpenChange?.(!controlledOpen)'));
 assert.ok(tf.includes('document.addEventListener("keydown",escape,true)'));
});


test("Review decisions expose ordered scenarios and separate localized risk diagnostics",()=>{
 const cockpit=read("../src/components/charts/veto-decision-cockpit.tsx");
 const risk=read("../src/components/charts/veto-charts-v138-risk-budget.tsx");
 assert.ok(cockpit.includes('displayChartScenarios(candidates.filter(item=>isScenarioAtClosedSnapshot(item,last)),sliceKey)'));
 const display=read("../src/domain/chart-scenario-display.ts");
 assert.ok(display.includes('s.category==="PRIMARY"||s.category==="ALTERNATIVE"'));
 assert.ok(display.includes('Number(b.category==="PRIMARY")-Number(a.category==="PRIMARY")'));
 assert.match(cockpit,/\(recoveryLayout\?\(available\?orderedCases:\[\]\):candidates\)\.map/);
 assert.match(cockpit,/recoveryLayout&&\(!available\|\|orderedCases\.length===0\)&&<p className="vdc-empty-conditions" role="status">/);
 assert.ok(cockpit.includes('No verified conditions available.'));
 assert.match(cockpit,/<\/div>\s*\{scenarioCards\}\s*\{historyOwner/);
 assert.match(cockpit,/data-trade-authorized="false"/);
 assert.ok(risk.includes('data-vcd-risk-explanations'));
 assert.ok(risk.includes('vcd-risk-diagnostics'));
 assert.ok(risk.includes('Server Risk Firewall not requested. No trade admission.'));
});

test("V129 Paper Dock bounds owner reads, retires old requests and offers a truthful recovery route",()=>{
 const dock=read("../src/components/charts/veto-charts-v129-paper-dock.tsx");
 assert.match(dock,/if\(!active\|\|activeRequest!==null\)return/);
 assert.match(dock,/withPaperReadDeadline\(\(\)=>client\.auth\.getUser\(\),12000\)/);
 assert.match(dock,/withPaperReadDeadline\(signal=>client\.rpc\("veto_chart_paper_dashboard"\)\.abortSignal\(signal\),12000\)/);
 assert.match(dock,/finally\{if\(activeRequest===seq\)activeRequest=null;\}/);
 assert.match(dock,/version\+\+;\s*activeRequest=null;/);
 assert.match(dock,/if\(auth\.error\)throw auth\.error/);
 assert.match(dock,/setRetryRevision\(n=>n\+1\)/);
 assert.match(dock,/href="\/account\/\?view=bots"/);
 assert.match(dock,/href="\/login\/\?returnTo=%2Faccount%3Fview%3Dbots"/);
 assert.doesNotMatch(dock,/href="\/charts-bots"|then Paper or Live/);
});
