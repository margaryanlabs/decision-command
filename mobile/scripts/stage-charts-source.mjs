// Reuse the exact reviewed chart source from the same repository, not a second engine.
import {execFileSync} from 'node:child_process';
import {mkdirSync,rmSync,readFileSync,writeFileSync,cpSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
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
const path=join(dir,'src/components/charts/veto-charts-experience.tsx');
let code=readFileSync(path,'utf8');
function replace(from,to){if(code.split(from).length!==2)throw Error('CHART_ADAPTER_SOURCE_DRIFT_OR_AMBIGUITY: '+from.slice(0,100));code=code.replace(from,to)}
replace('export function VetoChartsExperience() {','export function VetoChartsExperience({mobileEmbedded=false,mobileMarket=null,mobileTheme,mobileContext,mobileWatchEvents,mobileActive=true}:{mobileEmbedded?:boolean;mobileMarket?:string|null;mobileTheme?:"dark"|"light";mobileContext?:(value:unknown)=>void;mobileWatchEvents?:(value:ScenarioWatch[])=>void;mobileActive?:boolean}={}) {');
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
writeFileSync(path,code);
console.log('MOBILE_CHART_SOURCE',sha,pinnedTree,'existing full React component, restricted preview adapter');

// Expose the existing self-contained portfolio scenario editor, not its route shell.
const scenarioPath=join(dir,'src/routes/_shell.portfolio-scenarios.tsx');
const scenario=readFileSync(scenarioPath,'utf8');
const anchor='function ScenarioEditor({ symbol }:';
if(scenario.split(anchor).length!==2)throw Error('PORTFOLIO_ADAPTER_SOURCE_DRIFT');
writeFileSync(scenarioPath,scenario.replace(anchor,'export '+anchor));
