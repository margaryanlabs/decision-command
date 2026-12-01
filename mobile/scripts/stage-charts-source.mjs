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
replace('export function VetoChartsExperience() {','export function VetoChartsExperience({mobileEmbedded=false,mobileMarket=null,mobileTheme,mobileContext,mobileWatchEvents,mobileActive=true,mobileOwnerEpoch=0,mobileOnMemory}:{mobileEmbedded?:boolean;mobileMarket?:string|null;mobileTheme?:"dark"|"light";mobileContext?:(value:unknown)=>void;mobileWatchEvents?:(value:ScenarioWatch[])=>void;mobileActive?:boolean;mobileOwnerEpoch?:number;mobileOnMemory?:()=>void}={}) {');
replace('const professionalPreview = productionProfessional || reviewOptions.professional;','const professionalPreview = mobileEmbedded || productionProfessional || reviewOptions.professional;');
replace('const designRecovery = professionalPreview && (productionProfessional || designQuery.get("design") !== "legacy");','const designRecovery = professionalPreview && (mobileEmbedded || productionProfessional || designQuery.get("design") !== "legacy");');
replace('const binanceDataApproved = true;','const binanceDataApproved = !mobileEmbedded;');
replace('const memberExperienceEnabled = standaloneReview ||\n    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true";','const memberExperienceEnabled = !mobileEmbedded && (standaloneReview ||\n    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true");');
replace('typeof window!=="undefined"\n      ? readRequestedChartMarket(window.location.search) : null);','mobileEmbedded ? (mobileMarket && isChartMarketCoin(mobileMarket) ? mobileMarket : null) : typeof window!=="undefined"\n      ? readRequestedChartMarket(window.location.search) : null);');
// Exact selection stays subject to the existing exchange-catalog verification.
replace('  // Timeframe only accompanies a separately verified market identity.','  useEffect(()=>{if(mobileEmbedded&&mobileMarket&&isChartMarketCoin(mobileMarket))setRequestedSavedMarket(mobileMarket)},[mobileEmbedded,mobileMarket]);\n  // Timeframe only accompanies a separately verified market identity.');

replace('  const lensPassport = lensOpen && selected ? buildVetoLensPassport(context, selected) : null;', '  useEffect(()=>{if(!mobileEmbedded||!mobileContext)return;const m=selectedVerifiedMarket;mobileContext(m?{coin:m.coin,base:m.base,quote:m.quote,venue:m.venue,kind:m.kind,interval:extendedResearch??interval,state:replay?"REPLAY":extendedResearch?"EXTENDED":result.status,close:extendedResearch?null:result.lastCloseTime,selected:extendedResearch?null:selected?.id??null}:null)},[mobileEmbedded,mobileContext,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.base,selectedVerifiedMarket?.quote,selectedVerifiedMarket?.venue,selectedVerifiedMarket?.kind,interval,extendedResearch,!!replay,result.status,result.lastCloseTime,selected?.id]);\n  const lensPassport = lensOpen && selected ? buildVetoLensPassport(context, selected) : null;');
replace('  const chooseTerminalTheme = (value:"dark"|"light") => {','  useEffect(()=>{if(mobileEmbedded&&mobileTheme)setTerminalTheme(mobileTheme)},[mobileEmbedded,mobileTheme]);\n  const chooseTerminalTheme = (value:"dark"|"light") => {');
replace('    // Match browser/system toolbar to the chosen surface on Android/WebView.','    if(mobileEmbedded)return;\n    // Match browser/system toolbar to the chosen surface on Android/WebView.');
replace('  }, [terminalTheme]);','  }, [terminalTheme,mobileEmbedded]);');
replace('  const receiveWatchEvents = useCallback((confirmed: ScenarioWatch[]) => {','  const receiveWatchEvents = useCallback((confirmed: ScenarioWatch[]) => {\n    if(mobileEmbedded)mobileWatchEvents?.(confirmed);');
replace('      return fresh.length ? [...previous, ...fresh] : previous;\n    });\n  }, []);','      return fresh.length ? [...previous, ...fresh] : previous;\n    });\n  }, [mobileEmbedded,mobileWatchEvents]);');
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
replace('  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;','  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;\n  const mobileProjection=mobileEmbedded&&mobileActive&&designActive?projectCopilotContext(context,selectedVerifiedMarket,candleSource,selected?{kind:"OBJECT",id:selected.id}:null,activeChartSliceKey):null;\n  const mobileDecisionVisible=mobileEmbedded&&mobileActive&&designActive&&!panelOpen&&(professionalDockSpace==="mobile"?designSection==="decisions"&&designSize!=="peek":designDesktop==="decisions");');
replace('const positionPlanner=(<VetoChartPositionPlan key=','const positionPlanner=(<VetoChartPositionPlan mobileGuardian={mobileEmbedded} key=');
replace('              {designActive&&<div className="vcd-decision-watch" ref={setDesignDecisionTarget}/> }','              {mobileDecisionVisible&&decisionChapter==="challenge"&&mobileProjection&&<VetoCopilotBlindSpots context={context} projection={mobileProjection} ru={ru}/>}\n              {mobileDecisionVisible&&decisionChapter==="watch"&&mobileProjection&&<VetoCopilotObserver context={context} projection={mobileProjection} ru={ru}/>}\n              {designActive&&<div className="vcd-decision-watch" ref={setDesignDecisionTarget}/> }');
replace('import {VetoCopilotBlindSpots} from "./veto-copilot-blind-spots";','import {VetoCopilotBlindSpots} from "./veto-copilot-blind-spots";\nimport {VetoCopilotScenarioComparison} from "./veto-copilot-scenario-comparison";\nimport {VetoCopilotResearchSession} from "./veto-copilot-research-session";\nimport {VetoCopilotHistorical} from "./veto-copilot-historical";');
replace('              {mobileDecisionVisible&&decisionChapter==="challenge"&&mobileProjection&&<VetoCopilotBlindSpots context={context} projection={mobileProjection} ru={ru}/>}','              {mobileDecisionVisible&&decisionChapter==="scenarios"&&mobileProjection&&<VetoCopilotScenarioComparison context={context} projection={mobileProjection} ru={ru}/>}\n              {mobileDecisionVisible&&decisionChapter==="challenge"&&mobileProjection&&<VetoCopilotBlindSpots context={context} projection={mobileProjection} ru={ru}/>}\n              {mobileDecisionVisible&&decisionChapter==="evidence"&&mobileProjection&&<VetoCopilotResearchSession key={mobileOwnerEpoch} context={context} projection={mobileProjection} ru={ru} onMemory={()=>mobileOnMemory?.()}/>}\n              {mobileDecisionVisible&&decisionChapter==="evidence"&&mobileProjection&&replaying&&<VetoCopilotHistorical context={context} projection={mobileProjection} ru={ru}/> }');
writeFileSync(path,code);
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
writeFileSync(join(dir,'src/routes/mobile-portfolio-editor.tsx'),scenario);
console.log('MOBILE_PORTFOLIO_EDITOR: original component with app-local navigation');
