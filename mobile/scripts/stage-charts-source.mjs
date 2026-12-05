// Reuse the exact reviewed chart source from the same repository, not a second engine.
import {execFileSync} from 'node:child_process';
import {mkdirSync,rmSync,readFileSync,writeFileSync,cpSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
const sha='6c9e3d3665e25968b3d7259a1e8e38e7c5195022';
const root=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const dir=fileURLToPath(new URL('../.release-source/',import.meta.url));
const git=(args,opts={})=>execFileSync('git',['-C',root,...args],opts);
const pinnedTree='43eb2a74f6b98dbdd4afe937540121e718547b91';
if(git(['rev-parse','HEAD:mobile/.pinned-source/src'],{encoding:'utf8'}).trim()!==pinnedTree)throw Error('CHART_SOURCE_TREE_MISMATCH');
rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
cpSync(join(root,'mobile/.pinned-source/src'),join(dir,'src'),{recursive:true});
const reviewTree='69cc62abc59681a2adb1951deb3049ea57071c69';
if(git(['rev-parse','HEAD:mobile/.pinned-source/review'],{encoding:'utf8'}).trim()!==reviewTree)throw Error('CHART_REVIEW_TREE_MISMATCH');
cpSync(join(root,'mobile/.pinned-source/review'),join(dir,'review'),{recursive:true});
// Copy only the exact original client modules admitted in the CoPilot source manifest.
const copilot=JSON.parse(readFileSync(join(root,'mobile/copilot-source-manifest.json'),'utf8'));
if(copilot.upstream!=='8fd9ff33c6e6b806fe3ed12fba5dbb392c2acea5'||copilot.files.length!==38)throw Error('COPILOT_SOURCE_MANIFEST_DRIFT');
for(const entry of copilot.files){
 if(!/^(src\/domain\/veto-copilot-[a-z-]+\.(?:mjs|d\.mts)|src\/components\/charts\/veto-copilot-[a-z-]+\.tsx|tests\/veto-copilot-[a-z-]+\.test\.mjs)$/.test(entry.path)||!/^[a-f0-9]{40}$/.test(entry.sha))throw Error('COPILOT_SOURCE_PATH');
 const source=join(root,'mobile/.copilot-source',entry.path);
 if(git(['hash-object',source],{encoding:'utf8'}).trim()!==entry.sha)throw Error('COPILOT_SOURCE_HASH: '+entry.path);
 if(!entry.path.startsWith('src/'))continue;
 const target=join(dir,entry.path);mkdirSync(dirname(target),{recursive:true});cpSync(source,target);
}
const path=join(dir,'src/components/charts/veto-charts-experience.tsx');
let code=readFileSync(path,'utf8');
function replace(from,to){if(code.split(from).length!==2)throw Error('CHART_ADAPTER_SOURCE_DRIFT_OR_AMBIGUITY: '+from.slice(0,100));code=code.replace(from,to)}
replace('export function VetoChartsExperience() {','export function VetoChartsExperience({mobileEmbedded=false,mobileMarket=null,mobileTheme,mobileContext,mobileWatchEvents,mobileObserverEvents,mobileActive=true,mobileOwnerEpoch=0,mobileOnMemory}:{mobileEmbedded?:boolean;mobileMarket?:string|null;mobileTheme?:"dark"|"light";mobileContext?:(value:unknown)=>void;mobileWatchEvents?:(value:ScenarioWatch[])=>void;mobileObserverEvents?:(value:readonly unknown[])=>void;mobileActive?:boolean;mobileOwnerEpoch?:number;mobileOnMemory?:()=>void}={}) {');
replace('const professionalPreview = productionProfessional || reviewOptions.professional;','const professionalPreview = mobileEmbedded || productionProfessional || reviewOptions.professional;');
replace('const designRecovery = professionalPreview && (productionProfessional || designQuery.get("design") !== "legacy");','const designRecovery = professionalPreview && (mobileEmbedded || productionProfessional || designQuery.get("design") !== "legacy");');
replace('const binanceDataApproved = true;','const binanceDataApproved = !mobileEmbedded;');
replace('const memberExperienceEnabled = standaloneReview ||\n    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true";','const memberExperienceEnabled = !mobileEmbedded && (standaloneReview ||\n    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true");');
replace('typeof window!=="undefined"\n      ? readRequestedChartMarket(window.location.search) : null);','mobileEmbedded ? (mobileMarket && isChartMarketCoin(mobileMarket) ? mobileMarket : null) : typeof window!=="undefined"\n      ? readRequestedChartMarket(window.location.search) : null);');
// Exact selection stays subject to the existing exchange-catalog verification.
replace('  // Timeframe only accompanies a separately verified market identity.','  useEffect(()=>{if(mobileEmbedded&&mobileMarket&&isChartMarketCoin(mobileMarket))setRequestedSavedMarket(mobileMarket)},[mobileEmbedded,mobileMarket]);\n  // Timeframe only accompanies a separately verified market identity.');

replace('  const lensPassport = lensOpen && selected ? buildVetoLensPassport(context, selected) : null;', '  useEffect(()=>{if(!mobileEmbedded||!mobileContext)return;const m=selectedVerifiedMarket;mobileContext(m?{coin:m.coin,base:m.base,quote:m.quote,venue:m.venue,kind:m.kind,interval:extendedResearch??interval,state:replay?"REPLAY":extendedResearch?"EXTENDED":result.status,close:extendedResearch?null:result.lastCloseTime,selected:extendedResearch?null:selected?.id??null,point:!extendedResearch&&selectedIdentityReady&&!liveSourceUntrusted&&selected?{id:selected.id,kind:selected.kind,state:selected.state,source:selected.source,symbol:selected.symbol,interval:selected.interval,asOf:selected.asOf,confirmedAt:selected.confirmedAt,price:selected.price}:null}:null)},[mobileEmbedded,mobileContext,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.base,selectedVerifiedMarket?.quote,selectedVerifiedMarket?.venue,selectedVerifiedMarket?.kind,interval,extendedResearch,!!replay,result.status,result.lastCloseTime,selected,selectedIdentityReady,liveSourceUntrusted,mobileOwnerEpoch]);\n  const lensPassport = lensOpen && selected ? buildVetoLensPassport(context, selected) : null;');
replace('  const chooseTerminalTheme = (value:"dark"|"light") => {','  useEffect(()=>{if(mobileEmbedded&&mobileTheme)setTerminalTheme(mobileTheme)},[mobileEmbedded,mobileTheme]);\n  const chooseTerminalTheme = (value:"dark"|"light") => {');
replace('    // Match browser/system toolbar to the chosen surface on Android/WebView.','    if(mobileEmbedded)return;\n    // Match browser/system toolbar to the chosen surface on Android/WebView.');
replace('  }, [terminalTheme]);','  }, [terminalTheme,mobileEmbedded]);');
replace('  const receiveWatchEvents = useCallback((confirmed: ScenarioWatch[]) => {','  const receiveWatchEvents = useCallback((confirmed: ScenarioWatch[]) => {\n    if(mobileEmbedded)mobileWatchEvents?.(confirmed);');
replace('      return fresh.length ? [...previous, ...fresh] : previous;\n    });\n  }, []);','      return fresh.length ? [...previous, ...fresh] : previous;\n    });\n  }, [mobileEmbedded,mobileWatchEvents,mobileActive]);');
// Keep the original workspace mounted, but pause its primary data transports.
replace('  // Exchange metadata is discovered independently of candle polling.\n  // A missing market listing may never be represented as full market coverage.\n  useEffect(() => {','  // Exchange metadata is discovered independently of candle polling.\n  // A missing market listing may never be represented as full market coverage.\n  useEffect(() => {\n    if(mobileEmbedded&&!mobileActive)return;');
replace('  }, [catalogReload, binanceDataApproved]);','  }, [catalogReload, binanceDataApproved,mobileEmbedded,mobileActive]);');
replace('    const delay = nextCatalogCheckDelay(catalogStatus, Date.now(), lastCatalogAttemptRef.current);','    if(mobileEmbedded&&!mobileActive)return;\n    const delay = nextCatalogCheckDelay(catalogStatus, Date.now(), lastCatalogAttemptRef.current);');
replace('  }, [catalogStatus, catalogReload]);','  }, [catalogStatus, catalogReload,mobileEmbedded,mobileActive]);');
replace('    const onOffline = () => { connectivityLostRef.current = true; };','    if(mobileEmbedded&&!mobileActive)return;\n    const onOffline = () => { connectivityLostRef.current = true; };');
replace('  }, [catalogStatus]);','  }, [catalogStatus,mobileEmbedded,mobileActive]);');
replace('    if (requestedSavedMarket||extendedResearch!==null) return;','    if (requestedSavedMarket||extendedResearch!==null||(mobileEmbedded&&!mobileActive)) return;');
replace('requestedSavedMarket,professionalPreview,candleVenue,extendedResearch]);','requestedSavedMarket,professionalPreview,candleVenue,extendedResearch,mobileEmbedded,mobileActive]);');
replace('useChartMidQuote(symbol, !extendedResearch && !replay && selectedIdentityReady && !binanceSelected)','useChartMidQuote(symbol, (!mobileEmbedded||mobileActive) && !extendedResearch && !replay && selectedIdentityReady && !binanceSelected)');
replace('symbol, interval, !extendedResearch && !replay && selectedIdentityReady,','symbol, interval, (!mobileEmbedded||mobileActive) && !extendedResearch && !replay && selectedIdentityReady,');
replace('import { VetoChartPositionPlan, type ChartPlanLevel, type ChartPlanPrices } from "./veto-chart-position-plan";','import { VetoChartPositionPlan, type ChartPlanLevel, type ChartPlanPrices } from "./veto-chart-position-plan";\nimport {projectCopilotContext} from "@/domain/veto-copilot-chart-context.mjs";\nimport {VetoCopilotObserver} from "./veto-copilot-observer";\nimport {VetoCopilotBlindSpots} from "./veto-copilot-blind-spots";');
replace('  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;','  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;\n  const mobileProjection=mobileEmbedded&&mobileActive&&designActive&&(workspace.size===1||!!replay||focus||activeWorkspacePane===0)?projectCopilotContext(context,selectedVerifiedMarket,candleSource,selected?{kind:"OBJECT",id:selected.id}:null,activeChartSliceKey):null;\n  const mobileDecisionVisible=mobileEmbedded&&mobileActive&&designActive&&!panelOpen&&(professionalDockSpace==="mobile"?designSection==="decisions"&&designSize!=="peek":designDesktop==="decisions");');
replace('const positionPlanner=(<VetoChartPositionPlan key=','const positionPlanner=(<VetoChartPositionPlan mobileGuardian={mobileEmbedded} key=');
replace('              {designActive&&<div className="vcd-decision-watch" ref={setDesignDecisionTarget}/> }','              {mobileDecisionVisible&&decisionChapter==="challenge"&&mobileProjection&&<VetoCopilotBlindSpots context={context} projection={mobileProjection} ru={ru}/>}\n              {mobileDecisionVisible&&decisionChapter==="watch"&&mobileProjection&&<VetoCopilotObserver key={mobileOwnerEpoch} context={context} projection={mobileProjection} ru={ru} onEvents={mobileObserverEvents}/>}\n              {designActive&&<div className="vcd-decision-watch" ref={setDesignDecisionTarget}/> }');
replace('import {VetoCopilotBlindSpots} from "./veto-copilot-blind-spots";','import {VetoCopilotBlindSpots} from "./veto-copilot-blind-spots";\nimport {VetoCopilotScenarioComparison} from "./veto-copilot-scenario-comparison";\nimport {VetoCopilotResearchSession} from "./veto-copilot-research-session";\nimport {VetoCopilotHistorical} from "./veto-copilot-historical";');
replace('              {mobileDecisionVisible&&decisionChapter==="challenge"&&mobileProjection&&<VetoCopilotBlindSpots context={context} projection={mobileProjection} ru={ru}/>}','              {mobileDecisionVisible&&decisionChapter==="scenarios"&&mobileProjection&&<VetoCopilotScenarioComparison context={context} projection={mobileProjection} ru={ru}/>}\n              {mobileDecisionVisible&&decisionChapter==="challenge"&&mobileProjection&&<VetoCopilotBlindSpots context={context} projection={mobileProjection} ru={ru}/>}\n              {mobileDecisionVisible&&decisionChapter==="evidence"&&mobileProjection&&<VetoCopilotResearchSession key={mobileOwnerEpoch} context={context} projection={mobileProjection} ru={ru} onMemory={()=>mobileOnMemory?.()}/>}\n              {mobileDecisionVisible&&decisionChapter==="evidence"&&mobileProjection&&replaying&&<VetoCopilotHistorical context={context} projection={mobileProjection} ru={ru}/> }');
// Strategy Intelligence receives the actual report and canonical Proof Desk result.
replace('const CORE_SYMBOLS = ["BTC", "ETH", "SOL"] as const;', 'const MobileStrategyValidation=lazy(()=>import("./veto-charts-v113-validation-panel").then(m=>({default:m.VetoChartsValidationPanel})));\nconst CORE_SYMBOLS = ["BTC", "ETH", "SOL"] as const;');
replace('              <div className="vcd-group-body" id="vcd-body-intelligence">','              <div className="vcd-group-body" id="vcd-body-intelligence">\n              {mobileEmbedded&&mobileActive&&designActive&&!panelOpen&&!focus&&!replaying&&(professionalDockSpace==="mobile"?designSection==="intelligence"&&designSize!=="peek":designDesktop==="intelligence")&&<Suspense fallback={<small role="status">{ru?"Загрузка лаборатории…":"Loading research lab…"}</small>}><MobileStrategyValidation mobileSignature ru={ru}/></Suspense>}');
// Keep the original V169 desk visible-only on mobile; remote research
// receipts and outcomes remain subject to separate mobile API admission.
replace('{view.mode!=="clean" && !researchOnlySelected && !replaying &&','{view.mode!=="clean" && !researchOnlySelected && !replaying && (!mobileEmbedded||(mobileActive&&!panelOpen&&!focus&&(professionalDockSpace==="mobile"?designSection==="intelligence"&&designSize!=="peek":designDesktop==="intelligence"))) &&');
replace('<VetoV169ResearchDesk key={symbol} symbol={symbol}\n                  market={selectedVerifiedMarket??null}', '<VetoV169ResearchDesk key={symbol} symbol={symbol} mobileLocalOnly={mobileEmbedded}\n                  market={selectedVerifiedMarket??null}');
replace('{!focus && researchOnlySelected && !replaying &&\n          selectedVerifiedMarket?.venue==="Binance"', '{!focus && researchOnlySelected && !replaying && (!mobileEmbedded||mobileActive) &&\n          selectedVerifiedMarket?.venue==="Binance"');
replace('<VetoV169ResearchDesk key={symbol} symbol={symbol}\n              market={selectedVerifiedMarket}', '<VetoV169ResearchDesk key={symbol} symbol={symbol} mobileLocalOnly={mobileEmbedded}\n              market={selectedVerifiedMarket}');
writeFileSync(path,code);
const deskPath=join(dir,'src/components/charts/veto-charts-v169-research-desk.tsx');
let desk=readFileSync(deskPath,'utf8');
function deskReplace(from,to){if(desk.split(from).length!==2)throw Error('MOBILE_RESEARCH_DESK_DRIFT: '+from.slice(0,90));desk=desk.replace(from,to)}
deskReplace('({symbol,market,ru,replaying,historicalViewport}:{','({symbol,market,ru,replaying,historicalViewport,mobileLocalOnly=false}:{');
deskReplace('  historicalViewport:boolean;\n}){','  historicalViewport:boolean;mobileLocalOnly?:boolean;\n}){');
deskReplace('    if(typeof window==="undefined"||','    if(mobileLocalOnly||typeof window==="undefined"||');
deskReplace('{state.receipt?.status==="READY"&&!stale&&memoryInstrument&&','{!mobileLocalOnly&&state.receipt?.status==="READY"&&!stale&&memoryInstrument&&');
deskReplace('{memoryInstrument&&<Suspense fallback={null}>','{!mobileLocalOnly&&memoryInstrument&&<Suspense fallback={null}>');
deskReplace('        <Suspense fallback={null}>\n          <VetoV174OutcomeDesk','        {!mobileLocalOnly&&<Suspense fallback={null}>\n          <VetoV174OutcomeDesk');
deskReplace('            market={market} ru={ru}/>\n        </Suspense>','            market={market} ru={ru}/>\n        </Suspense>}\n        {mobileLocalOnly&&<small>{ru?"Серверная сверка, история и исходы ожидают приёмки мобильного API.":"Server crosscheck, memory and outcomes await mobile API acceptance."}</small>}');
writeFileSync(deskPath,desk);

// Adapt only the presentation of the original validation panel. The run,
// candle source, cost presets, validation engine and Proof Desk remain shared.
const validationPath=join(dir,'src/components/charts/veto-charts-v113-validation-panel.tsx');
let validation=readFileSync(validationPath,'utf8');
function validationReplace(from,to){if(validation.split(from).length!==2)throw Error('MOBILE_STRATEGY_ADAPTER_DRIFT: '+from.slice(0,90));validation=validation.replace(from,to)}
validationReplace('import {buildVetoProofDesk} from "@/domain/veto-proof-desk";','import {buildVetoProofDesk} from "@/domain/veto-proof-desk";\nimport {VetoCopilotStrategyReview} from "./veto-copilot-strategy-review";');
validationReplace('export function VetoChartsValidationPanel(){','export function VetoChartsValidationPanel({mobileSignature=false,ru=true}:{mobileSignature?:boolean;ru?:boolean}={}){\n const tr=(en:string,r:string)=>ru?r:en;\n const [mobileOpen,setMobileOpen]=useState(false);');
validationReplace('   const now=Date.now();\n   const closed=history.filter(bar=>bar.closeTime<now);','   if(controller.signal.aborted)throw Error("REQUEST_ABORTED");\n   const now=Date.now();\n   const closed=history.filter(bar=>bar.closeTime<now);\n   if(mobileSignature&&fundingMode==="historical"&&closed.length<280)throw Error("FUNDING_HISTORY_REQUIRES_280_CLOSED_BARS");');
validationReplace('   setReport(validateStrategies(history,{','   if(controller.signal.aborted)throw Error("REQUEST_ABORTED");\n   setReport(validateStrategies(history,{');
validationReplace('  }catch(e){if(epoch.current===n)setError(controller.signal.aborted?','  }catch(e){if(epoch.current===n)setError(mobileSignature?(controller.signal.aborted?"REQUEST_ABORTED":e instanceof Error&&e.message==="FUNDING_HISTORY_REQUIRES_280_CLOSED_BARS"?e.message:"SOURCE_UNAVAILABLE"):controller.signal.aborted?');
validationReplace(' const costs=VALIDATION_COST_PRESETS[preset];\n return <section',' const costs=VALIDATION_COST_PRESETS[preset];\n if(mobileSignature)return <section className="mobile-strategy-lab" data-mobile-strategy-lab>\n  <button type="button" className="mobile-strategy-toggle" aria-expanded={mobileOpen} onClick={()=>{if(mobileOpen)reset();setMobileOpen(v=>!v)}}><FlaskConical size={18}/><span><strong>VETO Strategy Intelligence</strong><small>{tr("Historical validation · Proof Desk","Историческая проверка · Proof Desk")}</small></span><ArrowRight size={16}/></button>\n  {mobileOpen&&<div className="mobile-strategy-body"><p>{tr("Independent research on Hyperliquid closed candles, not the current chart or a live signal. Three chronological windows, next-bar entry and modeled costs.","Отдельное исследование закрытых свечей Hyperliquid, не текущий график и не торговый сигнал. Три хронологических окна, вход на следующей свече и модельные издержки.")}</p>\n  <div className="mobile-strategy-fields"><label>{tr("Market","Рынок")}<select value={coin} onChange={e=>{setCoin(e.target.value as Coin);reset()}}>{["BTC","ETH","SOL"].map(v=><option key={v}>{v}</option>)}</select></label>\n  <label>{tr("Interval","Интервал")}<select value={interval} onChange={e=>{setInterval(e.target.value as Interval);reset()}}><option value="1h">1h</option><option value="4h">4h</option></select></label>\n  <label>{tr("Cost scenario","Издержки")}<select value={preset} onChange={e=>{setPreset(e.target.value as Preset);reset()}}><option value="base">{tr("Base","Базовые")}</option><option value="stress">{tr("Stress","Стресс")}</option><option value="extreme">{tr("Extreme","Экстремальные")}</option></select></label>\n  <label>Funding<select value={fundingMode} onChange={e=>{setFundingMode(e.target.value as FundingMode);reset()}}><option value="assumed">{tr("Assumed rate","Условная ставка")}</option><option value="historical">{tr("Observed rates","История ставок")}</option></select></label></div>\n  <small>{tr("Fee / slippage per side","Комиссия / проскальзывание за сторону")}: {costs.feeBps} / {costs.slippageBps} bps · {tr("Funding","Funding")}: {fundingMode==="historical"?tr("Observed rates, modeled payments","История ставок, оценка платежей"):costs.fundingBpsPer8h+" bps / 8h"}</small>\n  <button type="button" className="mobile-strategy-run" disabled={loading} onClick={()=>void run()}>{loading?tr("Checking source…","Проверяем источник…"):tr("Run historical validation","Запустить историческую проверку")}</button>\n  {loading&&<button type="button" onClick={reset}>{tr("Cancel","Отмена")}</button>}\n  {error&&<p role="alert">{error==="REQUEST_ABORTED"?tr("Request cancelled or timed out.","Запрос отменён или истекло время."):error==="FUNDING_HISTORY_REQUIRES_280_CLOSED_BARS"?tr("Observed funding requires at least 280 closed bars; no assumed rate substituted.","Для истории funding нужно минимум 280 закрытых свечей; условная ставка не подставлена."):tr("Market source unavailable.","Источник рынка недоступен.")}</p>}\n  {report?<VetoCopilotStrategyReview report={report} proof={proof} ru={ru}/>:!loading&&!error&&<small>{tr("No experiment run. No results invented.","Проверка не запускалась. Подставных результатов нет.")}</small>}\n  <small>WAIT · {tr("No execution authority","Без полномочий на исполнение")}</small></div>}</section>;\n return <section');
writeFileSync(validationPath,validation);

// Attach the original Risk Guardian to the existing planner's exact model preview.
const riskPath=join(dir,'src/components/charts/veto-chart-position-plan.tsx');
let riskCode=readFileSync(riskPath,'utf8');
function riskReplace(from,to){if(riskCode.split(from).length!==2)throw Error('COPILOT_RISK_ADAPTER_DRIFT: '+from.slice(0,90));riskCode=riskCode.replace(from,to)}
riskReplace('import { useState } from "react";','import { useState } from "react";\nimport {VetoCopilotRiskGuardian} from "./veto-copilot-risk-guardian";');
riskReplace('  suggestedSide,\n  ru,\n}: {','  suggestedSide,\n  ru,\n  mobileGuardian=false,\n}: {');
riskReplace('  ru: boolean;\n}) {','  ru: boolean;\n  mobileGuardian?:boolean;\n}) {');
riskReplace('      {!ready ? (','      {mobileGuardian&&<VetoCopilotRiskGuardian review={review} preview={preview} ru={ru}/>}\n      {!ready ? (');
writeFileSync(riskPath,riskCode);
console.log('MOBILE_CHART_SOURCE',sha,pinnedTree,'existing full React component, restricted preview adapter');

// Extract the existing portfolio editor as a component with app-local navigation.
// No changes to portfolio math or input semantics.
const scenarioPath=join(dir,'src/routes/_shell.portfolio-scenarios.tsx');
let scenario=readFileSync(scenarioPath,'utf8');
function scenarioReplace(from,to){if(scenario.split(from).length!==2)throw Error('PORTFOLIO_ADAPTER_SOURCE_DRIFT: '+from.slice(0,90));scenario=scenario.replace(from,to)}
scenarioReplace('import { createFileRoute, Link } from "@tanstack/react-router";\n','');
const routeStart=scenario.indexOf('export const Route = createFileRoute(');
const routeEnd=scenario.indexOf('const inputs =',routeStart);
if(routeStart<0||routeEnd<routeStart)throw Error('PORTFOLIO_ROUTE_DRIFT');
scenario=scenario.slice(0,routeStart)+scenario.slice(routeEnd);
const pageStart=scenario.indexOf('function ScenarioPage()');
const pageEnd=scenario.indexOf('function ScenarioEditor(',pageStart);
if(pageStart<0||pageEnd<pageStart)throw Error('PORTFOLIO_PAGE_DRIFT');
scenario=scenario.slice(0,pageStart)+scenario.slice(pageEnd);
scenarioReplace('function ScenarioEditor({ symbol }: { symbol: string | undefined }) {','export function ScenarioEditor({ symbol, onOpenAsset }: { symbol: string | undefined; onOpenAsset?: (symbol:string)=>void }) {');
scenarioReplace('symbol ? [empty(symbol)] : []','symbol && lookup.has(symbol) ? [empty(symbol)] : []');
const navStart=scenario.indexOf('      <nav aria-label='),navEnd=scenario.indexOf('</nav>',navStart);
if(navStart<0||navEnd<navStart)throw Error('PORTFOLIO_NAV_DRIFT');
scenario=scenario.slice(0,navStart)+scenario.slice(navEnd+6);
scenarioReplace('<Link to="/asset/$symbol" params={{ symbol: row.symbol }}>{row.symbol}</Link>','<button type="button" onClick={()=>onOpenAsset?.(row.symbol)}>{row.symbol}</button>');
// Mobile-only controlled form inputs: retain raw assumptions, never financial outputs.
scenarioReplace("export function ScenarioEditor({ symbol, onOpenAsset }: { symbol: string | undefined; onOpenAsset?: (symbol:string)=>void }) {","type MobilePortfolioDraft = {rows?:Row[];feeBps?:string};\nexport function ScenarioEditor({ symbol, onOpenAsset, draft, onDraftChange }: { symbol: string | undefined; onOpenAsset?: (symbol:string)=>void; draft?:MobilePortfolioDraft|null; onDraftChange?:(patch:MobilePortfolioDraft)=>void }) {");
scenarioReplace("  const [rows, setRows] = useState<Row[]>(symbol && lookup.has(symbol) ? [empty(symbol)] : []);\n  const [feeBps,setFeeBps]=useState(\"0\");","  const [localRows, setLocalRows] = useState<Row[]>(symbol && lookup.has(symbol) ? [empty(symbol)] : []);\n  const [localFee,setLocalFee]=useState(\"0\");\n  const rows=draft?.rows??localRows;\n  const feeBps=draft?.feeBps??localFee;\n  const setRows=(value:Row[])=>onDraftChange?onDraftChange({rows:value}):setLocalRows(value);\n  const setFeeBps=(value:string)=>onDraftChange?onDraftChange({feeBps:value}):setLocalFee(value);");
const valuationPath=join(dir,'src/components/markets/veto-invest-valuation.tsx');
let valuationSource=readFileSync(valuationPath,'utf8');
function valuationReplace(from,to){if(valuationSource.split(from).length!==2)throw Error('VALUATION_ADAPTER_SOURCE_DRIFT: '+from.slice(0,90));valuationSource=valuationSource.replace(from,to)}
valuationReplace("export function VetoInvestValuation() {","type MobileValuationDraft = { form?: Form; sensitivityStep?: number };\nexport function VetoInvestValuation({draft,onDraftChange}: {draft?: MobileValuationDraft|null; onDraftChange?: (patch:MobileValuationDraft)=>void} = {}) {");
valuationReplace("  const [form, setForm] = useState(initial);\n  const [sensitivityStep, setSensitivityStep] = useState(1);","  const [localForm, setLocalForm] = useState(initial);\n  const [localStep, setLocalStep] = useState(1);\n  const form = draft?.form ?? localForm;\n  const sensitivityStep = draft?.sensitivityStep ?? localStep;\n  const setForm = (value:Form) => onDraftChange ? onDraftChange({form:value}) : setLocalForm(value);\n  const setSensitivityStep = (value:number) => onDraftChange ? onDraftChange({sensitivityStep:value}) : setLocalStep(value);");
writeFileSync(valuationPath,valuationSource);
writeFileSync(join(dir,'src/routes/mobile-portfolio-editor.tsx'),scenario);
console.log('MOBILE_PORTFOLIO_EDITOR: original component with app-local navigation');

// EYE official macro desk: exact client-only source overlay; no server imports.
const globalManifest=JSON.parse(readFileSync(join(root,'mobile/global-source-manifest.json'),'utf8'));
if(globalManifest.sources.length!==12)throw Error('GLOBAL_SOURCE_MANIFEST_DRIFT');
const macroPaths=new Set(['src/domain/eye-official-macro.ts','src/domain/eye-macro-calendar.ts','src/domain/eye-macro-statistics.ts','src/components/charts/veto-eye-official-macro.tsx','src/components/charts/veto-eye-official-macro.css']);
let macroCount=0;
for(const entry of globalManifest.sources){
 if(!/^mobile\/\.global-source\/(?:src\/domain\/[a-z-]+\.(?:ts|mjs|d\.mts)|src\/components\/charts\/[a-z-]+\.(?:tsx|css)|tests\/[a-z-]+\.test\.mjs)$/.test(entry.path)||!/^[a-f0-9]{40}$/.test(entry.sha))throw Error('GLOBAL_SOURCE_PATH');
 const source=join(root,entry.path);
 if(git(['hash-object',source],{encoding:'utf8'}).trim()!==entry.sha)throw Error('GLOBAL_SOURCE_HASH: '+entry.path);
 const relative=entry.path.slice('mobile/.global-source/'.length);
 if(!macroPaths.has(relative))continue;
 if(entry.ref!=='7d728037cf125b0b116bfc636dfac0cbeaaf7381')throw Error('MACRO_SOURCE_REVISION');
 const target=join(dir,relative);mkdirSync(dirname(target),{recursive:true});cpSync(source,target);macroCount++;
}
if(macroCount!==macroPaths.size)throw Error('MACRO_SOURCE_COUNT');
const macroPath=join(dir,'src/components/charts/veto-eye-official-macro.tsx');
let macro=readFileSync(macroPath,'utf8');
function macroReplace(from,to){if(macro.split(from).length!==2)throw Error('MACRO_ADAPTER_DRIFT: '+from.slice(0,90));macro=macro.replace(from,to)}
macroReplace('  ru,exploreRevision=0\n}:{ru:boolean;exploreRevision?:number}){','  ru,exploreRevision=0,mobile=false\n}:{ru:boolean;exploreRevision?:number;mobile?:boolean}){');
macroReplace('        const response=await fetch("/api/eye-official-macro",{\n          cache:"no-store",signal:AbortSignal.any([','        const response=await fetch(mobile?"https://vetointelligence.com/api/eye-official-macro":"/api/eye-official-macro",{\n          ...(mobile?{credentials:"omit" as const,redirect:"error" as const,headers:{Accept:"application/json"}}:{}),cache:"no-store",signal:AbortSignal.any([');
macroReplace('  },[open,revision]);','  },[open,revision,mobile]);\n  useEffect(()=>{if(!mobile||!open||!data)return;const remaining=20*60000-(Date.now()-data.fetchedAt);const id=window.setTimeout(()=>{setData(null);setStatus("error")},Math.max(0,remaining));return()=>window.clearTimeout(id)},[mobile,open,data]);');
writeFileSync(macroPath,macro);


// MOBILE-NATIVE-RECOVERY-P0: adapt the original pinned renderer without changing its source tree.
const recoveryCanvasPath=join(dir,'src/components/charts/veto-charts-canvas.tsx');
let recoveryCanvas=readFileSync(recoveryCanvasPath,'utf8');
cpSync(join(root,'mobile/src/chart-recovery.ts'),join(dir,'src/domain/mobile-chart-recovery.ts'));
const recoveryCanvasEdits=[
  [
    "import {panPriceViewport,zoomPriceViewport,resolvePriceViewport,priceChartPinchAxes,pinchPriceViewport,type PriceViewport} from \"@/domain/chart-price-viewport\";",
    "import {panPriceViewport,zoomPriceViewport,resolvePriceViewport,priceChartPinchAxes,pinchPriceViewport,type PriceViewport} from \"@/domain/chart-price-viewport\";\nimport {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable} from \"@/domain/mobile-chart-recovery\";"
  ],
  [
    "    const root=host.current.closest(\".v10-workspace\");",
    "    const root=host.current.closest(\".v10-workspace\");\n    const appMain=host.current.closest<HTMLElement>(\".app>main\");\n    const appNav=appMain?.parentElement?.querySelector<HTMLElement>(\":scope > nav\");"
  ],
  [
    "        if(!node)return;\n        const viewportHeight=",
    "        if(!node||node.getBoundingClientRect().width<=0)return;\n        const viewportHeight="
  ],
  [
    "        const available=Math.floor((normalViewport?.height??viewportHeight)-top-dockHeight-footer-8);",
    "        // Mobile owns a bounded scroll container; document viewport is not the layout contract.\n        // Recover the content-relative position so scrolling cannot increase the plot height.\n        if(appMain&&keyboardLikely)return;\n        const plotTop=svg.current?.getBoundingClientRect().top??node.getBoundingClientRect().top;\n        const mainRect=appMain?.getBoundingClientRect();\n        const mainPadding=appMain?parseFloat(getComputedStyle(appMain).paddingBottom)||0:0;\n        const available=Math.floor(appMain&&mainRect&&appMain.clientHeight>0\n          ? embeddedPlotAvailable(appMain.clientHeight,mainRect.top,plotTop,appMain.scrollTop,dockHeight,footer,mainPadding)\n          : (normalViewport?.height??viewportHeight)-top-dockHeight-footer-8);"
  ],
  [
    "    observer.observe(host.current);\n    root?.querySelectorAll(",
    "    observer.observe(host.current);\n    if(appMain)observer.observe(appMain);\n    if(appNav)observer.observe(appNav);\n    root?.querySelectorAll("
  ],
  [
    "    drawingHeld?:boolean;",
    "    drawingHeld?:boolean;\n    pricePanIntent?:boolean|null;"
  ],
  [
    "      if(recoveryLayout&&Math.abs(dy)>=3)updatePriceRange(panPriceViewport(drag.priceRange,dy,drag.plotCssHeight));",
    "      // Lock intent for this pointer stream; a diagonal drift cannot detach AutoScale.\n      if(recoveryLayout){\n        drag.pricePanIntent=pricePanIntent(drag.pricePanIntent??null,dx,dy,manualPriceRef.current!==null);\n        if(drag.pricePanIntent===true){\n          const next=panPriceViewport(drag.priceRange,dy,drag.plotCssHeight);\n          if(manualPriceRef.current!==null||next.low!==drag.priceRange.low||next.high!==drag.priceRange.high)updatePriceRange(next);\n        }\n      }"
  ],
  [
    "      {!g ? (",
    "      {recoveryLayout&&manualPriceRange&&g&&visibleClosedCandles(g.rows,g.low,g.high)===0&&<div data-veto-price-outside role=\"status\"><small>{ru?\"Свечи вне ручной шкалы цен.\":\"Candles are outside the manual price scale.\"}</small> <button type=\"button\" onClick={()=>{updatePriceRange(null);setPriceZoom(1);}}>{ru?\"Автошкала\":\"Restore AutoScale\"}</button></div>}\n      {!g ? ("
  ],
  [
    "          data-bars={g.rows.length}",
    "          data-veto-visible-candles={visibleClosedCandles(g.rows,g.low,g.high)}\n          data-bars={g.rows.length}"
  ]
];
for(const [from,to] of recoveryCanvasEdits){if(recoveryCanvas.split(from).length!==2)throw Error('MOBILE_RECOVERY_CANVAS_DRIFT: '+from.slice(0,90));recoveryCanvas=recoveryCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,recoveryCanvas);
console.log('MOBILE_NATIVE_RECOVERY: '+recoveryCanvasEdits.length+' unique original renderer anchors');

// MOBILE-RECOVERY-P02: keep original navigation actions and section bodies, relocate their presentation.
let mobilePresentation=readFileSync(path,'utf8');
const mobilePresentationEdits=[
  [
    "      {designActive&&<nav className=\"vcd-mobile-dock\" aria-label={ru?\"Разделы терминала\":\"Terminal sections\"}>\n        {([[\"chart\",ChartCandlestick,ru?\"График\":\"Chart\"],[\"intelligence\",Activity,ru?\"Аналитика\":\"Intelligence\"],[\"decisions\",TrendingUp,ru?\"Решения\":\"Decisions\"],[\"live\",Radar,\"LIVE\"],[\"more\",MoreHorizontal,ru?\"Ещё\":\"More\"]] as const).map(([name,Icon,label])=>\n          <button key={name} type=\"button\" ref={name===\"more\"?moreTriggerRef:undefined}\n            aria-current={designSection===name?\"page\":undefined}\n            aria-expanded={name===\"chart\"?undefined:designSection===name}\n            aria-controls={name===\"chart\"?undefined:panelOpen&&designSection===name?\"v11-intelligence-inspector\":\"vcd-body-\"+name}\n            onClick={()=>designNavigate(name)}><Icon size={19}/><span>{label}</span></button>)}\n      </nav>}\n",
    "      {!mobileEmbedded&&designActive&&<nav className=\"vcd-mobile-dock\" aria-label={ru?\"Разделы терминала\":\"Terminal sections\"}>\n        {([[\"chart\",ChartCandlestick,ru?\"График\":\"Chart\"],[\"intelligence\",Activity,ru?\"Аналитика\":\"Intelligence\"],[\"decisions\",TrendingUp,ru?\"Решения\":\"Decisions\"],[\"live\",Radar,\"LIVE\"],[\"more\",MoreHorizontal,ru?\"Ещё\":\"More\"]] as const).map(([name,Icon,label])=>\n          <button key={name} type=\"button\" ref={name===\"more\"?moreTriggerRef:undefined}\n            aria-current={designSection===name?\"page\":undefined}\n            aria-expanded={name===\"chart\"?undefined:designSection===name}\n            aria-controls={name===\"chart\"?undefined:panelOpen&&designSection===name?\"v11-intelligence-inspector\":\"vcd-body-\"+name}\n            onClick={()=>designNavigate(name)}><Icon size={19}/><span>{label}</span></button>)}\n      </nav>}\n"
  ],
  [
    "      {researchActive?researchContent:<>",
    "      {mobileEmbedded&&designActive&&!focus&&<div className=\"mobile-chart-tools\" role=\"group\" aria-label={ru?\"Инструменты графика\":\"Chart tools\"}>\n        {([[\"chart\",ChartCandlestick,ru?\"График\":\"Chart\"],[\"intelligence\",Activity,ru?\"Аналитика\":\"Intelligence\"],[\"decisions\",TrendingUp,ru?\"Решения\":\"Decisions\"],[\"live\",Radar,\"LIVE\"],[\"more\",MoreHorizontal,ru?\"Ещё\":\"More\"]] as const).map(([name,Icon,label])=>\n          <button key={name} type=\"button\" ref={name===\"more\"?moreTriggerRef:undefined}\n            aria-pressed={designSection===name}\n            aria-expanded={name===\"chart\"?undefined:designSection===name}\n            aria-controls={name===\"chart\"?undefined:panelOpen&&designSection===name?\"v11-intelligence-inspector\":\"vcd-body-\"+name}\n            onClick={()=>designNavigate(name)}><Icon size={19}/><span>{label}</span></button>)}\n      </div>}\n      {researchActive?researchContent:<>"
  ],
  [
    "  const [designSize,setDesignSize]=useState<\"peek\"|\"half\"|\"full\">(\"half\");",
    "  const [designSize,setDesignSize]=useState<\"peek\"|\"half\"|\"full\">(\"half\");\n  const mobileSheetDrag=useRef<{id:number;y:number}|null>(null);"
  ],
  [
    "      <div className=\"vcd-sheet-heading\">\n        <strong>",
    "      <div className=\"vcd-sheet-heading\">\n        {mobileEmbedded&&<button type=\"button\" className=\"mobile-sheet-handle\" aria-label={ru?\"Изменить высоту панели\":\"Resize section sheet\"}\n          onPointerDown={event=>{if(!event.isPrimary||event.button!==0)return;mobileSheetDrag.current={id:event.pointerId,y:event.clientY};event.currentTarget.setPointerCapture(event.pointerId);}}\n          onPointerUp={event=>{const drag=mobileSheetDrag.current;mobileSheetDrag.current=null;if(drag?.id!==event.pointerId)return;const delta=event.clientY-drag.y;if(Math.abs(delta)>=36){setDesignSize(current=>delta<0?(current===\"peek\"?\"half\":\"full\"):(current===\"full\"?\"half\":\"peek\"));}else{setDesignSize(current=>current===\"peek\"?\"half\":current===\"half\"?\"full\":\"peek\");}}}\n          onPointerCancel={()=>{mobileSheetDrag.current=null;}} onLostPointerCapture={()=>{mobileSheetDrag.current=null;}}\n          onKeyDown={event=>{if(event.key===\"Enter\"||event.key===\" \"){event.preventDefault();setDesignSize(current=>current===\"peek\"?\"half\":current===\"half\"?\"full\":\"peek\");}}}><span aria-hidden=\"true\"/></button>}\n        <strong>"
  ],
  [
    "      data-vcd-review={designActive?\"true\":undefined}",
    "      data-mobile-chart-presentation={mobileEmbedded?\"true\":undefined}\n      data-vcd-review={designActive?\"true\":undefined}"
  ]
];
for(const [from,to] of mobilePresentationEdits){if(mobilePresentation.split(from).length!==2)throw Error('MOBILE_PRESENTATION_DRIFT: '+from.slice(0,100));mobilePresentation=mobilePresentation.replace(from,to);}
writeFileSync(path,mobilePresentation);
console.log('MOBILE_PRESENTATION: '+mobilePresentationEdits.length+' original anchors');

// P05: responsive decisions belong to the embedded pane, not the outer desktop screen.
const adaptiveExperienceEdits=[
 ['      setProfessionalDockSpace(!desktop.matches ? "mobile" :','      setProfessionalDockSpace((mobileEmbedded?width<=900:!desktop.matches) ? "mobile" :'],
 ['  }, [professionalPreview,extendedResearch]);','  }, [professionalPreview,extendedResearch,mobileEmbedded]);']
];
let adaptiveExperience=readFileSync(path,'utf8');
for(const [from,to] of adaptiveExperienceEdits){if(adaptiveExperience.split(from).length!==2)throw Error('MOBILE_ADAPTIVE_EXPERIENCE_DRIFT: '+from);adaptiveExperience=adaptiveExperience.replace(from,to);}
writeFileSync(path,adaptiveExperience);
const adaptivePanelPath=join(dir,'src/components/charts/veto-charts-context-panel.tsx');
let adaptivePanel=readFileSync(adaptivePanelPath,'utf8');
const adaptivePanelFrom=`    const media = window.matchMedia("(max-width:900px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);`;
const adaptivePanelTo=`    const media = window.matchMedia("(max-width:900px)");
    const embedded=panelRef.current?.closest<HTMLElement>(".embedded-terminal");
    const update = () => setMobile(embedded?embedded.clientWidth<=900:media.matches);
    const resize=embedded?new ResizeObserver(update):null;
    if(embedded)resize?.observe(embedded);
    update();
    media.addEventListener("change", update);
    return () => {resize?.disconnect();media.removeEventListener("change", update);};`;
if(adaptivePanel.split(adaptivePanelFrom).length!==2)throw Error('MOBILE_ADAPTIVE_PANEL_DRIFT');
writeFileSync(adaptivePanelPath,adaptivePanel.replace(adaptivePanelFrom,adaptivePanelTo));
let adaptiveCanvas=readFileSync(recoveryCanvasPath,'utf8');
const adaptiveCanvasEdits=[
 ['    const appMain=host.current.closest<HTMLElement>(".app>main");','    const outerMain=host.current.closest<HTMLElement>(".app>main");\n    const pane=host.current.closest<HTMLElement>(".pane-slot");\n    const appMain=pane??outerMain;'],
 ['    const appNav=appMain?.parentElement?.querySelector<HTMLElement>(":scope > nav");','    const appNav=outerMain?.parentElement?.querySelector<HTMLElement>(":scope > nav");'],
 ['        const mainRect=appMain?.getBoundingClientRect();','        const scrollHost=pane?.parentElement?.classList.contains("split")?pane:outerMain;\n        const mainRect=scrollHost?.getBoundingClientRect();'],
 ['        const mainPadding=appMain?parseFloat(getComputedStyle(appMain).paddingBottom)||0:0;','        const mainPadding=scrollHost?parseFloat(getComputedStyle(scrollHost).paddingBottom)||0:0;'],
 ['Math.floor(appMain&&mainRect&&appMain.clientHeight>0','Math.floor(scrollHost&&mainRect&&scrollHost.clientHeight>0'],
 ['embeddedPlotAvailable(appMain.clientHeight,mainRect.top,plotTop,appMain.scrollTop,dockHeight,footer,mainPadding)','embeddedPlotAvailable(scrollHost.clientHeight,mainRect.top,plotTop,scrollHost.scrollTop,dockHeight,footer,mainPadding)'],
 ['    if(appMain)observer.observe(appMain);','    if(appMain)observer.observe(appMain);\n    if(outerMain&&outerMain!==appMain)observer.observe(outerMain);']
];
for(const [from,to] of adaptiveCanvasEdits){if(adaptiveCanvas.split(from).length!==2)throw Error('MOBILE_ADAPTIVE_CANVAS_DRIFT: '+from);adaptiveCanvas=adaptiveCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,adaptiveCanvas);
console.log('MOBILE_ADAPTIVE_LAYOUT: original terminal pane-aware guards applied');

// P05: keep expensive LIVE and replay work scoped to visible, focused chart surfaces.
let activityScopedExperience=readFileSync(path,'utf8');
const activityScopeEdits=[
  [
    "    setClock(Date.now());\n    const timer = window.setInterval(() => setClock(Date.now()), 15_000);\n    return () => window.clearInterval(timer);\n    // Initial hydration only; the provider retains the chosen locale afterward.\n    // eslint-disable-next-line react-hooks/exhaustive-deps\n  }, []);",
    "    // Initial hydration only; the provider retains the chosen locale afterward.\n    // eslint-disable-next-line react-hooks/exhaustive-deps\n  }, []);\n  useEffect(()=>{\n    if(mobileEmbedded&&!mobileActive)return;\n    setClock(Date.now());\n    const timer=window.setInterval(()=>setClock(Date.now()),15000);\n    return()=>window.clearInterval(timer);\n  },[mobileEmbedded,mobileActive]);"
  ],
  [
    "    if (!playing || !replaying) return;\n    const timer = window.setInterval(",
    "    if (!playing || !replaying || (mobileEmbedded&&!mobileActive)) return;\n    const timer = window.setInterval("
  ],
  [
    "  }, [playing, replaying, replaySpeed]);",
    "  }, [playing, replaying, replaySpeed,mobileEmbedded,mobileActive]);\n  useEffect(()=>{if(mobileEmbedded&&!mobileActive)setPlaying(false)},[mobileEmbedded,mobileActive]);"
  ],
  [
    "    const onShortcut = (event: globalThis.KeyboardEvent) => {\n      if(extendedResearch)return;",
    "    const onShortcut = (event: globalThis.KeyboardEvent) => {\n      if(extendedResearch||(mobileEmbedded&&(!mobileActive||!workspaceRef.current?.contains(event.target as Node))))return;"
  ],
  [
    "  }, [extendedResearch]);\n  useEffect(() => {\n    if (!lensOpen) return;",
    "  }, [extendedResearch,mobileEmbedded,mobileActive]);\n  useEffect(() => {\n    if (!lensOpen||(mobileEmbedded&&!mobileActive)) return;"
  ],
  [
    "    const onEscape = (event: KeyboardEvent) => {\n      if (event.key !== \"Escape\"",
    "    const onEscape = (event: KeyboardEvent) => {\n      if(mobileEmbedded&&!workspaceRef.current?.contains(event.target as Node))return;\n      if (event.key !== \"Escape\""
  ],
  [
    "  },[lensOpen]);\n  const closePanel",
    "  },[lensOpen,mobileEmbedded,mobileActive]);\n  const closePanel"
  ],
  [
    "    const escape = (event: KeyboardEvent) => {\n      if (event.key !== \"Escape\"",
    "    const escape = (event: KeyboardEvent) => {\n      if(mobileEmbedded&&(!mobileActive||!workspaceRef.current?.contains(event.target as Node)))return;\n      if (event.key !== \"Escape\""
  ],
  [
    "railExpanded,railHidden,extendedResearch,closePanel]);",
    "railExpanded,railHidden,extendedResearch,closePanel,mobileEmbedded,mobileActive]);"
  ],
  [
    "    if(extendedResearch)return;\n    window.addEventListener(\"keydown\", handler);",
    "    if(extendedResearch||(mobileEmbedded&&!mobileActive))return;\n    window.addEventListener(\"keydown\", handler);"
  ],
  [
    "  }, [changeDrawingHistory, replaying, storageError, storageReady,extendedResearch]);",
    "  }, [changeDrawingHistory, replaying, storageError, storageReady,extendedResearch,mobileEmbedded,mobileActive]);"
  ],
  [
    "        replaying ||\n        storageError ||",
    "        (mobileEmbedded&&!workspaceRef.current?.contains(event.target as Node)) ||\n        replaying ||\n        storageError ||"
  ],
  [
    "    if(!designRecovery||designSection===\"chart\")return;",
    "    if(!designRecovery||designSection===\"chart\"||(mobileEmbedded&&!mobileActive))return;"
  ],
  [
    "    const handler=(event:KeyboardEvent)=>{\n      if(event.key===\"Escape\"",
    "    const handler=(event:KeyboardEvent)=>{\n      if(mobileEmbedded&&!workspaceRef.current?.contains(event.target as Node))return;\n      if(event.key===\"Escape\""
  ],
  [
    "chartMoreOpen,chartModeOpen,timeframeOpen]);\n  const openTab",
    "chartMoreOpen,chartModeOpen,timeframeOpen,mobileEmbedded,mobileActive]);\n  const openTab"
  ],
  [
    "            {!focus && !binanceSelected && <VetoLiveMarketStrip",
    "            {!focus && !binanceSelected && (!mobileEmbedded||(mobileActive&&designSection===\"live\")) && <VetoLiveMarketStrip"
  ]
];
for(const [from,to] of activityScopeEdits){if(activityScopedExperience.split(from).length!==2)throw Error('MOBILE_ACTIVITY_SCOPE_DRIFT: '+from.slice(0,100));activityScopedExperience=activityScopedExperience.replace(from,to);}
writeFileSync(path,activityScopedExperience);
console.log('MOBILE_ACTIVITY_SCOPE: '+activityScopeEdits.length+' source anchors');

// P06: reuse the pinned original 1/2/4 comparison renderer; no duplicate market feed or renderer.
cpSync(join(root,'mobile/src/comparison-context.ts'),join(dir,'src/domain/mobile-comparison-context.ts'));
let multiExperience=readFileSync(path,'utf8');
const multiExperienceEdits=[
  [
    "const selectWorkspacePane=(index:number)=>{if(index<0||index>=workspace.size||index===activeWorkspacePane)return;setActiveWorkspacePane(index);",
    "const selectWorkspacePane=(index:number)=>{if(index<0||index>=workspace.size||index===activeWorkspacePane)return;if(mobileEmbedded)mobileContext?.(null);setActiveWorkspacePane(index);"
  ],
  [
    "const expandWorkspacePane=(index:number)=>{if(index<0||index>=workspace.size)return;setActiveWorkspacePane(index);",
    "const expandWorkspacePane=(index:number)=>{if(index<0||index>=workspace.size)return;if(mobileEmbedded&&index!==activeWorkspacePane)mobileContext?.(null);setActiveWorkspacePane(index);"
  ],
  [
    "<ChartWorkspaceComparison workspace={workspace}",
    "<ChartWorkspaceComparison workspace={workspace} mobileActive={!mobileEmbedded||mobileActive} mobileContext={mobileEmbedded&&designActive?mobileContext:undefined}"
  ],
  [
    "  useEffect(()=>{if(!mobileEmbedded||!mobileContext)return;const m=selectedVerifiedMarket;mobileContext(m?{coin:m.coin,base:m.base,quote:m.quote,venue:m.venue,kind:m.kind,interval:extendedResearch??interval,state:replay?\"REPLAY\":extendedResearch?\"EXTENDED\":result.status,close:extendedResearch?null:result.lastCloseTime,selected:extendedResearch?null:selected?.id??null,point:!extendedResearch&&selectedIdentityReady&&!liveSourceUntrusted&&selected?{id:selected.id,kind:selected.kind,state:selected.state,source:selected.source,symbol:selected.symbol,interval:selected.interval,asOf:selected.asOf,confirmedAt:selected.confirmedAt,price:selected.price}:null}:null)},[mobileEmbedded,mobileContext,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.base,selectedVerifiedMarket?.quote,selectedVerifiedMarket?.venue,selectedVerifiedMarket?.kind,interval,extendedResearch,!!replay,result.status,result.lastCloseTime,selected,selectedIdentityReady,liveSourceUntrusted,mobileOwnerEpoch]);",
    ""
  ],
  [
    "  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;",
    "  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;\n  useEffect(()=>{if(!mobileEmbedded||!mobileContext||!mobileActive||(designActive&&!replay&&!focus&&workspace.size>1&&activeWorkspacePane!==0))return;const m=selectedVerifiedMarket;mobileContext(m?{coin:m.coin,base:m.base,quote:m.quote,venue:m.venue,kind:m.kind,interval:extendedResearch??interval,state:replay?\"REPLAY\":extendedResearch?\"EXTENDED\":result.status,close:extendedResearch?null:result.lastCloseTime,selected:extendedResearch?null:selected?.id??null,point:!extendedResearch&&selectedIdentityReady&&!liveSourceUntrusted&&selected?{id:selected.id,kind:selected.kind,state:selected.state,source:selected.source,symbol:selected.symbol,interval:selected.interval,asOf:selected.asOf,confirmedAt:selected.confirmedAt,price:selected.price}:null}:null)},[mobileEmbedded,mobileContext,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.base,selectedVerifiedMarket?.quote,selectedVerifiedMarket?.venue,selectedVerifiedMarket?.kind,interval,extendedResearch,!!replay,result.status,result.lastCloseTime,selected,selectedIdentityReady,liveSourceUntrusted,mobileOwnerEpoch,mobileActive,designActive,focus,workspace.size,activeWorkspacePane]);"
  ],
  [
    "      {mobileEmbedded&&designActive&&!focus&&<div className=\"mobile-chart-tools\"",
    "      {mobileEmbedded&&designActive&&!focus&&<div className=\"mobile-multichart-controls\" role=\"group\" aria-label={ru?\"Количество графиков\":\"Chart count\"}><span>{ru?\"Графики\":\"Charts\"}</span>{([1,2,4] as const).map(size=><button type=\"button\" key={size} aria-pressed={workspace.size===size} disabled={!!replay} onClick={()=>{if(size!==workspace.size){mobileContext?.(null);setWorkspace(previous=>({...previous,size}));}}}>{size}</button>)}<small>{replay?(ru?\"Один график в Replay\":\"Single chart in Replay\"):workspace.linked?(ru?\"Связано\":\"Linked\"):(ru?\"Независимо\":\"Independent\")}</small></div>}\n      {mobileEmbedded&&designActive&&!focus&&<div className=\"mobile-chart-tools\""
  ]
];
for(const [from,to] of multiExperienceEdits){if(multiExperience.split(from).length!==2)throw Error('MOBILE_MULTICHART_EXPERIENCE_DRIFT: '+from.slice(0,120));multiExperience=multiExperience.replace(from,to);}
const multiScopeEdits=[
  [
    "onPointerDown={()=>{if(workspace.size>1)selectWorkspacePane(0);}}>",
    "onPointerDown={()=>{if(workspace.size>1)selectWorkspacePane(0);}} onFocusCapture={()=>{if(workspace.size>1)selectWorkspacePane(0);}}>"
  ],
  [
    "      {mobileEmbedded&&designActive&&!focus&&<div className=\"mobile-chart-tools\"",
    "      {mobileEmbedded&&designActive&&!focus&&!replay&&workspace.size>1&&activeWorkspacePane>0&&<p className=\"mobile-primary-scope-note\" role=\"status\">{ru?\"CoPilot использует выбранный график. Разделы Аналитика, Решения и LIVE относятся к основному графику.\":\"CoPilot follows the selected chart. Intelligence, Decisions and LIVE use the primary chart.\"}</p>}\n      {mobileEmbedded&&designActive&&!focus&&<div className=\"mobile-chart-tools\""
  ]
];
for(const [from,to] of multiScopeEdits){if(multiExperience.split(from).length!==2)throw Error('MOBILE_MULTICHART_SCOPE_DRIFT: '+from.slice(0,100));multiExperience=multiExperience.replace(from,to);}
writeFileSync(path,multiExperience);
const multiComparisonPath=join(dir,'src/components/charts/veto-chart-workspace.tsx');
let multiComparison=readFileSync(multiComparisonPath,'utf8');
const multiComparisonEdits=[
  [
    "import {VetoChartsCanvas} from \"./veto-charts-canvas\";",
    "import {VetoChartsCanvas} from \"./veto-charts-canvas\";\nimport {comparisonContext} from \"@/domain/mobile-comparison-context\";"
  ],
  [
    "onActivate,onExpand,theme=\"dark\",quad=false,showPriceGrid=true,showTimeGrid=true }: {",
    "onActivate,onExpand,theme=\"dark\",quad=false,showPriceGrid=true,showTimeGrid=true,mobileActive=true,mobileContext }: {\n  mobileActive?:boolean;mobileContext?:(value:unknown)=>void;"
  ],
  [
    "useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(timer);},[]);",
    "useEffect(()=>{if(!mobileActive)return;setClock(Date.now());const timer=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(timer);},[mobileActive]);"
  ],
  [
    "  const sharedDrawingSupported=!!market&&supportsSharedDrawingHistory(pane.interval);",
    "  const contextPoint=displayedEvidence.find(object=>object.id===activeEvidenceId)??null;\n  useEffect(()=>{\n    if(!mobileContext||!mobileActive||!reviewLayout||activePane!==paneIndex)return;\n    mobileContext(comparisonContext({market,interval:pane.interval,status,historical,resultStatus:fullResult.status,close:fullResult.lastCloseTime,point:contextPoint}));\n  },[mobileContext,mobileActive,reviewLayout,activePane,paneIndex,market,pane.interval,status,historical,fullResult.status,fullResult.lastCloseTime,contextPoint]);\n  const sharedDrawingSupported=!!market&&supportsSharedDrawingHistory(pane.interval);"
  ],
  [
    "    onPointerDown={reviewLayout?()=>onActivate?.(paneIndex):undefined}>",
    "    onPointerDown={reviewLayout?()=>onActivate?.(paneIndex):undefined} onFocusCapture={reviewLayout?()=>onActivate?.(paneIndex):undefined}>"
  ],
  [
    "onActivate,onExpand,theme=\"dark\",showPriceGrid=true,showTimeGrid=true }: {",
    "onActivate,onExpand,theme=\"dark\",showPriceGrid=true,showTimeGrid=true,mobileActive=true,mobileContext }: {\n  mobileActive?:boolean;mobileContext?:(value:unknown)=>void;"
  ],
  [
    "sources[0]?.kind===\"FETCH\",historyLimits[0]",
    "mobileActive&&sources[0]?.kind===\"FETCH\",historyLimits[0]"
  ],
  [
    "sources[1]?.kind===\"FETCH\",historyLimits[1]",
    "mobileActive&&sources[1]?.kind===\"FETCH\",historyLimits[1]"
  ],
  [
    "sources[2]?.kind===\"FETCH\",historyLimits[2]",
    "mobileActive&&sources[2]?.kind===\"FETCH\",historyLimits[2]"
  ],
  [
    "<ComparisonPane key={paneId} paneId={paneId} linked={workspace.linked}",
    "<ComparisonPane key={paneId} paneId={paneId} linked={workspace.linked} mobileActive={mobileActive} mobileContext={mobileContext}"
  ]
];
for(const [from,to] of multiComparisonEdits){if(multiComparison.split(from).length!==2)throw Error('MOBILE_MULTICHART_COMPARISON_DRIFT: '+from.slice(0,120));multiComparison=multiComparison.replace(from,to);}
writeFileSync(multiComparisonPath,multiComparison);
console.log('MOBILE_MULTICHART: original comparison renderer + active pane context');

// P07: publish only new events from the original foreground Observer session.
const mobileObserverPath=join(dir,'src/components/charts/veto-copilot-observer.tsx');
let mobileObserverCode=readFileSync(mobileObserverPath,'utf8');
const mobileObserverEdits=[
  [
    "{context,projection,ru}:{context:ChartContext;projection:CopilotProjection;ru:boolean}",
    "{context,projection,ru,onEvents}:{context:ChartContext;projection:CopilotProjection;ru:boolean;onEvents?:(events:readonly ObserverEvent[])=>void}"
  ],
  [
    "  if(next.state!==prior.state||next.count!==prior.count||next.anchor?.close!==prior.anchor?.close)setView(next);",
    "  if(next.count>prior.count&&next.events.length)onEvents?.(next.events.slice(-Math.min(next.count-prior.count,next.events.length)));\n  if(next.state!==prior.state||next.count!==prior.count||next.anchor?.close!==prior.anchor?.close)setView(next);"
  ],
  [
    " },[session,observation,context,projection,scope]);",
    " },[session,observation,context,projection,scope,onEvents]);"
  ]
];
for(const [from,to] of mobileObserverEdits){if(mobileObserverCode.split(from).length!==2)throw Error('MOBILE_OBSERVER_DRIFT: '+from.slice(0,100));mobileObserverCode=mobileObserverCode.replace(from,to);}
writeFileSync(mobileObserverPath,mobileObserverCode);

// P09C: mobile-only session archives; do not import the shared browser archive or call the legacy server archive.
cpSync(join(root,'mobile/src/mobile-session-archive.ts'),join(dir,'src/domain/mobile-session-archive.ts'));
const sessionArchiveEdits=[{"path":"src/components/charts/veto-charts-experience.tsx","edits":[["<VetoChartsContextPanel\n            context={context}","<VetoChartsContextPanel\n            mobileSessionOnly={mobileEmbedded} mobileActive={!mobileEmbedded||mobileActive}\n            context={context}"],["if(mobileEmbedded)mobileWatchEvents?.(confirmed);","if(mobileEmbedded&&!mobileActive)return;\n    if(mobileEmbedded)mobileWatchEvents?.(confirmed);"]]},{"path":"src/components/charts/veto-charts-context-panel.tsx","edits":[["import type { ScenarioWatch } from \"@/domain/veto-charts-scenario-watch\";","import type { ScenarioWatch } from \"@/domain/veto-charts-scenario-watch\";\nimport {createMobileSessionArchive} from \"@/domain/mobile-session-archive\";"],["recoveryLayout=false,decisionTarget=null,decisionVisible=false,onContextTarget,onMtfTarget,","recoveryLayout=false,decisionTarget=null,decisionVisible=false,onContextTarget,onMtfTarget,mobileSessionOnly=false,mobileActive=true,"],["  recoveryLayout?:boolean;","  mobileSessionOnly?:boolean;mobileActive?:boolean;\n  recoveryLayout?:boolean;"],["  const [storage, setStorage] = useState(\"loading\");","  const [storage, setStorage] = useState(\"loading\");\n  const [mobileArchive]=useState(createMobileSessionArchive);\n  const archive=()=>mobileSessionOnly?mobileArchive:localStorage;"],["localStorage.getItem(MEMORY_KEY)","archive().getItem(MEMORY_KEY)"],["localStorage.setItem(MEMORY_KEY, raw)","archive().setItem(MEMORY_KEY, raw)"],["    const pending: EvidenceReply = {","    if(mobileSessionOnly){setTurns(old=>[...old.slice(-7),{question:q,answer:{...baseline,conclusion:ru?\"Серверный архив доступен только через раздел памяти решений после проверки доступа.\":\"Server archive is available only through Decision Memory after access verification.\",evidence:[],evidenceIds:[],action:null}}]);return;}\n    const pending: EvidenceReply = {"],["<VetoChartsScenarioWatch\n            watchPrefill={watchPrefill}","<VetoChartsScenarioWatch\n            mobileSessionOnly={mobileSessionOnly} mobileActive={mobileActive}\n            watchPrefill={watchPrefill}"],["? \"Локальные наблюдения этого браузера. Это не серверный журнал гипотез. Снимок Replay — историческая реконструкция.\"\n                : \"Browser-local observations, not a server hypothesis ledger. A replay snapshot is a historical reconstruction.\"","? (mobileSessionOnly?\"Наблюдения только в текущей сессии. При смене аккаунта или закрытии терминала не сохраняются.\":\"Локальные наблюдения этого браузера. Это не серверный журнал гипотез. Снимок Replay — историческая реконструкция.\")\n                : (mobileSessionOnly?\"Current-session observations only; not retained on account change or terminal close.\":\"Browser-local observations, not a server hypothesis ledger. A replay snapshot is a historical reconstruction.\")"]]},{"path":"src/components/charts/veto-charts-scenario-watch.tsx","edits":[["import { useEffect, useMemo, useRef, useState } from \"react\";","import { useEffect, useMemo, useRef, useState } from \"react\";\nimport {createMobileSessionArchive} from \"@/domain/mobile-session-archive\";"],["onWatchEvents, watchPrefill,\n}: {","onWatchEvents, watchPrefill,mobileSessionOnly=false,mobileActive=true,\n}: {\n  mobileSessionOnly?:boolean;mobileActive?:boolean;"],["  const [watches, setWatches] = useState<ScenarioWatch[]>([]);","  const [watches, setWatches] = useState<ScenarioWatch[]>([]);\n  const [mobileArchive]=useState(createMobileSessionArchive);\n  const archive=()=>mobileSessionOnly?mobileArchive:window.localStorage;"],["readWatchArchive(window.localStorage, STORAGE_KEY, LIMIT)","readWatchArchive(archive(), STORAGE_KEY, LIMIT)"],["window.localStorage, STORAGE_KEY, rawArchiveRef.current, watches, LIMIT,","archive(), STORAGE_KEY, rawArchiveRef.current, watches, LIMIT,"],["    if (!loaded || storageFailed) return;\n    const onExternalChange","    if (mobileSessionOnly || !loaded || storageFailed) return;\n    const onExternalChange"],["  }, [loaded, storageFailed]);","  }, [loaded, storageFailed,mobileSessionOnly]);"],["    if (replaying || storageFailed) setRemoteMonitor(\"PAUSED\");\n  }, [replaying, storageFailed]);","    if (!mobileActive || replaying || storageFailed) setRemoteMonitor(\"PAUSED\");\n  }, [replaying, storageFailed,mobileActive]);"],["    if (!loaded || storageFailed || !ready || replaying ||\n        document.visibilityState","    if (!mobileActive || !loaded || storageFailed || !ready || replaying ||\n        document.visibilityState"],["  }, [loaded, storageFailed, ready, replaying, result, symbol, interval, visibilityEpoch]);","  }, [loaded, storageFailed, ready, replaying, result, symbol, interval, visibilityEpoch,mobileActive]);"],["    if (!loaded || storageFailed || replaying) return;\n    let stopped","    if (!mobileActive || !loaded || storageFailed || replaying) return;\n    let stopped"],["  }, [loaded, storageFailed, replaying, symbol, interval]);","  }, [loaded, storageFailed, replaying, symbol, interval,mobileActive]);"],["const original = localStorage.getItem(STORAGE_KEY);","const original = archive().getItem(STORAGE_KEY);"],["    <p>{ru\n      ? \"Зафиксируй условие","    {mobileSessionOnly&&<p role=\"status\">{ru?\"Наблюдение только в текущей сессии. При выходе из Charts проверка приостанавливается; после закрытия терминала или смены аккаунта записи не сохраняются.\":\"Current-session watch only. Checks pause outside Charts; records are not retained after terminal close or account change.\"}</p>}\n    <p>{ru\n      ? \"Зафиксируй условие"]]}];
for(const item of sessionArchiveEdits){const file=join(dir,item.path);let body=readFileSync(file,'utf8');for(const [from,to] of item.edits){const count=from==='localStorage.getItem(MEMORY_KEY)'?3:1;if(body.split(from).length!==count+1)throw Error('MOBILE_SESSION_ARCHIVE_DRIFT: '+item.path+' '+from.slice(0,100));body=body.split(from).join(to);}writeFileSync(file,body);}
console.log('MOBILE_SESSION_ARCHIVE: session-local observations and foreground watch');

// P09D: preserve actual successful source receipt timestamp in active-chart projection.
const receiptProjectionEdits=[{"path":"src/components/charts/veto-charts-experience.tsx","edits":[["close:extendedResearch?null:result.lastCloseTime,selected:","close:extendedResearch?null:result.lastCloseTime,fetchedAt:extendedResearch||replay?null:current.fetchedAt,selected:"],["selectedIdentityReady,liveSourceUntrusted,mobileOwnerEpoch,mobileActive,designActive,focus,workspace.size,activeWorkspacePane]);","selectedIdentityReady,liveSourceUntrusted,current.fetchedAt,mobileOwnerEpoch,mobileActive,designActive,focus,workspace.size,activeWorkspacePane]);"]]},{"path":"src/components/charts/veto-chart-workspace.tsx","edits":[["    mobileContext(comparisonContext({market,interval:pane.interval,status,historical,resultStatus:fullResult.status,close:fullResult.lastCloseTime,point:contextPoint}));","    const projected=comparisonContext({market,interval:pane.interval,status,historical,resultStatus:fullResult.status,close:fullResult.lastCloseTime,point:contextPoint});\n    mobileContext(projected?{...projected,fetchedAt:historical?null:fetchedAt??null}:null);"],["fullResult.status,fullResult.lastCloseTime,contextPoint]);","fullResult.status,fullResult.lastCloseTime,contextPoint,fetchedAt]);"]]}];
for(const item of receiptProjectionEdits){const file=join(dir,item.path);let body=readFileSync(file,'utf8');for(const [from,to] of item.edits){if(body.split(from).length!==2)throw Error('MOBILE_RECEIPT_PROJECTION_DRIFT: '+from.slice(0,100));body=body.replace(from,to);}writeFileSync(file,body);}
console.log('MOBILE_RECEIPT_PROJECTION: original source receipt timestamps');

/* P11B: extract Mobile's own command presentation; desktop header and
   legacy duplicate tabs do not mount in the native standard workspace. */
cpSync(join(root,'mobile/src/mobile-chart-command-surface.tsx'),join(dir,'src/components/charts/mobile-chart-command-surface.tsx'));
let mobileNative=readFileSync(path,'utf8');
const nativeReplace=(from,to)=>{if(mobileNative.split(from).length!==2)throw Error('MOBILE_NATIVE_COMMAND_DRIFT: '+from.slice(0,100));mobileNative=mobileNative.replace(from,to)};
nativeReplace('import { ChartWorkspaceComparison, useChartWorkspace } from "./veto-chart-workspace";','import { ChartWorkspaceComparison, useChartWorkspace } from "./veto-chart-workspace";\nimport {MobileChartCommandSurface} from "./mobile-chart-command-surface";');
nativeReplace('      <VetoTerminalHeader actions={researchActive?','      {!mobileEmbedded&&<VetoTerminalHeader actions={researchActive?');
nativeReplace('      </>}/>\n      {mobileEmbedded&&designActive&&!focus&&<div className="mobile-multichart-controls"','      </>}/>}\n      {mobileEmbedded&&designActive&&!focus&&<div className="mobile-multichart-controls"');
const nativeStart='      {mobileEmbedded&&designActive&&!focus&&<div className="mobile-multichart-controls"';
const nativeEnd='      {researchActive?researchContent:<>';
if(mobileNative.split(nativeStart).length!==2||mobileNative.split(nativeEnd).length!==2)throw Error('MOBILE_NATIVE_COMMAND_BOUNDARY');
const nativeFrom=mobileNative.indexOf(nativeStart),nativeTo=mobileNative.indexOf(nativeEnd,nativeFrom);
if(nativeTo<=nativeFrom)throw Error('MOBILE_NATIVE_COMMAND_ORDER');
const nativePrevious=mobileNative.slice(nativeFrom,nativeTo);
if(!nativePrevious.includes('mobile-primary-scope-note')||!nativePrevious.includes('mobile-chart-tools')||!nativePrevious.includes('designNavigate(name)'))throw Error('MOBILE_NATIVE_COMMAND_CONTENT');
mobileNative=mobileNative.slice(0,nativeFrom)+'      {mobileEmbedded&&designActive&&<MobileChartCommandSurface onAsk={mobileOnAsk} focused={focus} ru={ru} section={designSection} count={workspace.size} linked={workspace.linked} replaying={!!replay} secondaryActive={!replay&&workspace.size>1&&activeWorkspacePane>0} panelOpen={panelOpen} moreRef={moreTriggerRef} onNavigate={designNavigate} onFocus={()=>void toggleFocus()} onCount={size=>{mobileContext?.(null);setWorkspaceCursorState(null);setActiveWorkspacePane(0);setExpandedWorkspacePane(null);setWorkspace(previous=>({...previous,size}));}}/>}\n'+mobileNative.slice(nativeTo);
// The upstream size-reset clears pane selection but not the linked cursor.
nativeReplace('  useEffect(()=>{setActiveWorkspacePane(0);setExpandedWorkspacePane(null);},[workspace.size]);','  useEffect(()=>{setActiveWorkspacePane(0);setExpandedWorkspacePane(null);if(mobileEmbedded)setWorkspaceCursorState(null);},[workspace.size,mobileEmbedded]);');
nativeReplace('        <div className="vcd-legacy-tabs"><VetoTerminalTabs','        {(!mobileEmbedded||!designActive)&&<div className="vcd-legacy-tabs"><VetoTerminalTabs');
nativeReplace('        /></div>\n        <section className="v10-work-area"','        /></div>}\n        <section className="v10-work-area"');
writeFileSync(path,mobileNative);
console.log('MOBILE_NATIVE_COMMAND: independent presentation; original controller and renderer preserved');

// P15: use one per-mounted-owner archive for original primary/comparison drawings and layouts.
const privateChartArchiveEdits=[{"path":"src/components/charts/veto-charts-experience.tsx","edits":[["import {MobileChartCommandSurface} from \"./mobile-chart-command-surface\";","import {MobileChartCommandSurface} from \"./mobile-chart-command-surface\";\nimport {createMobileSessionArchive} from \"@/domain/mobile-session-archive\";"],["  const [workspace, setWorkspace, workspaceSaveStatus] = useChartWorkspace();","  const [sessionChartArchive]=useState(createMobileSessionArchive);\n  const mobileChartArchive=mobileEmbedded?sessionChartArchive:undefined;\n  const chartArchive=()=>mobileChartArchive??localStorage;\n  const [workspace, setWorkspace, workspaceSaveStatus] = useChartWorkspace(mobileChartArchive);"],["localStorage.getItem(DRAWING_KEY)","chartArchive().getItem(DRAWING_KEY)",2],["localStorage.getItem(WORKSPACE_KEY)","chartArchive().getItem(WORKSPACE_KEY)"],["localStorage.setItem(DRAWING_KEY,serialized)","chartArchive().setItem(DRAWING_KEY,serialized)"],["localStorage.setItem(WORKSPACE_KEY,payload)","chartArchive().setItem(WORKSPACE_KEY,payload)"],["    const restoreDrawings = (event: StorageEvent) => {","    if(mobileEmbedded)return;\n    const restoreDrawings = (event: StorageEvent) => {"],["<ChartWorkspaceComparison workspace={workspace} mobileActive=","<ChartWorkspaceComparison mobileArchive={mobileChartArchive} workspace={workspace} mobileActive="],["workspaceSaveStatus===\"saved\"?(ru?\"Компоновка и настройки дополнительных графиков сохранены в этом браузере.\":\"Layout and secondary chart settings saved in this browser.\")","workspaceSaveStatus===\"saved\"?(mobileEmbedded?(ru?\"Компоновка сохранена до завершения текущей сессии.\":\"Layout retained for this session only.\"):(ru?\"Компоновка и настройки дополнительных графиков сохранены в этом браузере.\":\"Layout and secondary chart settings saved in this browser.\"))"],["storageReady?(ru?\"Хранятся в этом браузере · актив и таймфрейм\":\"Stored in this browser · asset and timeframe\")","storageReady?(mobileEmbedded?(ru?\"Только текущая сессия · актив и таймфрейм\":\"Current session only · asset and timeframe\"):(ru?\"Хранятся в этом браузере · актив и таймфрейм\":\"Stored in this browser · asset and timeframe\"))"]]},{"path":"src/components/charts/veto-chart-workspace.tsx","edits":[["import {comparisonContext} from \"@/domain/mobile-comparison-context\";","import {comparisonContext} from \"@/domain/mobile-comparison-context\";\nimport type {MobileSessionArchive} from \"@/domain/mobile-session-archive\";"],["export function useChartWorkspace():","export function useChartWorkspace(mobileArchive?:MobileSessionArchive):"],["localStorage.getItem(CHART_WORKSPACE_KEY)","(mobileArchive??localStorage).getItem(CHART_WORKSPACE_KEY)",2],["localStorage.setItem(CHART_WORKSPACE_KEY, serialized)","(mobileArchive??localStorage).setItem(CHART_WORKSPACE_KEY, serialized)"],["mobileActive=true,mobileContext }: {\n  mobileActive?:boolean;mobileContext?:(value:unknown)=>void;","mobileActive=true,mobileContext,mobileArchive }: {\n  mobileActive?:boolean;mobileContext?:(value:unknown)=>void;mobileArchive?:MobileSessionArchive;",2],["useResearchDrawings(market?.coin??\"\",pane.interval,reviewLayout&&researchDrawingSupported)","useResearchDrawings(market?.coin??\"\",pane.interval,reviewLayout&&researchDrawingSupported,mobileArchive)"],["mobileActive={mobileActive} mobileContext={mobileContext}","mobileActive={mobileActive} mobileContext={mobileContext} mobileArchive={mobileArchive}"]]},{"path":"src/components/charts/veto-chart-research-drawings.ts","edits":[["const SYNC_EVENT=","import type {MobileSessionArchive} from \"@/domain/mobile-session-archive\";\nconst SYNC_EVENT="],["interval:string,enabled=true){","interval:string,enabled=true,mobileArchive?:MobileSessionArchive){"],["localStorage.getItem(key)","(mobileArchive??localStorage).getItem(key)",3],["localStorage.setItem(key,raw)","(mobileArchive??localStorage).setItem(key,raw)"],["const sync=(event:StorageEvent)=>{if(event.key===key||event.key===null)load();};","const sync=(event:StorageEvent)=>{if(!mobileArchive&&(event.key===key||event.key===null))load();};"],["const localSync=(event:Event)=>{if((event as CustomEvent<string>).detail===key)load();};","const localSync=(event:Event)=>{const detail=(event as CustomEvent<string|{key:string;archive:MobileSessionArchive}>).detail;if(mobileArchive?typeof detail===\"object\"&&detail!==null&&detail.archive===mobileArchive&&detail.key===key:detail===key)load();};"],["window.dispatchEvent(new CustomEvent(SYNC_EVENT,{detail:key}));","window.dispatchEvent(new CustomEvent(SYNC_EVENT,{detail:mobileArchive?{key,archive:mobileArchive}:key}));"],["},[key,symbol,interval,admitted]);","},[key,symbol,interval,admitted,mobileArchive]);"]]}];
for(const item of privateChartArchiveEdits){const file=join(dir,item.path);let body=readFileSync(file,'utf8');for(const [from,to,count=1] of item.edits){if(body.split(from).length!==count+1)throw Error('MOBILE_PRIVATE_CHART_ARCHIVE_DRIFT: '+item.path+' '+from.slice(0,100));body=body.split(from).join(to);}writeFileSync(file,body);}
console.log('MOBILE_PRIVATE_CHART_ARCHIVE: one mounted owner, no shared browser ledger');


// MOBILE-DRAWING-RECOVERY: hiding the rail is an explicit cancellation,
// unlike compacting it automatically after choosing a tool.
const drawingRecoveryPath=join(dir,'src/components/charts/veto-charts-experience.tsx');
let drawingRecovery=readFileSync(drawingRecoveryPath,'utf8');
const drawingRecoveryReplace=(from,to)=>{if(drawingRecovery.split(from).length!==2)throw Error('MOBILE_DRAWING_RECOVERY_DRIFT: '+from.slice(0,100));drawingRecovery=drawingRecovery.replace(from,to)};
drawingRecoveryReplace('  const [drawingEditorExpanded,setDrawingEditorExpanded]=useState(false);','  const [drawingEditorExpanded,setDrawingEditorExpanded]=useState(false);\n  useEffect(()=>{if(mobileEmbedded&&!mobileActive){setDrawingTool("cursor");setSelectedDrawingId(null);setEditPrices([]);setDrawingEditorExpanded(false);}},[mobileEmbedded,mobileActive]);');
drawingRecoveryReplace('onClick={()=>{setRailHidden(true);setRailExpanded(false);requestAnimationFrame','onClick={()=>{if(mobileEmbedded){setDrawingTool("cursor");setSelectedDrawingId(null);setEditPrices([]);setDrawingEditorExpanded(false);}setRailHidden(true);setRailExpanded(false);requestAnimationFrame');
drawingRecoveryReplace('key={tool} type="button" aria-label={label} title={label} aria-pressed={drawingTool===tool}','key={tool} type="button" data-mobile-drawing-tool={mobileEmbedded?tool:undefined} aria-label={label} title={label} aria-pressed={drawingTool===tool}');
writeFileSync(drawingRecoveryPath,drawingRecovery);
let drawingCanvas=readFileSync(recoveryCanvasPath,'utf8');
const drawingCancelFrom='    setDraft(null);\n    activeAnchor.current = null;\n    setAnchorPreview(null);\n    resetHover();\n  }, [drawingTool, replaying, resetHover]);';
const drawingCancelTo='    setDraft(null);\n    if(recoveryLayout&&(touches.current.size||activeAnchor.current))abortPointerGesture();\n    activeAnchor.current = null;\n    setAnchorPreview(null);\n    resetHover();\n  }, [drawingTool, replaying, resetHover, recoveryLayout, abortPointerGesture]);';
if(drawingCanvas.split(drawingCancelFrom).length!==2)throw Error('MOBILE_DRAWING_CANCEL_DRIFT');
writeFileSync(recoveryCanvasPath,drawingCanvas.replace(drawingCancelFrom,drawingCancelTo));
console.log('MOBILE_DRAWING_RECOVERY: explicit hide and inactive workspace clear transient edits; committed drawings retained');


// MOBILE-HIGHLIGHT: reuse the original geometry visibility and zone priority.
// A reference price outside the viewport does not imply the line is invisible.
let mobileHighlightCanvas=readFileSync(recoveryCanvasPath,'utf8');
const mobileHighlightReplace=(from,to)=>{if(mobileHighlightCanvas.split(from).length!==2)throw Error('MOBILE_HIGHLIGHT_DRIFT: '+from.slice(0,100));mobileHighlightCanvas=mobileHighlightCanvas.replace(from,to)};
mobileHighlightReplace('import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable} from "@/domain/mobile-chart-recovery";','import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible} from "@/domain/mobile-chart-recovery";');
mobileHighlightReplace('    return chartVisualPriority(plottedObjects.map(object=>{','    const candidates=plottedObjects.map(object=>{');
mobileHighlightReplace('    }),selectedId,evidenceDensity);','    });\n    return {...chartVisualPriority(candidates,selectedId,evidenceDensity),visibleIds:new Set(candidates.filter(candidate=>candidate.inView).map(candidate=>candidate.id))};');
mobileHighlightReplace('plottedObjects.filter(o=>g&&recoveryEvidencePriority.roles.get(o.id)!=="hidden"&&o.price>=g.low&&o.price<=g.high)','plottedObjects.filter(o=>g&&mobileHighlightEligible(o,recoveryEvidencePriority.visibleIds,recoveryEvidencePriority.roles))');
writeFileSync(recoveryCanvasPath,mobileHighlightCanvas);
console.log('MOBILE_HIGHLIGHT: visible geometry and canonical zones determine highlight admission');


// MOBILE-FOCUS: own focus inside the app at every viewport width.
// Browser fullscreen is reserved for the original standalone desktop terminal.
let mobileFocus=readFileSync(path,'utf8');
const mobileFocusReplace=(from,to)=>{if(mobileFocus.split(from).length!==2)throw Error('MOBILE_FOCUS_DRIFT: '+from.slice(0,100));mobileFocus=mobileFocus.replace(from,to)};
mobileFocusReplace('    const fullscreen = () => setFocus(document.fullscreenElement === workspaceRef.current);','    const fullscreen = () => {if(!mobileEmbedded)setFocus(document.fullscreenElement === workspaceRef.current);};');
mobileFocusReplace('      if (window.matchMedia("(pointer: coarse), (max-width: 900px)").matches) return;','      if (mobileEmbedded || window.matchMedia("(pointer: coarse), (max-width: 900px)").matches) return;');
mobileFocusReplace('      if(designRecovery&&!railHidden&&railExpanded&&window.matchMedia("(max-width:599px)").matches){event.preventDefault();setRailExpanded(false);return;}','      if(mobileEmbedded&&focus){event.preventDefault();setFocus(false);setAnalysisFullscreen(false);return;}\n      if(designRecovery&&!railHidden&&railExpanded&&(mobileEmbedded?(workspaceRef.current?.clientWidth??window.innerWidth)<600:window.matchMedia("(max-width:599px)").matches)){event.preventDefault();setRailExpanded(false);return;}');
mobileFocusReplace('railExpanded,railHidden,extendedResearch,closePanel,mobileEmbedded,mobileActive]);','railExpanded,railHidden,extendedResearch,closePanel,mobileEmbedded,mobileActive,focus]);');
mobileFocusReplace('  const [layout, setLayout] = useState("rail");','  useEffect(()=>{if(mobileEmbedded&&!mobileActive){setFocus(false);setAnalysisFullscreen(false);}},[mobileEmbedded,mobileActive]);\n  const [layout, setLayout] = useState("rail");');
writeFileSync(path,mobileFocus);
console.log('MOBILE_FOCUS: in-app focus at all widths, Escape and workspace exit recovery');

// MOBILE-P0.2: separate instrument layout from original market data and controls.
cpSync(join(root,'mobile/src/mobile-chart-instrument-header.tsx'),join(dir,'src/components/charts/mobile-chart-instrument-header.tsx'));
const instrumentFile=join(dir,'src/components/charts/veto-terminal-v18.tsx');
let instrumentSource=readFileSync(instrumentFile,'utf8');
instrumentSource='import {MobileChartInstrumentHeader} from "./mobile-chart-instrument-header";\n'+instrumentSource;
const instrumentEdits=[["  catalogSources, onRetryCatalog, condition, liveMid, professionalPreview=false,onResearchTimeframe,compact=false,chartActions,assetOpen,onAssetOpenChange,timeframeOpen,onTimeframeOpenChange,","  catalogSources, onRetryCatalog, condition, liveMid, professionalPreview=false,onResearchTimeframe,compact=false,chartActions,assetOpen,onAssetOpenChange,timeframeOpen,onTimeframeOpenChange,mobileNative=false,"],["  ru: boolean; symbol: TerminalSymbol; interval: AutoChartInterval; professionalPreview?:boolean; compact?:boolean; chartActions?:ReactNode;","  ru: boolean; symbol: TerminalSymbol; interval: AutoChartInterval; professionalPreview?:boolean; compact?:boolean; chartActions?:ReactNode; mobileNative?:boolean;"],["  return <section className=\"v18-market\" data-v18-market data-vcd-market={compact?\"true\":undefined}>","  if(mobileNative&&compact)return <MobileChartInstrumentHeader instrument={<VetoMarketPicker ru={ru} coin={symbol} markets={markets}\n        status={catalogStatus} perpOk={perpOk} spotOk={spotOk}\n        binanceSpotOk={binanceSpotOk} binanceUsdmOk={binanceUsdmOk}\n        {...(catalogSources === undefined ? {} : {sources: catalogSources})}\n        onRetry={onRetryCatalog}\n        {...(assetOpen===undefined?{}:{controlledOpen:assetOpen,onOpenChange:onAssetOpenChange!})}\n        onSelect={(selected) => onMarket(selected)}/>} quote={<div className=\"v18-quote\" data-v27-quote-state={receipt.state}>\n        <VetoLiveMidQuote symbol={symbol}\n          mid={liveMid}\n          enabled={!replaying &&\n            !!selectedMarket && selectedMarket.venue === \"Hyperliquid\"}\n          ru={ru} closedPrice={result.latestPrice} closedAt={result.lastCloseTime}\n          sourceState={receipt.state} interval={interval} condition={condition} compact={compact}/>\n        <span data-direction={change == null ? \"unknown\" : change >= 0 ? \"up\" : \"down\"}>\n          {change == null ? \"—\" : (change >= 0 ? \"+\" : \"\") + change.toFixed(2) + \"%\"}\n          <small>{\" · \" + interval.toUpperCase() + (ru ? \" свеча откр. → закр.\" : \" bar open → close\")}</small>\n        </span>\n      </div>} source={sourceReceipt} timeframes={professionalPreview?<VetoProfessionalTimeframes ru={ru} interval={interval} onChange={tf=>onMarket(symbol,tf)} {...(timeframeOpen===undefined?{}:{controlledOpen:timeframeOpen,onOpenChange:onTimeframeOpenChange})} {...(onResearchTimeframe?{onResearch:onResearchTimeframe}:{})}/>:<div className=\"v10-timeframes v18-intervals\" role=\"group\" aria-label={ru ? \"Таймфрейм\" : \"Timeframe\"}>\n        {timeframes.map((tf) => <button key={tf} type=\"button\" aria-pressed={interval === tf}\n          onClick={() => onMarket(symbol, tf)}>{tf.toUpperCase()}</button>)}\n      </div>} actions={chartActions}/>;\n  return <section className=\"v18-market\" data-v18-market data-vcd-market={compact?\"true\":undefined}>"],["  ru, expanded, mode, sourceLabel = \"HYPERLIQUID / OHLCV\", researchOnly=false, professionalPreview=false, compact=false,","  ru, expanded, mode, sourceLabel = \"HYPERLIQUID / OHLCV\", researchOnly=false, professionalPreview=false, compact=false, mobileNative=false,"],["  ru:boolean;expanded:boolean;mode:V60VisualMode;sourceLabel?:string;professionalPreview?:boolean;compact?:boolean;","  ru:boolean;expanded:boolean;mode:V60VisualMode;sourceLabel?:string;professionalPreview?:boolean;compact?:boolean;mobileNative?:boolean;"],["{compact&&onWorkspaceSize?<label","{mobileNative?null:compact&&onWorkspaceSize?<label"]];
for(const [from,to] of instrumentEdits){if(instrumentSource.split(from).length!==2)throw Error('MOBILE_INSTRUMENT_DRIFT: '+from.slice(0,100));instrumentSource=instrumentSource.replace(from,to);}
writeFileSync(instrumentFile,instrumentSource);
let mobileInstrumentExperience=readFileSync(path,'utf8');
for(const [from,to] of [["const designActions=(<VetoTerminalChartActions compact={designActive}","const designActions=(<VetoTerminalChartActions mobileNative={mobileEmbedded&&designActive&&!focus} compact={designActive}"],["        <VetoTerminalMarket\n          professionalPreview={professionalPreview} compact={designActive}","        <VetoTerminalMarket\n          mobileNative={mobileEmbedded&&designActive} professionalPreview={professionalPreview} compact={designActive}"]]){if(mobileInstrumentExperience.split(from).length!==2)throw Error('MOBILE_INSTRUMENT_EXPERIENCE_DRIFT: '+from.slice(0,100));mobileInstrumentExperience=mobileInstrumentExperience.replace(from,to);}
writeFileSync(path,mobileInstrumentExperience);
console.log('MOBILE_INSTRUMENT_HEADER: native layout with original market picker, price, source receipt, timeframe and action slots');

// MOBILE-P0.2: separate grid and drawing-rail presentation; original canvas and tools remain children.
cpSync(join(root,'mobile/src/mobile-chart-grid.tsx'),join(dir,'src/components/charts/mobile-chart-grid.tsx'));
let mobileGridSource=readFileSync(path,'utf8');
mobileGridSource='import {MobileChartGrid,MobileChartPrimary,MobileChartDrawingRail} from "./mobile-chart-grid";\n'+mobileGridSource;
const railStart="              {designActive&&railHidden&&<button type=\"button\" className=\"vcd-rail-reopen\"",railTools="              <button type=\"button\" className=\"vcd-rail-pin\"";
if(mobileGridSource.split(railStart).length!==2||mobileGridSource.split(railTools).length!==2)throw Error('MOBILE_NATIVE_RAIL_BOUNDARY');
const railFrom=mobileGridSource.indexOf(railStart),railTo=mobileGridSource.indexOf(railTools,railFrom);
if(railTo<=railFrom||!mobileGridSource.slice(railFrom,railTo).includes('setDrawingEditorExpanded(false)'))throw Error('MOBILE_NATIVE_RAIL_RECOVERY_DRIFT');
mobileGridSource=mobileGridSource.slice(0,railFrom)+"              {designActive&&<MobileChartDrawingRail native={mobileEmbedded} ru={ru} hidden={railHidden} expanded={railExpanded} onToggle={()=>setRailExpanded(v=>!v)} onReopen={()=>{setRailHidden(false);setRailExpanded(false);}} onHide={()=>{if(mobileEmbedded){setDrawingTool(\"cursor\");setSelectedDrawingId(null);setEditPrices([]);setDrawingEditorExpanded(false);setRailPinned(false);}setRailHidden(true);setRailExpanded(false);}}>\n"+mobileGridSource.slice(railTo);
for(const [from,to,count] of [["  const [railExpanded,setRailExpanded]=useState(true);","  const [railExpanded,setRailExpanded]=useState(!mobileEmbedded);",1],["  const [railPinned,setRailPinned]=useState(true);","  const [railPinned,setRailPinned]=useState(!mobileEmbedded);",1],["              <div className=\"vcd-workspace-layout\" data-vcd-workspace-grid={designActive&&!replay&&!focus&&workspace.size>1?workspace.size:undefined} data-vcd-expanded-pane={expandedWorkspacePane??undefined}>","              <MobileChartGrid native={mobileEmbedded} count={designActive&&!replay&&!focus&&workspace.size>1?workspace.size:undefined} expanded={expandedWorkspacePane}>",1],["              <div className=\"vcd-workspace-primary\" data-vcd-pane-index=\"0\" data-vcd-pane-active={activeWorkspacePane===0} data-vcd-pane-expanded={expandedWorkspacePane===0} data-vcd-pane-inactive={activeWorkspacePane!==0} data-vcd-pane-excluded={expandedWorkspacePane!==null&&expandedWorkspacePane!==0}\n                onPointerDown={()=>{if(workspace.size>1)selectWorkspacePane(0);}} onFocusCapture={()=>{if(workspace.size>1)selectWorkspacePane(0);}}>","              <MobileChartPrimary native={mobileEmbedded} active={activeWorkspacePane} expanded={expandedWorkspacePane} onActivate={()=>{if(workspace.size>1)selectWorkspacePane(0);}}>",1],["              </div></div>\n            {!replay && !focus && workspace.size > 1 && <ChartWorkspaceComparison","              </div></MobileChartPrimary>\n            {!replay && !focus && workspace.size > 1 && <ChartWorkspaceComparison",1],["              </div>\n            {nativePreview && !nativePrimaryActive","              </MobileChartGrid>\n            {nativePreview && !nativePrimaryActive",1],["            </div></div>}\n            <div className=\"v17-chart-command-row\"","            </MobileChartDrawingRail>}\n            <div className=\"v17-chart-command-row\"",1],["if(window.matchMedia(\"(max-width:599px)\").matches)setRailExpanded(false);","if(mobileEmbedded?(workspaceRef.current?.clientWidth??window.innerWidth)<600:window.matchMedia(\"(max-width:599px)\").matches)setRailExpanded(false);",2]]){if(mobileGridSource.split(from).length!==count+1)throw Error('MOBILE_GRID_DRIFT: '+from.slice(0,100));mobileGridSource=mobileGridSource.split(from).join(to);}
writeFileSync(path,mobileGridSource);
console.log('MOBILE_NATIVE_GRID: independent grid/primary/rail, original rendering and drawing operations preserved');

// MOBILE-P0.2: independent contextual panel surfaces with original analytical children.
cpSync(join(root,'mobile/src/mobile-chart-context-panel.tsx'),join(dir,'src/components/charts/mobile-chart-context-panel.tsx'));
let mobilePanelSource=readFileSync(path,'utf8');
mobilePanelSource='import {MobileChartPanelHeader,MobileChartPanel} from "./mobile-chart-context-panel";\n'+mobilePanelSource;
const panelHeaderStart="  const designGroupHeader=(name:\"intelligence\"|\"decisions\"|\"live\"|\"more\")=>designActive&&",panelHeaderEnd="  const designActions=(<VetoTerminalChartActions";
if(mobilePanelSource.split(panelHeaderStart).length!==2||mobilePanelSource.split(panelHeaderEnd).length!==2)throw Error('MOBILE_CONTEXT_HEADER_DRIFT');
const headerFrom=mobilePanelSource.indexOf(panelHeaderStart),headerTo=mobilePanelSource.indexOf(panelHeaderEnd,headerFrom);
if(headerTo<=headerFrom||!mobilePanelSource.slice(headerFrom,headerTo).includes('mobileSheetDrag'))throw Error('MOBILE_CONTEXT_GESTURE_DRIFT');
mobilePanelSource=mobilePanelSource.slice(0,headerFrom)+"  const designGroupHeader=(name:\"intelligence\"|\"decisions\"|\"live\"|\"more\")=>designActive&&\n    <MobileChartPanelHeader native={mobileEmbedded} ru={ru} name={name} label={designLabel(name)} open={designDesktop===name} size={designSize} onSize={setDesignSize}\n      onToggle={()=>designNavigate(designDesktop===name?\"chart\":name)}\n      onClose={()=>{designNavigate(\"chart\");if(mobileEmbedded)requestAnimationFrame(()=>workspaceRef.current?.querySelector<HTMLButtonElement>('[data-native-chart-command=\"chart\"]')?.focus({preventScroll:true}));}}/>;\n"+mobilePanelSource.slice(headerTo);
const obsoleteDrag='  const mobileSheetDrag=useRef<{id:number;y:number}|null>(null);\n';
if(mobilePanelSource.split(obsoleteDrag).length!==2)throw Error('MOBILE_CONTEXT_DRAG_REF_DRIFT');
mobilePanelSource=mobilePanelSource.replace(obsoleteDrag,'');
for(const [from,to] of [["            <section className=\"vcd-group\" data-vcd-group=\"decisions\">","            <MobileChartPanel native={mobileEmbedded} name=\"decisions\">"],["            <section className=\"vcd-group\" data-vcd-group=\"intelligence\">","            <MobileChartPanel native={mobileEmbedded} name=\"intelligence\">"],["            <section className=\"vcd-group\" data-vcd-group=\"live\">","            <MobileChartPanel native={mobileEmbedded} name=\"live\">"],["            <section className=\"vcd-group\" data-vcd-group=\"more\">","            <MobileChartPanel native={mobileEmbedded} name=\"more\">"]]){if(mobilePanelSource.split(from).length!==2)throw Error('MOBILE_CONTEXT_GROUP_DRIFT: '+from);mobilePanelSource=mobilePanelSource.replace(from,to);}
const groupClose="\n              </div></section>\n";
if(mobilePanelSource.split(groupClose).length!==5)throw Error('MOBILE_CONTEXT_GROUP_CLOSE_DRIFT');
mobilePanelSource=mobilePanelSource.split(groupClose).join('\n              </div></MobileChartPanel>\n');
writeFileSync(path,mobilePanelSource);
console.log('MOBILE_CONTEXT_PANEL: original analytical children retained, native shell and scoped gesture ownership');


// MOBILE-P0.2: allocate native plot height from the visible workspace, not device width.
// Existing minimum size is retained for very short viewports (scroll rather than clip).
let fullHeightCanvas=readFileSync(recoveryCanvasPath,'utf8');
const fullHeightReplace=(from,to)=>{if(fullHeightCanvas.split(from).length!==2)throw Error('MOBILE_FULL_HEIGHT_DRIFT: '+from.slice(0,100));fullHeightCanvas=fullHeightCanvas.replace(from,to)};
fullHeightReplace('import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible} from "@/domain/mobile-chart-recovery";','import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight} from "@/domain/mobile-chart-recovery";');
fullHeightReplace('  const height = workspacePane','  const [nativeHeight,setNativeHeight]=useState<number|null>(null);\n  const height = nativeHeight??(workspacePane');
fullHeightReplace(' : terminalHeight;\n  // Allocate screen space',' : terminalHeight);\n  // Allocate screen space');
fullHeightReplace('    if(!recoveryLayout||focused||workspacePane||!host.current)return;','    if(!recoveryLayout||!host.current)return;');
fullHeightReplace('    const root=host.current.closest(".v10-workspace");','    const root=host.current.closest(".v10-workspace");\n    const nativeHost=host.current.closest<HTMLElement>(".embedded-terminal");\n    if(!nativeHost&&(focused||workspacePane))return;');
fullHeightReplace('        if(!node||node.getBoundingClientRect().width<=0)return;','        if(!node||node.getBoundingClientRect().width<=0)return;');
fullHeightReplace('        setRecoveryPlotHeight(Math.max(180,workspaceCompact&&window.innerWidth>=600?Math.floor(available/2)-20:available));','        if(nativeHost&&scrollHost&&mainRect){\n          const grid=node.closest<HTMLElement>("[data-native-chart-grid=true]");\n          const cell=node.closest<HTMLElement>("[data-vcd-pane-index]");\n          const quad=grid?.getAttribute("data-vcd-workspace-grid")==="4"&&!grid.hasAttribute("data-vcd-expanded-pane")&&nativeHost.dataset.chartGridCompact==="false";\n          const rows=quad?2:1;\n          const origin=quad&&grid?grid.getBoundingClientRect().top:plotTop;\n          const budget=embeddedPlotAvailable(scrollHost.clientHeight,mainRect.top,origin,scrollHost.scrollTop,0,0,mainPadding);\n          const chrome=quad&&cell?Math.max(0,plotTop-cell.getBoundingClientRect().top)+footer:footer;\n          const gap=quad&&grid?parseFloat(getComputedStyle(grid).rowGap)||0:0;\n          const measured=nativePlotHeight(budget,rows,chrome,gap);\n          if(measured!==null)setNativeHeight(previous=>previous===measured?previous:measured);\n          return;\n        }\n        setRecoveryPlotHeight(Math.max(180,workspaceCompact&&window.innerWidth>=600?Math.floor(available/2)-20:available));');
fullHeightReplace('    observer.observe(host.current);\n    if(appMain)observer.observe(appMain);','    observer.observe(host.current);\n    if(nativeHost){observer.observe(nativeHost);const grid=host.current.closest("[data-native-chart-grid=true]");if(grid)observer.observe(grid);root?.querySelectorAll("[data-native-chart-command-surface],.vcd-workspace-pane-head,.vc-chart-comparison-head").forEach(el=>observer.observe(el));}\n    if(appMain)observer.observe(appMain);');
fullHeightReplace('          style={workspacePane?{height}:undefined}','          style={workspacePane||nativeHeight!==null?{height}:undefined}');
writeFileSync(recoveryCanvasPath,fullHeightCanvas);
console.log('MOBILE_FULL_HEIGHT: real pane geometry for standard, focused and comparison plots');

// MOBILE-P0.2: application entry and controller options are explicit; no standalone route query state.
for(const file of ['mobile-chart-controller-contract.ts','mobile-chart-workspace-frame.tsx'])cpSync(join(root,'mobile/src',file),join(dir,'src/components/charts',file));
cpSync(join(root,'mobile/src/chart-launch-policy.ts'),join(dir,'src/domain/mobile-chart-launch-policy.ts'));
let separatedController=readFileSync(path,'utf8');
const controllerReplace=(from,to)=>{if(separatedController.split(from).length!==2)throw Error('MOBILE_CONTROLLER_DRIFT: '+from.slice(0,100));separatedController=separatedController.replace(from,to)};
separatedController='import type {ChartControllerOptions} from "./mobile-chart-controller-contract";\nimport {MobileChartWorkspaceFrame,MobileChartWorkArea} from "./mobile-chart-workspace-frame";\nimport {chartLaunchSearch} from "@/domain/mobile-chart-launch-policy";\n'+separatedController;
controllerReplace("export function VetoChartsExperience({mobileEmbedded=false,mobileMarket=null,mobileTheme,mobileContext,mobileWatchEvents,mobileObserverEvents,mobileActive=true,mobileOwnerEpoch=0,mobileOnMemory}:{mobileEmbedded?:boolean;mobileMarket?:string|null;mobileTheme?:\"dark\"|\"light\";mobileContext?:(value:unknown)=>void;mobileWatchEvents?:(value:ScenarioWatch[])=>void;mobileObserverEvents?:(value:readonly unknown[])=>void;mobileActive?:boolean;mobileOwnerEpoch?:number;mobileOnMemory?:()=>void}={}) {","export function VetoChartController({mobileEmbedded=false,mobileMarket=null,mobileTheme,mobileContext,mobileWatchEvents,mobileObserverEvents,mobileActive=true,mobileOwnerEpoch=0,mobileOnMemory,mobileOnAsk}:ChartControllerOptions={}) {");
// Only replace reads, before introducing the one explicit launchSearch source.
if(separatedController.split('window.location.search').length!==11)throw Error('MOBILE_CONTROLLER_QUERY_DRIFT');
separatedController=separatedController.split('window.location.search').join('launchSearch');
for(const [from,to] of [["  const standaloneReview = import.meta.env.VITE_CHARTS_REVIEW === \"true\";","  const standaloneReview = !mobileEmbedded && import.meta.env.VITE_CHARTS_REVIEW === \"true\";\n  const launchSearch=chartLaunchSearch(mobileEmbedded,typeof window===\"undefined\"?\"\":window.location.search);"],["    if(!designRecovery)return;\n    const media=window.matchMedia(\"(min-width:600px)\");\n    const update=()=>setRailExpanded(media.matches);","    if(!designRecovery||mobileEmbedded)return;\n    const media=window.matchMedia(\"(min-width:600px)\");\n    const update=()=>setRailExpanded(media.matches);"],["    <div\n      ref={workspaceRef}\n      className={`v10-workspace","    <MobileChartWorkspaceFrame native={mobileEmbedded}\n      ref={workspaceRef}\n      className={`v10-workspace"],["      </>}\n    </div>\n  );\n}","      </>}\n    </MobileChartWorkspaceFrame>\n  );\n}"],["        <section className=\"v10-work-area\" ref={professionalWorkAreaRef}","        <MobileChartWorkArea native={mobileEmbedded} className=\"v10-work-area\" ref={professionalWorkAreaRef}"],["        </section>\n        {!focus && researchOnlySelected && <VetoChartsVenueOverview","        </MobileChartWorkArea>\n        {!focus && researchOnlySelected && <VetoChartsVenueOverview"]])controllerReplace(from,to);
separatedController+='\n// Compatibility for standalone chart consumers; Mobile uses the explicit native entry.\nexport function VetoChartsExperience(props:ChartControllerOptions={}){return <VetoChartController {...props}/>;}\n';
writeFileSync(path,separatedController);
console.log('MOBILE_CONTROLLER_BOUNDARY: explicit app entry, isolated launch flags and native workspace frame');

// MOBILE-P0.7: preserve original gesture math; defer an unusable pinch baseline.
let gestureRecoveryCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight} from \"@/domain/mobile-chart-recovery\";","import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight,pinchBaselineReady,admitChartPointer} from \"@/domain/mobile-chart-recovery\";"],["    if (touches.current.size >= 2) {","    if (touches.current.size >= 2 || (recoveryLayout&&!admitChartPointer(touches.current.size,gesture.current?.multiTouch===true))) {"],["    if (drag.multiTouch && points.length === 2 && drag.distance >= 8) {","    if (drag.multiTouch && points.length === 2 && (recoveryLayout||drag.distance >= 8)) {"],["      if(midpoint&&g.right>g.left){\n        const targetFraction=","      if(midpoint&&g.right>g.left){\n        // A close landing has no usable initial axis. Acquire a baseline\n        // once separation is sufficient; the admission sample itself is a no-op.\n        if(recoveryLayout&&!pinchBaselineReady(drag.pinchX,drag.pinchY)){\n          const x=Math.abs(points[0]!.x-points[1]!.x),y=Math.abs(points[0]!.y-points[1]!.y);\n          if(!pinchBaselineReady(x,y)||g.bottom<=g.top)return;\n          const latest=gestureFrames.latest(viewport);\n          gestureFrames.flush();gestureFrames.reset(latest);\n          drag.view=latest;drag.distance=distance;drag.pinchX=x;drag.pinchY=y;\n          drag.pinchStartFraction=Math.max(0,Math.min(1,(midpoint.x-g.left)/(g.right-g.left)));\n          drag.pinchStartPriceFraction=Math.max(0,Math.min(1,(midpoint.y-g.top)/(g.bottom-g.top)));\n          drag.priceRange=manualPriceRef.current??{low:g.low,high:g.high};\n          return;\n        }\n        const targetFraction="]]){if(gestureRecoveryCanvas.split(from).length!==2)throw Error('MOBILE_PINCH_RECOVERY_DRIFT: '+from.slice(0,100));gestureRecoveryCanvas=gestureRecoveryCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,gestureRecoveryCanvas);
console.log('MOBILE_PINCH_RECOVERY: provisional close landing, original axis math, no residual-pointer rebase');

// MOBILE-P0.8: once a pan is admitted, include return-to-origin samples.
let panRecoveryCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight,pinchBaselineReady,admitChartPointer} from \"@/domain/mobile-chart-recovery\";","import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight,pinchBaselineReady,admitChartPointer,panSampleActive} from \"@/domain/mobile-chart-recovery\";"],["    pricePanIntent?:boolean|null;","    pricePanIntent?:boolean|null;\n    timePanStarted?:boolean;"],["      (Math.abs(dx) >= 3 || recoveryLayout && Math.abs(dy)>=3)","      (recoveryLayout || Math.abs(dx) >= 3)"],["      if(Math.abs(dx)>=3&&drag.plotCssWidth>0)gestureFrames.schedule(\n        panChartViewport(result.rows, drag.view, (-dx / drag.plotCssWidth) * drag.view.count),\n      );","      if(recoveryLayout){\n        const active=panSampleActive(drag.timePanStarted===true,dx);\n        if(active&&drag.plotCssWidth>0){\n          drag.timePanStarted=true;\n          gestureFrames.schedule(dx===0?drag.view:panChartViewport(result.rows,drag.view,(-dx/drag.plotCssWidth)*drag.view.count));\n        }\n      }else if(Math.abs(dx)>=3&&drag.plotCssWidth>0)gestureFrames.schedule(\n        panChartViewport(result.rows, drag.view, (-dx / drag.plotCssWidth) * drag.view.count),\n      );"]]){if(panRecoveryCanvas.split(from).length!==2)throw Error('MOBILE_PAN_RETURN_DRIFT: '+from.slice(0,100));panRecoveryCanvas=panRecoveryCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,panRecoveryCanvas);
console.log('MOBILE_PAN_RETURN: admitted pan follows reversal through zero, original viewport math');

// MOBILE-P0.9: a gesture cannot outlive its original CSS coordinate system.
let foldRecoveryCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight,pinchBaselineReady,admitChartPointer,panSampleActive} from \"@/domain/mobile-chart-recovery\";","import {pricePanIntent,visibleClosedCandles,embeddedPlotAvailable,mobileHighlightEligible,nativePlotHeight,pinchBaselineReady,admitChartPointer,panSampleActive,sameGestureGeometry,type GestureGeometry} from \"@/domain/mobile-chart-recovery\";"],["    timePanStarted?:boolean;","    timePanStarted?:boolean;\n    geometry?:GestureGeometry;"],["  function down(event: PointerEvent<SVGSVGElement>) {","  function readGestureGeometry(node:SVGSVGElement):GestureGeometry {\n    const rect=node.getBoundingClientRect();\n    return {left:rect.left,top:rect.top,width:rect.width,height:rect.height,viewWidth:width,viewHeight:height};\n  }\n  function gestureGeometryValid(node:SVGSVGElement):boolean {\n    if(!recoveryLayout)return true;\n    const initial=gesture.current?.geometry;\n    if(!initial)return true;\n    if(sameGestureGeometry(initial,readGestureGeometry(node)))return true;\n    abortPointerGesture();return false;\n  }\n  function down(event: PointerEvent<SVGSVGElement>) {\n    if(!gestureGeometryValid(event.currentTarget))return;\n    const geometry=readGestureGeometry(event.currentTarget);\n    if(recoveryLayout&&(!sameGestureGeometry(geometry,geometry)||(!touches.current.size&&event.pointerType===\"touch\"&&!event.isPrimary))){suppressClick.current=true;return;}"],["    gesture.current = {\n","    gesture.current = {\n      ...(recoveryLayout?{geometry}:{}),\n"],["      const session=gesture.current;\n      longPressTimer.current=window.setTimeout(()=>{\n        longPressTimer.current=null;","      const session=gesture.current,node=event.currentTarget;\n      longPressTimer.current=window.setTimeout(()=>{\n        longPressTimer.current=null;\n        if(gesture.current===session&&!gestureGeometryValid(node))return;"],["      const session = gesture.current;\n      longPressTimer.current = window.setTimeout(() => {\n        longPressTimer.current = null;","      const session = gesture.current,node=event.currentTarget;\n      longPressTimer.current = window.setTimeout(() => {\n        longPressTimer.current = null;\n        if(gesture.current===session&&!gestureGeometryValid(node))return;"],["  function move(event: PointerEvent<SVGSVGElement>) {\n","  function move(event: PointerEvent<SVGSVGElement>) {\n    if(touches.current.has(event.pointerId)&&!gestureGeometryValid(event.currentTarget))return;\n"],["  function up(event: PointerEvent<SVGSVGElement>) {\n","  function up(event: PointerEvent<SVGSVGElement>) {\n    if(touches.current.has(event.pointerId)&&!gestureGeometryValid(event.currentTarget))return;\n"]]){if(foldRecoveryCanvas.split(from).length!==2)throw Error('MOBILE_FOLD_GESTURE_DRIFT: '+from.slice(0,100));foldRecoveryCanvas=foldRecoveryCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,foldRecoveryCanvas);
console.log('MOBILE_FOLD_GESTURE: reject stale coordinates, preserve committed viewport');

// MOBILE-P0.10: cache indicator pane geometry independently of hover/inspection.
cpSync(join(root,'mobile/src/chart-pane-performance.ts'),join(dir,'src/domain/mobile-chart-pane-performance.ts'));
let performanceCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["import { workspaceBarAt } from \"@/domain/chart-workspace\";","import { workspaceBarAt } from \"@/domain/chart-workspace\";\nimport {studyPaneRange} from \"@/domain/mobile-chart-pane-performance\";"],["  // Static grid labels and date formatting do not change with the crosshair.","  // Indicator paths depend on the observed window, not on crosshair movement.\n  const paneStudyGeometry=useMemo(()=>g?studySeries.filter(({study})=>isPaneStudy(study.id)).map(({study,values})=>{\n    const oscillator=study.id===\"rsi\"||study.id===\"stoch-rsi\"||study.id===\"adx\";\n    const {low,top}=studyPaneRange(values,g.start,g.end,oscillator);\n    const y=(value:number)=>53-42*(value-low)/Math.max(top-low,1e-12);\n    return {study,values,levels:chartStudyReferenceLevels(study.id).map(level=>({level,y:y(level)})),\n      paths:values.map(series=>studyPath(series,g.start,g.end,g.x,y))};\n  }):[],[g,studySeries]);\n  const visibleCandleCount=useMemo(()=>g?visibleClosedCandles(g.rows,g.low,g.high):0,[g]);\n  // Static grid labels and date formatting do not change with the crosshair."],["      {g && studySeries.filter(({ study }) => isPaneStudy(study.id)).map(({ study, values }) => {\n        const plotted = values.flatMap(series => series.slice(g.start, g.end + 1))\n          .filter((value): value is number => value !== null && Number.isFinite(value));\n        const oscillator = study.id === \"rsi\" || study.id === \"stoch-rsi\" || study.id === \"adx\";\n        const low = oscillator ? 0 : Math.min(0, ...plotted);\n        const top = oscillator ? 100 : Math.max(0, ...plotted);\n        const y = (value: number) => 53 - 42 * (value - low) / Math.max(top - low, 1e-12);\n","      {g && paneStudyGeometry.map(({ study, values, levels, paths }) => {\n"],["{chartStudyReferenceLevels(study.id).map(level => <line key={level} x1={g.left} x2={g.right}\n              y1={y(level)} y2={y(level)}","{levels.map(({level,y}) => <line key={level} x1={g.left} x2={g.right}\n              y1={y} y2={y}"],["{values.map((series, index) => <path key={index} d={studyPath(series, g.start, g.end, g.x, y)}","{paths.map((path, index) => <path key={index} d={path}"],["  const pinned = pinnedVisible\n    ? chartCandleInspection(result.rows, g!.end, pinnedIndex, g!.start) : null;","  const pinned = useMemo(()=>pinnedVisible\n    ? chartCandleInspection(result.rows, g!.end, pinnedIndex, g!.start) : null,[result.rows,g?.start,g?.end,pinnedIndex,pinnedVisible]);"],["  const candleComparison = compareObservedCandles(\n    result.rows, comparisonAnchorTime, candle?.closeTime ?? null,\n  );","  const candleComparison = useMemo(()=>compareObservedCandles(\n    result.rows, comparisonAnchorTime, candle?.closeTime ?? null,\n  ),[result.rows,comparisonAnchorTime,candle?.closeTime]);"],["visibleClosedCandles(g.rows,g.low,g.high)===0","visibleCandleCount===0"],["data-veto-visible-candles={visibleClosedCandles(g.rows,g.low,g.high)}","data-veto-visible-candles={visibleCandleCount}"]]){if(performanceCanvas.split(from).length!==2)throw Error('MOBILE_PANE_PERFORMANCE_DRIFT: '+from.slice(0,100));performanceCanvas=performanceCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,performanceCanvas);
console.log('MOBILE_PANE_PERFORMANCE: stable indicator paths, bounded range scan and pinned inspection');

// MOBILE-P0.11: preserve original overlap policy; avoid unrelated identity pairs.
cpSync(join(root,'mobile/src/highlight-overlap.ts'),join(dir,'src/domain/mobile-highlight-overlap.ts'));
let highlightPerformanceCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["import {chartHighlightTiers,chartHighlightStyle,highlightNearObservedBoundary,highlightGeometricOverlap,type HighlightTier} from \"@/domain/chart-smart-highlight\";","import {chartHighlightTiers,chartHighlightStyle,highlightNearObservedBoundary,type HighlightTier} from \"@/domain/chart-smart-highlight\";\nimport {mobileHighlightOverlap} from \"@/domain/mobile-highlight-overlap\";"],["const overlap=highlightGeometricOverlap(eligible,result.atr14,result.lastCloseTime);","const overlap=mobileHighlightOverlap(eligible,result.atr14,result.lastCloseTime);"]]){if(highlightPerformanceCanvas.split(from).length!==2)throw Error('MOBILE_HIGHLIGHT_PERFORMANCE_DRIFT: '+from.slice(0,100));highlightPerformanceCanvas=highlightPerformanceCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,highlightPerformanceCanvas);
console.log('MOBILE_HIGHLIGHT_PERFORMANCE: identity grouped overlap, original evidence eligibility and order');

// MOBILE-P0.12: demand-driven comparison owners and event-driven background pause.
cpSync(join(root,'mobile/src/comparison-resource-policy.ts'),join(dir,'src/domain/mobile-comparison-resource-policy.ts'));
let resourceComparison=readFileSync(multiComparisonPath,'utf8');
for(const [from,to] of [["import { useCallback,useEffect, useId, useMemo, useState, type Dispatch, type SetStateAction } from \"react\";","import { useCallback,useEffect, useId, useMemo, useRef, useState, type Dispatch, type SetStateAction } from \"react\";\nimport {comparisonOwnerDemand,comparisonPollDelay,comparisonProviderBackoff,recordComparisonBackoff} from \"@/domain/mobile-comparison-resource-policy\";"],["  const [snapshot, setSnapshot] = useState<CandleSnapshot>(loading);","  const [snapshot, setSnapshot] = useState<CandleSnapshot>(loading);\n  const providerBackoffs=useRef(new Map<string,number>());"],["    let backoffUntil = 0;","    let backoffUntil=comparisonProviderBackoff(providerBackoffs.current,market,Date.now());\n    let resumeAfterPause=false;"],["        timer = setTimeout(poll, 15_000);\n        return;","        // Visibility and connectivity events resume this owner; do not wake a hidden page.\n        return;"],["        if (code) backoffUntil = Date.now() + (code === \"429\" ? 120_000 : 300_000);","        if (code&&!cancelled){\n          backoffUntil=recordComparisonBackoff(providerBackoffs.current,market,code,Date.now());\n        }"],["          timer = setTimeout(poll, Math.max(nextChartCandlePollDelay(interval, now, latest, failed), backoffUntil - now));","          const delay=comparisonPollDelay(!document.hidden,navigator.onLine,resumeAfterPause,nextChartCandlePollDelay(interval,now,latest,failed),backoffUntil-now);\n          if(delay!==null)timer=setTimeout(poll,delay);"],["      }\n    }\n    const resume = () => {\n      clearTimeout(timer);\n      if(document.hidden||!navigator.onLine)setSnapshot(markUnavailable);\n      void poll();\n    };","      }\n      resumeAfterPause=false;\n    }\n    const resume = () => {\n      clearTimeout(timer);\n      if(document.hidden||!navigator.onLine){\n        setSnapshot(markUnavailable);\n        if(running){resumeAfterPause=true;cancelRequest?.();}\n        return;\n      }\n      void poll();\n    };"],["  const historyLimits=workspaceHistoryLimits(workspace,sources,endTime,Date.now());","  const historyLimits=workspaceHistoryLimits(workspace,sources,endTime,Date.now());\n  // Only native Mobile isolates expanded panes. The visible consumer may share a hidden leader.\n  const isolatedPane=mobileArchive&&reviewLayout&&expandedPane!==null&&Number.isInteger(expandedPane)&&expandedPane>=0&&expandedPane<=sources.length?expandedPane:null;\n  const owners=comparisonOwnerDemand(sources,mobileActive,isolatedPane);"],["mobileActive&&sources[0]?.kind===\"FETCH\",historyLimits[0]","owners.has(0),historyLimits[0]"],["mobileActive&&sources[1]?.kind===\"FETCH\",historyLimits[1]","owners.has(1),historyLimits[1]"],["mobileActive&&sources[2]?.kind===\"FETCH\",historyLimits[2]","owners.has(2),historyLimits[2]"],["<ComparisonPane key={paneId} paneId={paneId} linked={workspace.linked} mobileActive={mobileActive} mobileContext={mobileContext} mobileArchive={mobileArchive}","<ComparisonPane key={paneId} paneId={paneId} linked={workspace.linked} mobileActive={mobileActive&&(isolatedPane===null||isolatedPane===index+1)} mobileContext={mobileContext} mobileArchive={mobileArchive}"]]){if(resourceComparison.split(from).length!==2)throw Error('MOBILE_COMPARISON_RESOURCE_DRIFT: '+from.slice(0,100));resourceComparison=resourceComparison.replace(from,to);}
writeFileSync(multiComparisonPath,resourceComparison);
console.log('MOBILE_COMPARISON_RESOURCES: shared owners preserved, expanded demand, hidden/offline pause');

// MOBILE-P0.13: defer hidden optional analysis, preserve the mounted full renderer.
cpSync(join(root,'mobile/src/comparison-render-policy.ts'),join(dir,'src/domain/mobile-comparison-render-policy.ts'));
let renderComparison=readFileSync(multiComparisonPath,'utf8');
for(const [from,to] of [["import {comparisonOwnerDemand,comparisonPollDelay,comparisonProviderBackoff,recordComparisonBackoff} from \"@/domain/mobile-comparison-resource-policy\";","import {comparisonOwnerDemand,comparisonPollDelay,comparisonProviderBackoff,recordComparisonBackoff,mergeComparisonPane} from \"@/domain/mobile-comparison-resource-policy\";\nimport {comparisonMiniDemand,comparisonEvidenceDemand} from \"@/domain/mobile-comparison-render-policy\";"],["workspaceBarAt, workspacePaneWindow, workspacePlotBarAt","workspaceBarAt, workspacePlotBarAt"],["  const { history, visible, start, count } = useMemo(() => workspacePaneWindow(rows, pane, endTime),\n    [rows, pane, endTime]);","  const cutoff=Math.min(pane.end??Infinity,endTime??Infinity);\n  const history=useMemo(()=>workspaceWindow(rows,Number.isFinite(cutoff)?cutoff:null,rows.length),[rows,cutoff]);\n  const count=pane.viewCount??pane.bars??42;\n  const start=Math.max(0,history.length-count);\n  const visible=useMemo(()=>history.slice(start),[history,start]);\n  const miniNeeded=comparisonMiniDemand(reviewLayout,mobileActive,activePane===paneIndex,miniResearch);\n  const evidenceNeeded=comparisonEvidenceDemand(reviewLayout,mobileActive,activePane===paneIndex,showEvidence);"],["  const summary=useMemo(()=>workspaceTechnicalSummary(history,market,pane.interval,status,historical,fetchedAt??0,fetchedAt??0),[history,market,pane.interval,status,historical,fetchedAt]);","  const summary=useMemo(()=>evidenceNeeded?workspaceTechnicalSummary(history,market,pane.interval,status,historical,fetchedAt??0,fetchedAt??0):null,[evidenceNeeded,history,market,pane.interval,status,historical,fetchedAt]);"],["useEffect(()=>{if(selectedObject!==activeEvidenceId)setSelectedObject(activeEvidenceId);},[selectedObject,activeEvidenceId]);","useEffect(()=>{if(evidenceNeeded&&selectedObject!==activeEvidenceId)setSelectedObject(activeEvidenceId);},[evidenceNeeded,selectedObject,activeEvidenceId]);"],["  const values = useMemo(() => pane.study\n","  const values = useMemo(() => miniNeeded&&pane.study\n"],["[history, pane.interval, pane.study]);","[miniNeeded,history, pane.interval, pane.study]);"],["  const prices = [...visible.flatMap(bar => [bar.low, bar.high]), ...values.slice(start).filter(value => value !== null)];\n  const low = Math.min(...prices);\n  const high = Math.max(...prices);","  const {low,high}=useMemo(()=>{\n    if(!miniNeeded)return {low:Infinity,high:-Infinity};\n    let low=Infinity,high=-Infinity;\n    for(const bar of visible){low=Math.min(low,bar.low,bar.high);high=Math.max(high,bar.low,bar.high);}\n    for(let i=start;i<values.length;i++){const value=values[i];if(value!=null){low=Math.min(low,value);high=Math.max(high,value);}}\n    return {low,high};\n  },[miniNeeded,visible,values,start]);"],["  const path = studyPath(values, start, history.length - 1, i => x(i - start), y);","  const path=useMemo(()=>miniNeeded?studyPath(values,start,history.length-1,i=>6+(i-start+0.5)*(266/visible.length),price=>11+(high-price)*96/range):\"\",[miniNeeded,values,start,history.length,visible.length,high,range]);"],["  const evidenceZones=showEvidence&&summary?summary.layers.filter(layer=>layer.kind===\"zone\"&&layer.price>=low&&layer.price<=high).slice(0,4):[];","  const evidenceZones=useMemo(()=>miniNeeded&&showEvidence&&summary?summary.layers.filter(layer=>layer.kind===\"zone\"&&layer.price>=low&&layer.price<=high).slice(0,4):[],[miniNeeded,showEvidence,summary,low,high]);"],["    if(!referenceCurrent)return null;","    if(!referenceCurrent||!mobileActive||(reviewLayout&&activePane!==paneIndex))return null;"],["  },[reference,referenceCurrent,pane.interval,visible,fetchedAt]);","  },[reference,referenceCurrent,mobileActive,reviewLayout,activePane,paneIndex,pane.interval,visible,fetchedAt]);"],["  const fullResult=useMemo(()=>{\n    const venue=workspaceMarketVenue(market);\n    const stamp=fullRows.at(-1)?.closeTime;\n    const result=analyzeNativeFixedChart(venue?fullRows:[],venue??\"hyperliquid\",pane.interval,stamp===undefined?0:stamp+1);\n    return status===\"current\"?result:{...result,status:result.rows.length?\"STALE\" as const:\"INSUFFICIENT\" as const};\n  },[fullRows,market,pane.interval,status]);","  const fullAnalysis=useMemo(()=>{\n    const venue=workspaceMarketVenue(market);\n    const stamp=fullRows.at(-1)?.closeTime;\n    return analyzeNativeFixedChart(venue?fullRows:[],venue??\"hyperliquid\",pane.interval,stamp===undefined?0:stamp+1);\n  },[fullRows,market,pane.interval]);\n  const fullResult=useMemo(()=>status===\"current\"?fullAnalysis:{...fullAnalysis,status:fullAnalysis.rows.length?\"STALE\" as const:\"INSUFFICIENT\" as const},[fullAnalysis,status]);"],["  const paneDrawingEditable=reviewLayout&&activePane===paneIndex&&","  const paneDrawingEditable=mobileActive&&reviewLayout&&activePane===paneIndex&&"],["{visible.length > 0 && (!reviewLayout||(miniResearch&&activePane===paneIndex)) && <>","{visible.length > 0 && miniNeeded && <>"]]){if(renderComparison.split(from).length!==2)throw Error('MOBILE_COMPARISON_RENDER_DRIFT: '+from.slice(0,100));renderComparison=renderComparison.replace(from,to);}
writeFileSync(multiComparisonPath,renderComparison);
console.log('MOBILE_COMPARISON_RENDER: deferred optional research, stable closed prefix and analysis');

// MOBILE-P0.16: bind primary CoPilot projection to the visible observed window.
cpSync(join(root,'mobile/src/primary-chart-context.ts'),join(dir,'src/domain/mobile-primary-chart-context.ts'));
let primaryContextSource=readFileSync(drawingRecoveryPath,'utf8');
const priorPrimaryContext="  useEffect(()=>{if(!mobileEmbedded||!mobileContext||!mobileActive||(designActive&&!replay&&!focus&&workspace.size>1&&activeWorkspacePane!==0))return;const m=selectedVerifiedMarket;mobileContext(m?{coin:m.coin,base:m.base,quote:m.quote,venue:m.venue,kind:m.kind,interval:extendedResearch??interval,state:replay?\"REPLAY\":extendedResearch?\"EXTENDED\":result.status,close:extendedResearch?null:result.lastCloseTime,fetchedAt:extendedResearch||replay?null:current.fetchedAt,selected:extendedResearch?null:selected?.id??null,point:!extendedResearch&&selectedIdentityReady&&!liveSourceUntrusted&&selected?{id:selected.id,kind:selected.kind,state:selected.state,source:selected.source,symbol:selected.symbol,interval:selected.interval,asOf:selected.asOf,confirmedAt:selected.confirmedAt,price:selected.price}:null}:null)},[mobileEmbedded,mobileContext,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.base,selectedVerifiedMarket?.quote,selectedVerifiedMarket?.venue,selectedVerifiedMarket?.kind,interval,extendedResearch,!!replay,result.status,result.lastCloseTime,selected,selectedIdentityReady,liveSourceUntrusted,current.fetchedAt,mobileOwnerEpoch,mobileActive,designActive,focus,workspace.size,activeWorkspacePane]);";
if(primaryContextSource.split(priorPrimaryContext).length!==2)throw Error('MOBILE_PRIMARY_CONTEXT_DRIFT');
primaryContextSource='import {primaryChartObservation} from "@/domain/mobile-primary-chart-context";\n'+primaryContextSource.replace(priorPrimaryContext,"  useEffect(()=>{if(!mobileEmbedded||!mobileContext||!mobileActive||(designActive&&!replay&&!focus&&workspace.size>1&&activeWorkspacePane!==0))return;const m=selectedVerifiedMarket;mobileContext(m?{coin:m.coin,base:m.base,quote:m.quote,venue:m.venue,kind:m.kind,interval:extendedResearch??interval,...primaryChartObservation({replay:!!replay,extended:!!extendedResearch,historical:view.viewport.endTime!=null,visibleClose:displayedWindow.rows.at(-1)?.closeTime??null,latestClose:result.lastCloseTime,fetchedAt:current.fetchedAt,sourceTrusted:selectedIdentityReady&&!liveSourceUntrusted,resultStatus:result.status,point:selected?{id:selected.id,kind:selected.kind,state:selected.state,source:selected.source,symbol:selected.symbol,interval:selected.interval,asOf:selected.asOf,confirmedAt:selected.confirmedAt,price:selected.price}:null})}:null)},[mobileEmbedded,mobileContext,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.base,selectedVerifiedMarket?.quote,selectedVerifiedMarket?.venue,selectedVerifiedMarket?.kind,interval,extendedResearch,!!replay,result.status,result.lastCloseTime,view.viewport.endTime,displayedWindow.rows.at(-1)?.closeTime,selected,selectedIdentityReady,liveSourceUntrusted,current.fetchedAt,mobileOwnerEpoch,mobileActive,designActive,focus,workspace.size,activeWorkspacePane]);");
writeFileSync(drawingRecoveryPath,primaryContextSource);
console.log('MOBILE_PRIMARY_CONTEXT: observed cutoff, historical withholding and live receipt trust');

/** R08: exact Global AutoScale kernel; preserve the Mobile controller and gesture policy. */
const qreViewportSource=join(root,'mobile/.global-source/src/domain/chart-price-viewport.ts');
if(git(['hash-object',qreViewportSource],{encoding:'utf8'}).trim()!=='d7d52e9bfaf4953c5ceddd1695d3a1a8d3725190')throw Error('GLOBAL_QRE_VIEWPORT_HASH');
cpSync(qreViewportSource,join(dir,'src/domain/chart-price-viewport.ts'));
let qreViewportCanvas=readFileSync(recoveryCanvasPath,'utf8');
const qreViewportEdits=[
 ['import {panPriceViewport,zoomPriceViewport,resolvePriceViewport,priceChartPinchAxes,pinchPriceViewport,type PriceViewport} from "@/domain/chart-price-viewport";','import {panPriceViewport,zoomPriceViewport,resolvePriceViewport,priceChartPinchAxes,pinchPriceViewport,automaticPriceViewport,closedPlotExtents,validPlotCandle,type PriceViewport} from "@/domain/chart-price-viewport";'],
 ['    const autoSpread = Math.max((hi - lo) * 1.2, hi * 0.003) * priceZoom;\n    const autoLow=(lo+hi-autoSpread)/2;\n    const {low,high}=resolvePriceViewport({low:autoLow,high:autoLow+autoSpread},recoveryLayout?manualPriceRange:null);','    const automatic=automaticPriceViewport(lo,hi,priceZoom);\n    if(!automatic)return null;\n    const {low,high}=resolvePriceViewport(automatic,recoveryLayout?manualPriceRange:null);']
];
for(const [from,to] of qreViewportEdits){if(qreViewportCanvas.split(from).length!==2)throw Error('GLOBAL_QRE_VIEWPORT_DRIFT: '+from.slice(0,100));qreViewportCanvas=qreViewportCanvas.replace(from,to);}
for(const [from,to] of [["  const g = useMemo(() => {\n    const window = chartWindow(result.rows, viewport);\n    if (window.rows.length < 2) return null;","  const closedWindow=useMemo(()=>chartWindow(result.rows,viewport),[result.rows,viewport]);\n  const closedExtents=useMemo(()=>closedPlotExtents(closedWindow.rows),[closedWindow]);\n  const g = useMemo(() => {\n    const window=closedWindow;\n    if(!closedExtents)return null;"],["    let lo=Infinity,hi=-Infinity,maxVolume=recoveryLayout?0:1;\n    for(const candle of window.rows){\n      if(candle.low<lo)lo=candle.low;\n      if(candle.high>hi)hi=candle.high;\n      if(candle.volume>maxVolume)maxVolume=candle.volume;\n    }","    let {lo,hi,maxVolume}=closedExtents;\n    if(!recoveryLayout)maxVolume=Math.max(1,maxVolume);"],["const forming = followsMarket && openCandle && openCandle.row.openTime","const forming = followsMarket && openCandle && validPlotCandle(openCandle.row) && openCandle.row.openTime"],["const mid = followsMarket ? liveMidPrice : null;","const mid = followsMarket && typeof liveMidPrice==='number' && Number.isFinite(liveMidPrice) && liveMidPrice>0 ? liveMidPrice : null;"],["}, [result.rows, viewport, width, height, mobile, candleIndex, openCandle, liveMidPrice, replaying, interval, priceZoom, recoveryLayout,manualPriceRange]);","}, [result.rows, viewport, closedWindow, closedExtents, width, height, mobile, candleIndex, openCandle, liveMidPrice, replaying, interval, priceZoom, recoveryLayout,manualPriceRange]);"]]){if(qreViewportCanvas.split(from).length!==2)throw Error('GLOBAL_QRE_EXTENTS_DRIFT: '+from.slice(0,100));qreViewportCanvas=qreViewportCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,qreViewportCanvas);
console.log('MOBILE_GLOBAL_QRE_VIEWPORT: exact upstream AutoScale 79f3ea74baca4b8ace1d8d93c1d6dd58a7be1fe1');

// R09: exact Global visual priority, retain a single price-axis label per price.
const qrePrioritySource=join(root,'mobile/.global-source/src/domain/chart-visual-priority.ts');
if(git(['hash-object',qrePrioritySource],{encoding:'utf8'}).trim()!=='70652ba49e7108021763a346f74f390441f7261f')throw Error('GLOBAL_QRE_PRIORITY_HASH');
cpSync(qrePrioritySource,join(dir,'src/domain/chart-visual-priority.ts'));
console.log('MOBILE_GLOBAL_QRE_HIGHLIGHT: 79f3ea74baca4b8ace1d8d93c1d6dd58a7be1fe1');

// R10: canonical Global Multi-Chart helpers; no change to data ownership.
for(const [relative,hash] of [["mobile/.global-source/src/domain/chart-workspace.ts","f0ee7386acc4d2af7c611d3127b97cf263d62c68"],["mobile/.global-source/src/domain/chart-mini-plot-range.ts","ee9b68a50529e7346f963f525eb0c119f8d75027"]]){
 const source=join(root,relative);if(git(['hash-object',source],{encoding:'utf8'}).trim()!==hash)throw Error('GLOBAL_MULTICHART_HASH: '+relative);
 cpSync(source,join(dir,relative.slice('mobile/.global-source/'.length)));
}
for(const [target,edits] of [[recoveryCanvasPath,[["import { workspaceBarAt } from \"@/domain/chart-workspace\";","import { prepareWorkspaceBarLookup } from \"@/domain/chart-workspace\";"],["  const linkedIndex = hover ? -1 : workspaceBarAt(result.rows, linkedTimeCursor);","  const lookupLinkedBar=useMemo(()=>prepareWorkspaceBarLookup(result.rows),[result.rows]);\n  const linkedIndex = hover ? -1 : lookupLinkedBar(linkedTimeCursor);"]]],[multiComparisonPath,[["readChartWorkspace, alignWorkspaceComparison, planWorkspaceComparisonSources, workspaceBarAt, workspacePlotBarAt","readChartWorkspace, reuseWorkspaceCandles, alignWorkspaceComparison, planWorkspaceComparisonSources, prepareWorkspaceBarLookup, workspacePlotBarAt"],["import {comparisonMiniDemand,comparisonEvidenceDemand} from \"@/domain/mobile-comparison-render-policy\";","import {comparisonMiniDemand,comparisonEvidenceDemand} from \"@/domain/mobile-comparison-render-policy\";\nimport {miniPlotRange} from \"@/domain/chart-mini-plot-range\";"],["        setSnapshot({ rows, fetchedAt, scope, status: isChartCloseCurrent(next, interval, fetchedAt)&&!document.hidden&&navigator.onLine ? \"current\" : \"stale\" });","        setSnapshot(previous=>({ rows:reuseWorkspaceCandles(previous.rows,rows,previous.scope===scope), fetchedAt, scope, status: isChartCloseCurrent(next, interval, fetchedAt)&&!document.hidden&&navigator.onLine ? \"current\" : \"stale\" }));"],["  const index = workspaceBarAt(visible, linked?sharedCursor:cursor);","  const lookupVisibleBar=useMemo(()=>prepareWorkspaceBarLookup(visible),[visible]);\n  const index = lookupVisibleBar(linked?sharedCursor:cursor);"],["  const {low,high}=useMemo(()=>{\n    if(!miniNeeded)return {low:Infinity,high:-Infinity};\n    let low=Infinity,high=-Infinity;\n    for(const bar of visible){low=Math.min(low,bar.low,bar.high);high=Math.max(high,bar.low,bar.high);}\n    for(let i=start;i<values.length;i++){const value=values[i];if(value!=null){low=Math.min(low,value);high=Math.max(high,value);}}\n    return {low,high};\n  },[miniNeeded,visible,values,start]);\n  const range = Math.max(high - low, high * 0.00001);","  const {low,high,range}=useMemo(()=>miniNeeded?miniPlotRange(visible,values,start):{low:Infinity,high:-Infinity,range:Infinity},[miniNeeded,visible,values,start]);"]]]]){
 let data=readFileSync(target,'utf8');for(const [from,to] of edits){if(data.split(from).length!==2)throw Error('GLOBAL_MULTICHART_DRIFT: '+from.slice(0,120));data=data.replace(from,to);}writeFileSync(target,data);
}
console.log('MOBILE_GLOBAL_QRE_MULTICHART: 5a6a504309f25a7abb7feed35f2d9e7a92a23ab2');
// K1C6B: protect optional mini-study rendering without modifying pinned sources.
let mobileMiniSource=readFileSync(multiComparisonPath,'utf8');
for(const [from,to] of [["import {comparisonMiniDemand,comparisonEvidenceDemand} from \"@/domain/mobile-comparison-render-policy\";","import {comparisonMiniDemand,comparisonEvidenceDemand,comparisonStudyPrices,comparisonPriceY} from \"@/domain/mobile-comparison-render-policy\";"],["? calculateChartStudy(history, NATIVE_FIXED_CHART_INTERVALS[pane.interval], pane.study === \"ema20\"\n      ? { id: \"ema\", period: 20 } : { id: \"sma\", period: 50 })[0] ?? [] : []","? comparisonStudyPrices(calculateChartStudy(history, NATIVE_FIXED_CHART_INTERVALS[pane.interval], pane.study === \"ema20\"\n      ? { id: \"ema\", period: 20 } : { id: \"sma\", period: 50 })[0] ?? []) : []"],["const y = (price: number) => 11 + (high - price) * 96 / range;","const y = (price: number) => comparisonPriceY(high,price,range);"],["price=>11+(high-price)*96/range","price=>comparisonPriceY(high,price,range)"]]){
 if(mobileMiniSource.split(from).length!==2)throw Error('MOBILE_MINI_STUDY_DRIFT: '+from.slice(0,120));
 mobileMiniSource=mobileMiniSource.replace(from,to);
}
writeFileSync(multiComparisonPath,mobileMiniSource);


// R11: exact Global layout-frame scheduler, native plot geometry remains Mobile-owned.
const qreFramesSource=join(root,'mobile/.global-source/src/domain/chart-gesture-frames.ts');
if(git(['hash-object',qreFramesSource],{encoding:'utf8'}).trim()!=='96cd0fa2ad640e39f474bc02d36be4a5fc316da3')throw Error('GLOBAL_QRE_FRAMES_HASH');
cpSync(qreFramesSource,join(dir,'src/domain/chart-gesture-frames.ts'));
let qreFoldCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["import { createChartGestureFrameScheduler } from \"@/domain/chart-gesture-frames\";","import { createChartGestureFrameScheduler,createChartLayoutFrameScheduler } from \"@/domain/chart-gesture-frames\";"],["import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from \"react\";","import { useCallback, useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type PointerEvent } from \"react\";"],["    activeAnchor.current=null;\n    setAnchorPreview(null);","    activeAnchor.current=null;\n    planDrag.current=null;\n    setAnchorPreview(null);"],["    const onWindowBlur=()=>{if(touches.current.size||activeAnchor.current)abortPointerGesture();};\n    const onVisibility=()=>{\n      if(document.visibilityState!==\"visible\"&&(touches.current.size||activeAnchor.current))\n        abortPointerGesture();\n    };","    const onWindowBlur=()=>{if(touches.current.size||gesture.current||activeAnchor.current||planDrag.current!==null)abortPointerGesture();else resetHover();};\n    const onVisibility=()=>{if(document.visibilityState!==\"visible\")onWindowBlur();};"],["  },[abortPointerGesture,gestureFrames,clearLongPress]);","  },[abortPointerGesture,gestureFrames,clearLongPress,resetHover]);"],["    const resize = () => {\n      setFocusViewportHeight(window.visualViewport?.height ?? window.innerHeight);\n      setLayoutViewportWidth(window.innerWidth);\n    };\n    resize();\n    window.addEventListener(\"resize\", resize);\n    window.visualViewport?.addEventListener(\"resize\",resize);\n    return () => {window.removeEventListener(\"resize\", resize);window.visualViewport?.removeEventListener(\"resize\",resize);};","    const measure=()=>{\n      setFocusViewportHeight(window.visualViewport?.height ?? window.innerHeight);\n      setLayoutViewportWidth(window.innerWidth);\n    };\n    const frames=createChartLayoutFrameScheduler({request:cb=>window.requestAnimationFrame(cb),cancel:id=>window.cancelAnimationFrame(id),measure});\n    const resize=frames.schedule;\n    measure();\n    window.addEventListener(\"resize\", resize);\n    window.visualViewport?.addEventListener(\"resize\",resize);\n    return () => {frames.dispose();window.removeEventListener(\"resize\", resize);window.visualViewport?.removeEventListener(\"resize\",resize);};"],["    let frame=0;\n    // Input overlays","    // Input overlays"],["    const measure=()=>{\n      cancelAnimationFrame(frame);\n      frame=requestAnimationFrame(()=>{","    const layoutFrames=createChartLayoutFrameScheduler({request:cb=>window.requestAnimationFrame(cb),cancel:id=>window.cancelAnimationFrame(id),measure:()=>{"],["      });\n    };\n    const observer=new ResizeObserver(measure);","      }});\n    const measure=layoutFrames.schedule;\n    const observer=new ResizeObserver(measure);"],["return()=>{cancelAnimationFrame(frame);observer.disconnect();","return()=>{layoutFrames.dispose();observer.disconnect();"],["  // A new closed candle should not destroy an unfinished user trendline.","  // Retire stale pointer geometry before paint; keep committed viewport and drawings.\n  const priorPlotSize=useRef({width,height});\n  useLayoutEffect(()=>{\n    const previous=priorPlotSize.current;priorPlotSize.current={width,height};\n    if(previous.width===width&&previous.height===height)return;\n    if(touches.current.size||gesture.current||activeAnchor.current||planDrag.current!==null)abortPointerGesture();else resetHover();\n  },[width,height,abortPointerGesture,resetHover]);\n  // A new closed candle should not destroy an unfinished user trendline."]]){if(qreFoldCanvas.split(from).length!==2)throw Error('GLOBAL_QRE_FOLD_DRIFT: '+from.slice(0,100));qreFoldCanvas=qreFoldCanvas.replace(from,to);}
writeFileSync(recoveryCanvasPath,qreFoldCanvas);
console.log('MOBILE_GLOBAL_QRE_FOLD: 21edd7b8c22c148fedd8e6598767e297f9d6aa0e');

// R12: original bounded Global market stream pool and exact-feed isolation.
for(const [relative,hash] of [["mobile/.global-source/src/data/market/veto-market-stream-pool.mjs","00c2a4978889a66e698b42360a4990619fad9794"],["mobile/.global-source/src/data/market/veto-market-stream-pool.d.mts","827dccdef607c83e28ecabdd235f0c4b284cfc92"],["mobile/.global-source/src/data/market/veto-multivenue-market-stream.ts","12cb3b4eded31cf29c69c62d7867c110577e9d9a"]]){
 const source=join(root,relative);if(git(['hash-object',source],{encoding:'utf8'}).trim()!==hash)throw Error('GLOBAL_STREAM_HASH: '+relative);
 cpSync(source,join(dir,relative.slice('mobile/.global-source/'.length)));
}
console.log('MOBILE_GLOBAL_QRE_MARKET_STREAM_POOL: 9390c07aded2ca3ac042ed74c5a832980eb9796c');

// R13: original canonical analytics and point-in-time evidence projection.
for(const [relative,hash] of [["mobile/.global-source/src/domain/auto-chart-analysis.ts","72ceac94601c0762c82b46b6752573f9e818950e"],["mobile/.global-source/src/domain/veto-charts-structure.ts","c6108cedab9e062dda7f592966f69a5d7712b8ee"],["mobile/.global-source/src/domain/chart-renderer-evidence.ts","fd967cbfe9ee5a780e57683b04d1e38e3357f06e"]]){
 const source=join(root,relative);if(git(['hash-object',source],{encoding:'utf8'}).trim()!==hash)throw Error('GLOBAL_ANALYSIS_HASH: '+relative);
 cpSync(source,join(dir,relative.slice('mobile/.global-source/'.length)));
}
console.log('MOBILE_GLOBAL_QRE_NATIVE_ANALYSIS: bad15a9c8f24f1bfcc8a601eee1bf40156030e94');

// R14: canonical drawing draft admission, preserve completed drawing history.
const qreDrawingSource=join(root,'mobile/.global-source/src/domain/chart-drawings.ts');
if(git(['hash-object',qreDrawingSource],{encoding:'utf8'}).trim()!=='e93987c005bb4a5baea6865264e0252b11120f33')throw Error('GLOBAL_QRE_DRAWING_HASH');
cpSync(qreDrawingSource,join(dir,'src/domain/chart-drawings.ts'));
let qreDrawingCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["  DRAWING_TOOLS,\n  drawingSegments,","  DRAWING_TOOLS,\n  currentDrawingDraft,\n  drawingSegments,"],["  const [draft, setDraft] = useState<DrawingPoint | null>(null);","  const [draftRecord, setDraftRecord] = useState<{tool:DrawingTool;point:DrawingPoint}|null>(null);"],["  useEffect(() => {\n    setDraft(null);\n    if(recoveryLayout&&(touches.current.size||activeAnchor.current))abortPointerGesture();\n    activeAnchor.current = null;\n    setAnchorPreview(null);\n    resetHover();\n  }, [drawingTool, replaying, resetHover, recoveryLayout, abortPointerGesture]);","  useLayoutEffect(() => {\n    setDraftRecord(null);\n    if(touches.current.size||gesture.current||activeAnchor.current)abortPointerGesture();\n    resetHover();\n  }, [drawingTool,replaying,canEditDrawings,canAddDrawing,resetHover,abortPointerGesture]);"],["  useEffect(() => {\n    activeAnchor.current = null;\n    setAnchorPreview(null);\n    if(gesture.current?.body)abortPointerGesture();\n    setBodyPreview(null);\n  }, [selectedDrawingId, result.lastCloseTime, drawingTool, replaying, canEditDrawings, abortPointerGesture]);","  useLayoutEffect(() => {\n    if(activeAnchor.current||gesture.current?.body)abortPointerGesture();\n    setAnchorPreview(null);\n    setBodyPreview(null);\n  }, [selectedDrawingId,result.lastCloseTime,drawingTool,replaying,canEditDrawings,abortPointerGesture]);"],["    setDraft((previous) =>\n      previous && !result.rows.some((row) => row.closeTime === previous.time) ? null : previous,","    setDraftRecord((previous) =>\n      previous && !result.rows.some((row) => row.closeTime === previous.point.time) ? null : previous,"],["  const renderableDrawings = useMemo(","  const draft=currentDrawingDraft(draftRecord,drawingTool,canEditDrawings,canAddDrawing,replaying,loadedCloseTimes);\n  const renderableDrawings = useMemo("],["    if (!bar || !canAddDrawing) return;","    if (!bar || !canAddDrawing || !canEditDrawings || replaying) return;"],["    else if (!draft) setDraft(point);","    else if (!draft) setDraftRecord({tool:drawingTool,point});"]]){if(qreDrawingCanvas.split(from).length!==2)throw Error('GLOBAL_QRE_DRAWING_DRIFT: '+from.slice(0,100));qreDrawingCanvas=qreDrawingCanvas.replace(from,to);}
if(qreDrawingCanvas.split('setDraft(null)').length!==4)throw Error('GLOBAL_QRE_DRAWING_CLEAR_DRIFT');
qreDrawingCanvas=qreDrawingCanvas.replaceAll('setDraft(null)','setDraftRecord(null)');
writeFileSync(recoveryCanvasPath,qreDrawingCanvas);
console.log('MOBILE_GLOBAL_QRE_DRAWING: 77978eb503b38040e7be01239ac19e260993f3d8');

// R18: canonical CoPilot belief revision and exact-scope research checkpoints.
for(const [relative,hash] of [["mobile/.global-source/src/domain/veto-copilot-decision-report.mjs","dd29426f605fb9761f64048887b8904ee846db97"],["mobile/.global-source/src/domain/veto-copilot-research-session.mjs","919761d26b6d92d24c55150f9841b35bd8427868"],["mobile/.global-source/src/domain/veto-copilot-decision-report.d.mts","004bbefa985eacba6055779e01f417d79061c333"],["mobile/.global-source/src/components/charts/veto-copilot-decision-report.tsx","bacba2971197c5bb21a91d1b23d60c31dcd46677"],["mobile/.global-source/src/domain/veto-intelligence-display.mjs","af56cf45040930841f5a3e256a55be2a7d170180"],["mobile/.global-source/src/domain/veto-intelligence-display.d.mts","dddf5ba261a384a4f52b5fd5b5468bad114819b0"]]){
 const source=join(root,relative);if(git(['hash-object',source],{encoding:'utf8'}).trim()!==hash)throw Error('GLOBAL_COPILOT_HASH: '+relative);
 cpSync(source,join(dir,relative.slice('mobile/.global-source/'.length)));
}
console.log('MOBILE_GLOBAL_QRE_COPILOT_REPORT: 98c10b66b75b0378226ddc8637e50b0b334937ad');

// Owner acceptance P0: never paint a positive-price chart into an empty manual range.
let ownerCanvas=readFileSync(recoveryCanvasPath,'utf8');
const ownerFrom='const {low,high}=resolvePriceViewport(automatic,recoveryLayout?manualPriceRange:null);';
if(ownerCanvas.split(ownerFrom).length!==2)throw Error('OWNER_PRICE_RANGE_DRIFT');
ownerCanvas='import {mobileManualRangeAllowed,mobileSafePriceRange} from "@/domain/mobile-chart-recovery";\n'+ownerCanvas.replace(ownerFrom,'const {low,high}=recoveryLayout?mobileSafePriceRange(automatic,manualPriceRange,window.rows):resolvePriceViewport(automatic,null);');
const ownerEffect='  const observedPlotBounds=g?{';
if(ownerCanvas.split(ownerEffect).length!==2)throw Error('OWNER_PRICE_EFFECT_DRIFT');
ownerCanvas=ownerCanvas.replace(ownerEffect,'  useLayoutEffect(()=>{if(recoveryLayout&&manualPriceRange&&closedWindow.rows.length>=2&&!mobileManualRangeAllowed(manualPriceRange,closedWindow.rows)){abortPointerGesture();updatePriceRange(null);setPriceZoom(1);}},[recoveryLayout,manualPriceRange,closedWindow,abortPointerGesture,updatePriceRange]);\n'+ownerEffect);
writeFileSync(recoveryCanvasPath,ownerCanvas);

// Owner P0: use the measured CSS-pixel plot budget, not desktop SVG max-height rules.
let ownerGeometryCanvas=readFileSync(recoveryCanvasPath,'utf8');
const ownerSvgStyle='style={workspacePane||nativeHeight!==null?{height}:undefined}';
if(ownerGeometryCanvas.split(ownerSvgStyle).length!==2)throw Error('OWNER_PLOT_GEOMETRY_DRIFT');
ownerGeometryCanvas=ownerGeometryCanvas.replace(ownerSvgStyle,'data-mobile-plot-budget={nativeHeight??undefined} style={nativeHeight!==null?{height:nativeHeight,maxHeight:"none",minHeight:0}:workspacePane?{height}:undefined}');
writeFileSync(recoveryCanvasPath,ownerGeometryCanvas);

// R19A: exact Global local AC/AA/MA projection; no private EYE server route.
for(const [relative,hash] of [["mobile/.global-source/src/domain/veto-copilot-eye-context.mjs","fbcc0e59032a9a1bddbd3350c2cab5a6acda0a08"],["mobile/.global-source/src/domain/veto-copilot-eye-context.d.mts","e33ed378b0e545e186a1506bb53132cef81413e1"],["mobile/.global-source/src/domain/eye-council-summary.ts","7cebceeef9abd7b351b539bf6991ac6ad0c96651"]]){
 const source=join(root,relative);if(git(['hash-object',source],{encoding:'utf8'}).trim()!==hash)throw Error('GLOBAL_FUSION_HASH: '+relative);
 cpSync(source,join(dir,relative.slice('mobile/.global-source/'.length)));
}
cpSync(join(root,'mobile/src/mobile-intelligence-fusion.tsx'),join(dir,'src/components/charts/mobile-intelligence-fusion.tsx'));
let mobileFusionExperience=readFileSync(path,'utf8');
const fusionAnchor='              {mobileDecisionVisible&&decisionChapter==="evidence"&&mobileProjection&&<VetoCopilotResearchSession';
if(mobileFusionExperience.split(fusionAnchor).length!==2)throw Error('MOBILE_FUSION_ANCHOR_DRIFT');
mobileFusionExperience='import {MobileIntelligenceFusion} from "./mobile-intelligence-fusion";\n'+mobileFusionExperience.replace(fusionAnchor,'              {mobileDecisionVisible&&decisionChapter==="evidence"&&mobileProjection&&<MobileIntelligenceFusion context={context} projection={mobileProjection} ru={ru}/>}\n'+fusionAnchor);
writeFileSync(path,mobileFusionExperience);
console.log('MOBILE_R19_FUSION: 7221b329e003d933f3739522d15c3742cb8e2adf');

// R19B: share the exact public Portfolio scenario universe, never ledger balances.
const globalPortfolioSource=join(root,'mobile/.global-source/src/domain/veto-portfolio-what-if.ts');
if(git(['hash-object',globalPortfolioSource],{encoding:'utf8'}).trim()!=='9ff613082c2267ba93a46ca27ed07fdcd5f11302')throw Error('GLOBAL_PORTFOLIO_SCOPE_HASH');
cpSync(globalPortfolioSource,join(dir,'src/domain/veto-portfolio-what-if.ts'));

// MFE-021C: exact Global live fallback; retain Mobile manual scale guard.
let mobileLiveFrameCanvas=readFileSync(recoveryCanvasPath,'utf8');
const liveFrameEdit=(from,to)=>{if(mobileLiveFrameCanvas.split(from).length!==2)throw Error('MOBILE_LIVE_FRAME_DRIFT: '+from.slice(0,100));mobileLiveFrameCanvas=mobileLiveFrameCanvas.replace(from,to)};
liveFrameEdit("    let {lo,hi,maxVolume}=closedExtents;\n    if(!recoveryLayout)maxVolume=Math.max(1,maxVolume);",'');
liveFrameEdit('const forming = followsMarket && openCandle','const formingCandidate = followsMarket && openCandle');
liveFrameEdit('const mid = followsMarket && typeof liveMidPrice','const midCandidate = followsMarket && typeof liveMidPrice');
liveFrameEdit("    if (forming) {\n      lo = Math.min(lo, forming.row.low);\n      hi = Math.max(hi, forming.row.high);\n      maxVolume = Math.max(maxVolume, forming.row.volume);\n    }\n    if (mid != null) {\n      lo = Math.min(lo, mid);\n      hi = Math.max(hi, mid);\n    }\n    const automatic=automaticPriceViewport(lo,hi,priceZoom);\n    if(!automatic)return null;\n    const {low,high}=recoveryLayout?mobileSafePriceRange(automatic,manualPriceRange,window.rows):resolvePriceViewport(automatic,null);","    const liveFrame=resolveLivePlotFrame(closedExtents,formingCandidate,midCandidate,recoveryLayout?Math.max(1,priceZoom):priceZoom,null);\n    if(!liveFrame)return null;\n    const forming=liveFrame.forming,mid=liveFrame.mid;\n    const maxVolume=recoveryLayout?liveFrame.maxVolume:Math.max(1,liveFrame.maxVolume);\n    const {low,high}=recoveryLayout?mobileSafePriceRange(liveFrame.range,manualPriceRange,window.rows):liveFrame.range;");
mobileLiveFrameCanvas='import {resolveLivePlotFrame} from "@/domain/chart-price-viewport";\n'+mobileLiveFrameCanvas;
writeFileSync(recoveryCanvasPath,mobileLiveFrameCanvas);
console.log('MOBILE_GLOBAL_LIVE_FRAME: closed candle fallback 79f3ea74baca4b8ace1d8d93c1d6dd58a7be1fe1');

// MFE-021D: scope inspector focus and Escape to the original candle canvas.
let inspectorCanvas=readFileSync(recoveryCanvasPath,'utf8');
for(const [from,to] of [["  const [candleDetailsOpen, setCandleDetailsOpen] = useState(false);","  const [candleDetailsOpen, setCandleDetailsOpen] = useState(false);\n  const closeCandleInspector=()=>{setCandleDetailsOpen(false);if(recoveryLayout)requestAnimationFrame(()=>host.current?.querySelector<HTMLButtonElement>(\".v21-ribbon-expand\")?.focus({preventScroll:true}));};\n  const toggleCandleInspector=()=>{if(candleDetailsOpen){closeCandleInspector();return;}setCandleDetailsOpen(true);if(recoveryLayout)requestAnimationFrame(()=>host.current?.querySelector<HTMLButtonElement>(\".v20-candle-heading button\")?.focus({preventScroll:true}));};"],["onClick={() => setCandleDetailsOpen((value) => !value)}>","onClick={toggleCandleInspector}>"],["data-close-time={candle.closeTime} aria-label={ru ? \"Паспорт выбранной свечи\" : \"Selected candle passport\"}>","data-close-time={candle.closeTime} aria-label={ru ? \"Паспорт выбранной свечи\" : \"Selected candle passport\"} onKeyDown={event=>{if(recoveryLayout&&chartInspectorEscape(event)){event.preventDefault();event.stopPropagation();closeCandleInspector();}}}>"],["<button type=\"button\" onClick={() => setCandleDetailsOpen(false)}","<button type=\"button\" onClick={closeCandleInspector}"]]){if(inspectorCanvas.split(from).length!==2)throw Error('MOBILE_INSPECTOR_DRIFT: '+from.slice(0,100));inspectorCanvas=inspectorCanvas.replace(from,to);}
inspectorCanvas='import {chartInspectorEscape} from "@/domain/mobile-chart-recovery";\n'+inspectorCanvas;
writeFileSync(recoveryCanvasPath,inspectorCanvas);

// MFE-021E: scope-safe secondary pane updates and retired cursor cleanup.
let mobilePaneInteraction=readFileSync(multiComparisonPath,'utf8');
for(const [from,to] of [["  const updatePane=(index:number,next:WorkspacePane)=>onChange(previous=>previous.size!==size?previous:({...previous,layouts:{...previous.layouts,[size]:previous.layouts[size].map((item,i)=>i===index?next:item)}}));","  const updatePane=(index:number,next:WorkspacePane)=>{\n    const expected=panes[index];if(!expected)return;\n    if(mobileArchive&&reviewLayout&&activePane===index+1&&(next.market!==expected.market||next.interval!==expected.interval))mobileContext?.(null);\n    onChange(previous=>{\n      if(previous.size!==size)return previous;\n      const current=previous.layouts[size][index];if(!current)return previous;\n      const updated=mobileArchive?mergeComparisonPane(current,expected,next):next;\n      if(updated===current)return previous;\n      return {...previous,layouts:{...previous.layouts,[size]:previous.layouts[size].map((item,i)=>i===index?updated:item)}};\n    });\n  };"],["  const externalCursor=linked&&cursorOwner!==`comparison:${paneId}`?sharedCursor:null;","  const externalCursor=linked&&cursorOwner!==`comparison:${paneId}`?sharedCursor:null;\n  useEffect(()=>()=>{if(mobileArchive)onCursor(paneId,null);},[mobileArchive,onCursor,paneId]);"]]){if(mobilePaneInteraction.split(from).length!==2)throw Error('MOBILE_PANE_INTERACTION_DRIFT: '+from.slice(0,100));mobilePaneInteraction=mobilePaneInteraction.replace(from,to);}
writeFileSync(multiComparisonPath,mobilePaneInteraction);

// MFE-021F: extended intervals preserve the Mobile owner boundary. The original
// fixed-interval analysis/replay contract is retained; no trading capability is granted.
const extendedResearchPath=join(dir,'src/components/charts/veto-extended-timeframe-research.tsx');
let extendedResearchSource=readFileSync(extendedResearchPath,'utf8');
for(const [from,to] of [["type ResearchProps={","type ResearchProps={\n mobileArchive?:MobileSessionArchive|undefined;mobileActive?:boolean;"],[" const {market,interval,ru,onExit}=props;"," const {market,interval,ru,onExit,mobileArchive,mobileActive=true}=props;\n if(!extendedResearchAdmission(!!mobileArchive,mobileActive))return null;"],["onTimeGridChange}:ResearchProps&{market:VetoMarket;venue:ChartCandleVenue})","onTimeGridChange,mobileArchive}:ResearchProps&{market:VetoMarket;venue:ChartCandleVenue})"],["const drawingStore=useResearchDrawings(market.coin,interval);","const drawingStore=useResearchDrawings(market.coin,interval,true,mobileArchive);"],["data-research-trade-authorized=\"false\">\n  <header","data-research-trade-authorized=\"false\" data-native-extended-research={mobileArchive?\"true\":undefined}>\n  <header"],["<p role=\"note\">{ru?\"Расширенные интервалы: анализ и Replay. Рисунки сохраняются на этом устройстве. Торговые сценарии и ордера пока недоступны.\":\"Extended intervals: analysis and Replay. Drawings are saved on this device. Trading scenarios and orders are not available yet.\"}</p>","<p role=\"note\">{mobileArchive?(ru?\"Расширенные интервалы · анализ закрытых свечей и Replay. Рисунки только в текущей сессии. Торговые сценарии и ордера недоступны.\":\"Extended intervals · closed-bar analysis and Replay. Drawings stay in this session only. Trading scenarios and orders unavailable.\"):(ru?\"Расширенные интервалы: анализ и Replay. Рисунки сохраняются на этом устройстве. Торговые сценарии и ордера пока недоступны.\":\"Extended intervals: analysis and Replay. Drawings are saved on this device. Trading scenarios and orders are not available yet.\")}</p>"]]){if(extendedResearchSource.split(from).length!==2)throw Error('MOBILE_EXTENDED_RESEARCH_DRIFT: '+from.slice(0,100));extendedResearchSource=extendedResearchSource.replace(from,to);}
extendedResearchSource='import type {MobileSessionArchive} from "@/domain/mobile-session-archive";\nimport {extendedResearchAdmission} from "@/domain/mobile-chart-launch-policy";\n'+extendedResearchSource;
writeFileSync(extendedResearchPath,extendedResearchSource);
let extendedOwnerSource=readFileSync(path,'utf8');
for(const [from,to] of [["<VetoExtendedTimeframeResearch key={symbol+\":\"+extendedResearch} professionalShell={designRecovery}","<VetoExtendedTimeframeResearch mobileArchive={mobileChartArchive} mobileActive={!mobileEmbedded||mobileActive} key={symbol+\":\"+extendedResearch} professionalShell={designRecovery}"],["const researchContent=researchActive&&extendedResearch&&extendedView&&extendedKey?<main className=\"v10-main\"","const researchContent=researchActive&&extendedResearch&&extendedView&&extendedKey?<main className=\"v10-main\" data-native-research-shell={mobileEmbedded?\"true\":undefined}"]]){if(extendedOwnerSource.split(from).length!==2)throw Error('MOBILE_EXTENDED_OWNER_DRIFT: '+from.slice(0,100));extendedOwnerSource=extendedOwnerSource.replace(from,to);}
writeFileSync(path,extendedOwnerSource);

// MOBILE 1.0 owner rejection: the explicit Auto control always restores automatic pricing.
let mobileAutoControl=readFileSync(recoveryCanvasPath,'utf8');
const autoControlFrom='updatePriceRange(manualPriceRef.current?null:{low:g.low,high:g.high});setPriceZoom(1);';
if(mobileAutoControl.split(autoControlFrom).length!==2)throw Error('MOBILE_AUTO_CONTROL_DRIFT');
mobileAutoControl=mobileAutoControl.replace(autoControlFrom,'updatePriceRange(null);setPriceZoom(1);');
writeFileSync(recoveryCanvasPath,mobileAutoControl);

// Mobile 1.0 P0-D: explicit independent Ask action on the extended research header.
let mobileExtendedAskOwner=readFileSync(path,'utf8');
const extendedAskFrom="onSelect={chooseExtendedMarket} {...(designRecovery?{controlledOpen:assetOpen,onOpenChange:setAssetOpen}:{})}/>",extendedAskTo="onSelect={chooseExtendedMarket} {...(designRecovery?{controlledOpen:assetOpen,onOpenChange:setAssetOpen}:{})}/>\n      {mobileEmbedded&&mobileActive&&mobileOnAsk&&<button type=\"button\" className=\"mobile-extended-ask\" data-mobile-chart-ask=\"true\" data-mobile-extended-ask=\"true\" aria-label=\"CoPilot\" onClick={()=>mobileOnAsk({mode:\"extended\",coin:selectedVerifiedMarket?.coin,base:selectedVerifiedMarket?.base,quote:selectedVerifiedMarket?.quote,venue:selectedVerifiedMarket?.venue,kind:selectedVerifiedMarket?.kind,interval:extendedResearch})}>{ru?\"Спросить VETO\":\"Ask VETO\"}</button>}";
if(mobileExtendedAskOwner.split(extendedAskFrom).length!==2)throw Error('MOBILE_EXTENDED_ASK_DRIFT');
mobileExtendedAskOwner=mobileExtendedAskOwner.replace(extendedAskFrom,extendedAskTo);
writeFileSync(path,mobileExtendedAskOwner);
