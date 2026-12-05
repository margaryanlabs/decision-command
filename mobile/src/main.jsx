import {readResearchDraft,updateResearchDraft,clearResearchDraft,recentResearchRooms} from "./research-drafts.mjs";
import React,{useCallback,useEffect,useLayoutEffect,useState,useRef,useMemo,lazy,Suspense} from "react";
import {currentChartReference,displayChartReference} from "./chart-reference-freshness.mjs";
import {createRoot} from "react-dom/client";
import {BrainCircuit,Globe2,ChartCandlestick,Activity,UserRound,History,Plus,Search,ArrowUpRight,PanelRight,Sun,Moon,WifiOff,LockKeyhole,Bookmark,Trash2,X} from "lucide-react";
import {tabs,initialWorkspace,selectTab,selectSecondary} from "./navigation.mjs";
import {enterResearchRoom,leaveResearchRoom} from "./room-navigation.mjs";
import {captureRoomReturn,restoreRoomReturn} from "./room-return.mjs";
import {ASSETS,INTERVALS,initialChat,editChat,setContext,saveDraft,newChat,openDraft,searchDrafts,deleteDraft,coreState} from "./chat-state.mjs";
import {useMobileIdentity,IdentityPanel} from "./identity-panel.jsx";
import {LiveDialogue} from "./live-dialogue.jsx";
import {aiAdmission,showCopilotContext} from "./ai-workspace-state.mjs";
import {ChartsWorkspace} from "./charts-workspace.jsx";
import {initialMarket,selectMarket,acceptSnapshot,clearSnapshots} from "./market-context.mjs";
import {CommandCenter} from "./command-center.jsx";
import {ActivityWorkspace} from "./activity-workspace.jsx";
import {useNativeLayout} from "./use-native-layout.jsx";
import {workspaceVisible,isEditableTarget} from "./native-layout.mjs";
import {internalBack,backKeyAllowed} from "./native-experience.mjs";
import "./native-experience.css";
import {VetoMark} from "./signature-core.jsx";
import {FirstExperience} from "./first-experience.jsx";
import {initialWelcome,finishWelcome} from "./first-experience.mjs";
import {readReturn,writeReturn,nextPublicReturn,startupTab,returnSummary} from "./return-experience.mjs";
import "./return-experience.css";
import {resetDevicePreferences} from "./account-privacy.mjs";
import {personalScope,preferenceView,applyPreference,activationStart,activationResult} from "./personal-experience.mjs";
import {VETO_BRAND} from "./mobile-brand.mjs";
import {createJourney,journeyPublic,journeyOwner,journeyObserved,journeyHistory,journeyView} from "./customer-journey.mjs";
import "./personal-experience.css";
import {PwaControls} from "./pwa-controls.jsx";
const ProductMarkets=lazy(()=>import("./product-markets.jsx").then(m=>({default:m.ProductMarkets})));
import {Settings2,Keyboard,ChevronLeft} from "lucide-react";
import {chartContext,sameChartContext} from "./copilot-context.mjs";
import {pointReference,pointDraft} from "./point-ask.mjs";
import {PointReferenceCard} from "./point-reference-card.jsx";
import {bindFollowDraft,admittedFollowDraft} from "./follow-draft.mjs";
import {createChartContextSession,mobileCopilotScope,localComparisonDraft} from "./mobile-copilot-session.mjs";
import {copilotReceipt,sessionDraft,visibleSessionDraft,extendedResearchDraft} from "./global-intelligence-bridge.mjs";
import {CopilotResearch} from "./copilot-research.jsx";
import {watchReceipt,appendActivity,observerStatus,researchReceipt} from "./session-activity.mjs";
import {observerReceipt,eyeReferenceReceipt,admitForegroundObserver} from "./observer-activity.mjs";
import {CopilotObserver} from "./copilot-observer.jsx";
import {workspaceScope,scopedValue,updateScoped} from "./workspace-continuity.mjs";
import {readVisualPreferences,writeVisualPreferences} from "./visual-preferences.mjs";
import {splitGeometry,focusWorkspace,copilotWorkspace,paneOrder,leftWorkspace,visiblePaneSide,observePaneWidth} from "./adaptive-workspace.mjs";
import {useNetworkStatus} from "./use-network-status.jsx";
import {copilotSheetActive} from "./copilot-sheet.mjs";
import {useCopilotSheetBounds,CopilotSheetBar} from "./copilot-sheet.jsx";
import "./design-tokens.css";
import "./styles.css";
import "./signature-theme.css";
import "./first-experience.css";
const ResearchWorkspace=lazy(()=>import("./research-workspace.jsx").then(m=>({default:m.ResearchWorkspace})));
const icons={ai:BrainCircuit,markets:Globe2,charts:ChartCandlestick,activity:Activity,you:UserRound};
const copy={
en:{ai:"AI",markets:"Markets",charts:"Charts",activity:"Activity",you:"You",preview:"Development preview",idle:"Intelligence not connected",offline:"Device offline",hero:"What are we researching?",intro:"Research markets with VETO. Mobile dialogue is not yet connected.",question:"Your research question",placeholder:"What would you like to investigate?",save:"Save draft",new:"New draft",history:"Draft history",search:"Search drafts",empty:"No saved drafts",unsent:"Not sent",remove:"Delete draft",close:"Close",context:"Research context",asset:"Asset",interval:"Timeframe",secondary:"Second workspace",none:"Single workspace",theme:"Theme",language:"Language",hold:"Integration pending",pending:"The existing VETO module will be connected after authorization and API acceptance.",local:"Drafts are cleared when the app closes. Do not enter sensitive information.",marketTitle:"Global intelligence",chartsTitle:"Market workspace",activityTitle:"Personal radar",youTitle:"Your command center",marketItems:["Market brief","Watchlist","Economic calendar"],chartsItems:["Chart engine","AutoCharts","Risk & decisions"],activityItems:["Watch conditions","Evidence changes","Risk notifications"],youItems:["VETO ID","Financial memory","Membership"],noData:"No connected data in this build"},
ru:{ai:"AI",markets:"Рынки",charts:"Графики",activity:"Активность",you:"Профиль",preview:"Версия разработки",idle:"Интеллект не подключён",offline:"Нет сети",hero:"Что исследуем сегодня?",intro:"Исследуйте рынки с VETO. Мобильный диалог пока не подключён.",question:"Вопрос для исследования",placeholder:"Что вы хотите исследовать?",save:"Сохранить",new:"Новый черновик",history:"Черновики",search:"Поиск черновиков",empty:"Нет сохранённых черновиков",unsent:"Не отправлен",remove:"Удалить черновик",close:"Закрыть",context:"Контекст исследования",asset:"Актив",interval:"Таймфрейм",secondary:"Второе пространство",none:"Одно пространство",theme:"Тема",language:"Язык",hold:"Интеграция ожидается",pending:"Существующий модуль VETO будет подключён после проверки авторизации и API.",local:"Черновики исчезнут после закрытия приложения. Не вводите конфиденциальные данные.",marketTitle:"Глобальный интеллект",chartsTitle:"Рыночное пространство",activityTitle:"Персональный радар",youTitle:"Личный штаб",marketItems:["Обзор рынка","Список наблюдения","Экономический календарь"],chartsItems:["Графический движок","AutoCharts","Риски и решения"],activityItems:["Условия наблюдения","Изменения доказательств","Уведомления о рисках"],youItems:["VETO ID","Финансовая память","Подписка"],noData:"Данные в этой сборке не подключены"}};
// Geometry reused from src/components/shared/logo.tsx at production 6c9e3d36, not a new mark.
function App(){
 useLayoutEffect(()=>{window.dispatchEvent(new Event("veto:app-ready"));document.getElementById("veto-launch")?.remove()},[]);
 const [returnPref,setReturnPref]=useState(()=>{try{return readReturn(window.localStorage)}catch{return readReturn(null)}});
 const [state,setState]=useState(()=>{let welcome;try{welcome=initialWelcome(window.localStorage)}catch{welcome="intelligence"}return {...initialWorkspace(),active:startupTab(returnPref,welcome)}}),[chatEntry,setChatEntry]=useState(null),[lang,setLang]=useState(()=>{try{return readVisualPreferences(window.localStorage).language}catch{return "en"}}),[split,setSplit]=useState(()=>{try{return readVisualPreferences(window.localStorage).split}catch{return 50}}),[light,setLight]=useState(()=>{try{return localStorage.getItem("veto-intelligence-appearance")==="light"}catch{return false}}),[history,setHistory]=useState(false),[query,setQuery]=useState(""),[settings,setSettings]=useState(false),[terminalMarket,setTerminalMarket]=useState(null),[chartEntry,setChartEntry]=useState(null),[seedEntry,setSeedEntry]=useState(null),[navigationNotice,setNavigationNotice]=useState(""),[roomStack,setRoomStack]=useState([]),[activityEntry,setActivityEntry]=useState(null);
 const [welcome,setWelcome]=useState(()=>{try{return initialWelcome(window.localStorage)}catch{return initialWelcome(null)}});
 const initialWelcomeState=useRef(welcome);
 const [journey,setJourney]=useState(()=>createJourney(import.meta.env.VITE_MOBILE_JOURNEY_DIAGNOSTICS_ENABLED==="true"));
 useEffect(()=>{setJourney(old=>journeyPublic(initialWelcomeState.current==="done"?journeyPublic(old,"returningWelcome"):old,"launch"));const installed=()=>setJourney(old=>journeyPublic(old,"browserInstallEvent"));window.addEventListener("appinstalled",installed);return()=>window.removeEventListener("appinstalled",installed)},[]);
 const [sheetSize,setSheetSize]=useState(null);
 const roomReturn=useRef(null);
 const [researchDraftEntry,setResearchDraftEntry]=useState(null);
 const [contextSession]=useState(createChartContextSession),[modeEntry,setModeEntry]=useState(null),[pinEntry,setPinEntry]=useState(null);
 const room=roomStack.at(-1)??null;
 const [marketsVisited,setMarketsVisited]=useState(false);
 const settingsDialog=useRef(null),identityDialog=useRef(null);
 const [identityOpen,setIdentityOpen]=useState(false);
 useEffect(()=>{const d=identityDialog.current;if(!d)return;if(identityOpen&&!d.open)d.showModal();else if(!identityOpen&&d.open)d.close()},[identityOpen]);
 useEffect(()=>{const d=settingsDialog.current;if(!d)return;if(settings&&!d.open)d.showModal();else if(!settings&&d.open)d.close()},[settings]);
 useEffect(()=>{try{writeVisualPreferences(window.localStorage,{language:lang,split})}catch{}},[lang,split]);
 const network=useNetworkStatus(),online=network!=="offline"&&network!=="unreachable";
 const identity=useMobileIdentity();
 const layout=useNativeLayout();
 const panesRef=useRef(null),[paneWidth,setPaneWidth]=useState(0);
 useEffect(()=>{
  const node=panesRef.current;if(!node)return;
  const measurement=observePaneWidth({
   read:()=>node.getBoundingClientRect().width,publish:setPaneWidth,
   requestFrame:callback=>window.requestAnimationFrame(callback),cancelFrame:id=>window.cancelAnimationFrame(id),
   subscribe:update=>{
    let observer=null;
    window.addEventListener("resize",update);window.addEventListener("orientationchange",update);
    document.addEventListener("visibilitychange",update);
    try{if(typeof ResizeObserver==="function"){observer=new ResizeObserver(update);observer.observe(node)}}catch{observer?.disconnect();observer=null}
    return()=>{observer?.disconnect();window.removeEventListener("resize",update);window.removeEventListener("orientationchange",update);document.removeEventListener("visibilitychange",update)};
   }
  });return()=>measurement.stop();
 },[]);
 const geometry=splitGeometry(paneWidth,split);
 const adaptiveLayout={...layout,dual:layout.dual&&geometry!==null};
 const splitActive=adaptiveLayout.dual&&!!state.secondary;
 const ratio=geometry?.ratio??50;
 const sheetActive=copilotSheetActive(sheetSize,adaptiveLayout.dual,state)&&!room;
 const sheetBounds=useCopilotSheetBounds(sheetActive,panesRef,sheetSize,layout.keyboard);
 const effectiveSheetSize=sheetBounds?.effective??sheetSize;
 const activeTab=sheetActive?"charts":state.active;
 const paneShown=tab=>sheetActive?tab==="charts"||tab==="ai":tab===state.active||(adaptiveLayout.dual&&tab===state.secondary);
 const visibleTab=tab=>welcome==="done"&&layout.visible&&paneShown(tab)&&!(sheetActive&&tab==="ai"&&effectiveSheetSize==="peek");
 const marketsActive=visibleTab("markets");
 useEffect(()=>{if(marketsActive)setMarketsVisited(true)},[marketsActive]);
 const [marketEntry,setMarketEntry]=useState(null);
 const admission=aiAdmission(import.meta.env.VITE_MOBILE_AI_ENABLED==="true",identity.status);
 const canUseAi=admission==="authorized";
 const [personalEntry,setPersonalEntry]=useState(null),[activation,setActivation]=useState(null);
 const ownerScope=personalScope(identity.sessionEpoch,identity.status.state==="verified"),ownerRef=useRef(ownerScope);
 ownerRef.current=ownerScope;
 const personal=preferenceView(personalEntry,ownerScope);
 useEffect(()=>{setJourney(old=>journeyOwner(old,ownerScope,identity.isCurrentSession()))},[ownerScope]);
 useEffect(()=>{if(ownerScope!==null&&activation?.scope===ownerScope&&activation.first&&identity.isCurrentSession())setJourney(old=>journeyObserved(old,ownerScope,activation.first))},[ownerScope,activation]);
 useEffect(()=>{setPersonalEntry(old=>preferenceView(old,ownerScope));setActivation(old=>ownerScope===null?null:old?.scope===ownerScope?old:activationStart(ownerScope,performance.now()))},[ownerScope]);
 function changePersonal(action,profile){if(!identity.isCurrentSession())return;setPersonalEntry(old=>applyPreference(old,ownerScope,ownerRef.current,action,profile))}

 const scopeKey=workspaceScope(identity.sessionEpoch,identity.status.state,canUseAi),scopeRef=useRef(scopeKey);
 scopeRef.current=scopeKey;
 const initialScopedMarket=()=>({...initialMarket(),snapshotEpoch:identity.sessionEpoch});
 const market=scopedValue(marketEntry,scopeKey,initialScopedMarket);
 function setMarket(update){setMarketEntry(old=>updateScoped(old,scopeKey,scopeRef.current,update,initialScopedMarket))}
 const chat=scopedValue(chatEntry,scopeKey,initialChat),sessionActivity=scopedValue(activityEntry,scopeKey,()=>[]);
 const researchDrafts=scopedValue(researchDraftEntry,scopeKey,()=>[]);
 const resumeSummary=returnSummary(sessionActivity,{verified:identity.status.state==="verified",authorized:canUseAi,current:identity.isCurrentSession(),scope:scopeKey,entryScope:activityEntry?.scope??scopeKey});
 function changeResearchDraft(room,patch){setResearchDraftEntry(old=>updateScoped(old,scopeKey,scopeRef.current,v=>updateResearchDraft(v,room,patch),()=>[]))}
 function resetResearchDraft(room){setResearchDraftEntry(old=>updateScoped(old,scopeKey,scopeRef.current,v=>clearResearchDraft(v,room),()=>[]))}
 const rawChartSelection=scopedValue(chartEntry,scopeKey,()=>null),copilotSeed=scopedValue(seedEntry,scopeKey,()=>null),contextMode=scopedValue(modeEntry,scopeKey,()=>"FOLLOW"),pinnedScope=scopedValue(pinEntry,scopeKey,()=>null);
 const [referenceClock,setReferenceClock]=useState(()=>Date.now());
 useEffect(()=>{if(!layout.visible||!rawChartSelection)return;setReferenceClock(Date.now());const timer=setInterval(()=>setReferenceClock(Date.now()),15000);return()=>clearInterval(timer)},[layout.visible,!!rawChartSelection]);
 const chartSelection=useMemo(()=>displayChartReference(rawChartSelection,Date.now()),[rawChartSelection,referenceClock,layout.visible]);
 const setChartSelection=update=>setChartEntry(old=>updateScoped(old,scopeKey,scopeRef.current,typeof update==="function"?update:()=>update,()=>null));
 const setCopilotSeed=update=>setSeedEntry(old=>updateScoped(old,scopeKey,scopeRef.current,typeof update==="function"?update:()=>update,()=>null));
 const setPinnedScope=value=>setPinEntry(old=>updateScoped(old,scopeKey,scopeRef.current,()=>value,()=>null));
 const setContextMode=value=>setModeEntry(old=>updateScoped(old,scopeKey,scopeRef.current,()=>value,()=>"FOLLOW"));
 function setChat(update){setChatEntry(old=>updateScoped(old,scopeKey,scopeRef.current,update,initialChat))}
 function setSessionActivity(update){setActivityEntry(old=>updateScoped(old,scopeKey,scopeRef.current,typeof update==="function"?update:()=>update,()=>[]))}
 useEffect(()=>{setResearchDraftEntry(old=>old?.scope===scopeKey?old:null);setChatEntry(old=>old?.scope===scopeKey?old:null);setActivityEntry(old=>old?.scope===scopeKey?old:null);setChartEntry(old=>old?.scope===scopeKey?old:null);setSeedEntry(old=>old?.scope===scopeKey?old:null);setPinEntry(old=>old?.scope===scopeKey?old:null);setModeEntry(old=>old?.scope===scopeKey?old:null);setHistory(false);setQuery("");roomReturn.current=null;setRoomStack([]);setTerminalMarket(null);setSheetSize(null);setState(v=>({...v,secondary:null,leftPane:v.active}));contextSession.setMode("FOLLOW");contextSession.setActive(null);contextSession.cancel()},[scopeKey,contextSession]);
 useEffect(()=>{setMarketEntry(old=>old?.scope===scopeKey?old:null)},[scopeKey]);
 function chooseMarketAsset(symbol){setMarket(v=>selectMarket(v,symbol))}
 function chooseAsset(symbol){chooseMarketAsset(symbol);setChat(v=>setContext(v,symbol.replace(/USDT$/,""),null))}
 function receiveSnapshot(symbol,reply,archived,reference=null){if(!canUseAi||!identity.isCurrentSession()||scopeRef.current!==scopeKey)return;
 setMarket(v=>identity.isCurrentSession()&&scopeRef.current===scopeKey?acceptSnapshot(v.snapshotEpoch===identity.sessionEpoch?v:{...clearSnapshots(v),snapshotEpoch:identity.sessionEpoch},symbol,reply,archived,reference):v);
 const event=researchReceipt(symbol,reply,reference,archived);if(event){setSessionActivity(old=>appendActivity(old,[event]));const now=performance.now();setActivation(old=>ownerRef.current===ownerScope&&identity.isCurrentSession()?activationResult(old,ownerScope,now,event,archived):old)}}
 const s=copy[lang], core=coreState(online?"online":"offline");
 useEffect(()=>{document.documentElement.lang=lang;document.documentElement.style.colorScheme=light?"light":"dark";document.documentElement.dataset.vetoAppearance=light?"light":"dark";document.querySelector('meta[name="theme-color"]')?.setAttribute("content",light?"#F5F5F6":"#0A0A0C");try{localStorage.setItem("veto-intelligence-appearance",light?"light":"dark")}catch{}},[lang,light]);
 useEffect(()=>{const sync=e=>setLight(e.detail==="light");window.addEventListener("veto:appearance-change",sync);return()=>window.removeEventListener("veto:appearance-change",sync)},[]);
 const receiveChartContext=useCallback(value=>{if(scopeRef.current!==scopeKey)return;const next=chartContext(value);setChartEntry(old=>updateScoped(old,scopeKey,scopeRef.current,previous=>sameChartContext(previous,next)?previous:next,()=>null))},[scopeKey]);
 const observerChartVisible=useRef(false);observerChartVisible.current=visibleTab("charts");
 const receiveWatchEvents=useCallback(rows=>{if(!admitForegroundObserver(rows,observerChartVisible.current,document.visibilityState==="visible")||scopeRef.current!==scopeKey)return;const now=Date.now();setActivityEntry(old=>updateScoped(old,scopeKey,scopeRef.current,v=>appendActivity(v,rows.map(w=>watchReceipt(w,now))),()=>[]))},[scopeKey]);
 const receiveObserverEvents=useCallback(rows=>{if(!admitForegroundObserver(rows,observerChartVisible.current,document.visibilityState==="visible")||scopeRef.current!==scopeKey)return;const now=Date.now();setActivityEntry(old=>updateScoped(old,scopeKey,scopeRef.current,v=>appendActivity(v,rows.map(w=>observerReceipt(w,now))),()=>[]))},[scopeKey]);
 const observer=observerStatus({online,visible:visibleTab("charts"),chartState:chartSelection?.state});
 function openCopilot(){roomReturn.current=null;setRoomStack([]);setSettings(false);setSheetSize("half");setState(v=>copilotWorkspace(v,true))}
 function openChartCopilot(reference){
  if(scopeRef.current!==scopeKey||!visibleTab("charts"))return;
  if(reference?.mode==="extended"){
   // Do not carry a previous PIN, chart evidence, or forced ticker into extended research.
   changeContextMode("INDEPENDENT");setChartSelection(null);setChat(v=>setContext(v,null,null));
   const draft=extendedResearchDraft(reference,lang==="ru");
   if(canUseAi&&identity.isCurrentSession()&&draft)prepareResearchDraft(draft);
  }
  openCopilot();
 }
 function closeCopilot(){setSheetSize(null);setState(v=>({...v,active:"charts",secondary:null,leftPane:"charts"}));requestAnimationFrame(()=>document.querySelector("[data-mobile-chart-ask=true]")?.focus({preventScroll:true}))}
 const activeScope=mobileCopilotScope(chartSelection);
 useEffect(()=>{contextSession.setActive(activeScope)},[contextSession,chartSelection]);
 function changeContextMode(mode){const current=mobileCopilotScope(currentChartReference(rawChartSelection));contextSession.setActive(current);if(mode==="PIN"&&!current)return;contextSession.setMode(mode);const snap=contextSession.snapshot();setContextMode(snap.mode);setPinnedScope(snap.mode==="PIN"?snap.scope:null);setCopilotSeed(null)}
 const currentScope=contextMode==="FOLLOW"?activeScope:contextMode==="PIN"?pinnedScope:null;
 const selectedPoint=contextMode==="FOLLOW"&&activeScope?pointReference(chartSelection):null;
 const admittedSeed=admittedFollowDraft(visibleSessionDraft(copilotSeed,identity.sessionEpoch),rawChartSelection,contextMode);
 useEffect(()=>{if(copilotSeed?.followBinding&&!admittedSeed)setCopilotSeed(old=>old?.id===copilotSeed.id?null:old)},[copilotSeed,admittedSeed,scopeKey]);
 const validateSeed=seed=>scopeRef.current===scopeKey&&visibleSessionDraft(seed,identity.sessionEpoch)===seed&&admittedFollowDraft(seed,rawChartSelection,contextMode)===seed;
 const contextReceipt=canUseAi&&market.snapshotEpoch===identity.sessionEpoch?copilotReceipt(currentScope,market):null;
 function prepareResearchDraft(draft,followChart=null,pointOnly=false){if(scopeRef.current!==scopeKey||canUseAi&&!identity.isCurrentSession())return false;const original=sessionDraft(draft,identity.sessionEpoch,crypto.randomUUID());const seed=followChart?bindFollowDraft(original,followChart,pointOnly):original;if(!seed)return false;if(!canUseAi){chooseAsset(seed.symbol);setChat(v=>editChat(setContext(newChat(v),seed.symbol.replace(/USDT$/,""),null),seed.question));}else setCopilotSeed(seed);return true;}
 function prepareCopilot(){const chart=contextMode==="FOLLOW"?currentChartReference(rawChartSelection):null;const reference=contextMode==="FOLLOW"?mobileCopilotScope(chart):contextMode==="PIN"?pinnedScope:null;prepareResearchDraft(localComparisonDraft(reference,lang==="ru"),chart);}
 function preparePointAsk(){const reference=currentChartReference(rawChartSelection),scope=mobileCopilotScope(reference);if(contextMode!=="FOLLOW"||!scope)return;const draft=pointDraft(reference,localComparisonDraft(scope,lang==="ru"),lang==="ru");if(!draft)return;if(prepareResearchDraft(draft,reference,true))openCopilot();}
 function prepareEyeResearch(draft){if(scopeRef.current!==scopeKey||canUseAi&&!identity.isCurrentSession())return;const event=eyeReferenceReceipt(draft);if(!event||!sessionDraft(draft,identity.sessionEpoch,"admission"))return;changeContextMode("INDEPENDENT");if(!prepareResearchDraft(draft))return;setSessionActivity(old=>appendActivity(old,[event]));choose("ai");}
 function terminalNavigate(path){if(path==="/decision-memory"){choose("you");requestAnimationFrame(()=>{const memory=document.getElementById("mobile-decision-memory");if(memory){memory.setAttribute("open","");memory.scrollIntoView({block:"nearest"})}});return}if(path==="/eye"||path==="/eye-lite"){openRoom("eye");return}if(path==="/markets"){choose("markets");return}if(path==="/invest"){openRoom("invest");return}if(path.startsWith("/portfolio")){openRoom("portfolio");return}if(path==="/veto-ai"||path==="/ai"){openCopilot();return}if(["/account","/login","/register","/auth"].includes(path)){choose("you");return}setNavigationNotice(lang==="ru"?"Этот раздел пока не подключён в приложении.":"This section is not yet connected inside the app.")}
 const copilotCard=showCopilotContext({paired:sheetActive||(!room&&splitActive&&paneShown("charts")&&paneShown("ai")),mode:contextMode,pinned:pinnedScope})&&<details className="copilot-context" aria-label="VETO CoPilot"><summary className="copilot-context-chip"><strong>{currentScope?`${currentScope.base}/${currentScope.quote} · ${currentScope.timeframe}`:"CoPilot"}</strong><small>{lang==="ru"?"Контекст графика":"Chart context"} · {contextMode==="PIN"?(lang==="ru"?"Закреплён":"Pinned"):contextMode==="INDEPENDENT"?(lang==="ru"?"Независимо":"Independent"):(lang==="ru"?"Следовать":"Follow")}</small></summary>
 <div className="copilot-mode-head"><strong>VETO CoPilot</strong><small>{lang==="ru"?"Контекст исследования":"Research context"}</small></div>
 <div className="copilot-modes" role="group" aria-label={lang==="ru"?"Режим контекста":"Context mode"}>{[["FOLLOW",lang==="ru"?"Следовать":"Follow"],["PIN",lang==="ru"?"Закрепить":"Pin"],["INDEPENDENT",lang==="ru"?"Независимо":"Independent"]].map(([mode,label])=><button key={mode} type="button" aria-pressed={contextMode===mode} disabled={mode==="PIN"&&!activeScope&&contextMode!=="PIN"} onClick={()=>changeContextMode(mode)}>{label}</button>)}</div>
 {currentScope?<><div><strong>{currentScope.base}/{currentScope.quote} · {currentScope.timeframe}</strong><small>Hyperliquid · PERP · {contextMode==="PIN"?(lang==="ru"?"Закреплённый снимок":"Pinned snapshot"):(lang==="ru"?"Последний проверенный контекст графика":"Last validated chart context")}</small><small>{lang==="ru"?"Срез":"Cutoff"} · {new Date(currentScope.anchor_close_ms).toISOString()}</small></div><p>{lang==="ru"?"AI исследует другой источник: Binance.US Spot 1h. Данные графика не передаются как доказательства.":"AI researches a different source: Binance.US Spot 1h. Chart data is not submitted as evidence."}</p>{contextReceipt&&<CopilotResearch scope={currentScope} mode={contextMode} market={market} reference={contextReceipt} epoch={identity.sessionEpoch} authorized={canUseAi&&identity.isCurrentSession()} ru={lang==="ru"}/>}<CopilotObserver rows={sessionActivity} scope={currentScope} status={observer} mode={contextMode} ru={lang==="ru"} onActivity={()=>choose("activity")}/>{selectedPoint&&<PointReferenceCard point={selectedPoint} ru={lang==="ru"} onAsk={preparePointAsk}/> }<button className="eye-watch" onClick={prepareCopilot}>{lang==="ru"?"Подготовить сравнительный вопрос":"Prepare comparison question"}</button></>:<p>{contextMode==="INDEPENDENT"?(lang==="ru"?"AI работает без контекста графика.":"AI works independently of the chart."):(lang==="ru"?"Нет подходящего подтверждённого контекста для сравнения.":"No eligible verified context for comparison.")}</p>}
 </details>;

 function choose(tab){roomReturn.current=null;setSheetSize(null);setRoomStack([]);setSettings(false);setState(v=>tab===v.secondary?focusWorkspace(v,tab):tab===v.active?v:{...selectTab(v,tab),leftPane:tab});document.querySelector(".app>main")?.scrollTo(0,0)}
 function saveReturnPreference(next){let storage;try{storage=window.localStorage}catch{}setReturnPref(writeReturn(storage,next))}
 function resetInterfacePreferences(){const next=resetDevicePreferences();setLang(next.language);setLight(next.light);setSplit(next.split);saveReturnPreference(next.returnPreference)}
 function choosePublicTab(tab){if(welcome==="done")saveReturnPreference(nextPublicReturn(returnPref,tab));choose(tab)}
 function finishFirstExperience(choice){let storage;try{storage=window.localStorage}catch{}const next=finishWelcome(storage,choice,identity.status.state);if(!next)return;choose(next.tab);setWelcome(next.stage);setJourney(old=>journeyPublic(old,"welcomeCompleted"));if(choice==="sign-in")setIdentityOpen(true)}
 function openRoom(kind,symbol){if(scopeRef.current!==scopeKey)return;const next=enterResearchRoom(roomStack,state,kind,symbol);if(!next)return;if(!roomStack.length)roomReturn.current=captureRoomReturn(state,sheetSize,scopeKey);setSheetSize(null);setSettings(false);setState(v=>selectSecondary(selectTab(v,next.tab),null));setRoomStack(next.rooms);document.querySelector(".app>main")?.scrollTo(0,0)}
 function closeRoom(){if(scopeRef.current!==scopeKey)return;const back=leaveResearchRoom(roomStack);if(!back)return;const restored=back.rooms.length?null:restoreRoomReturn(roomReturn.current,scopeKey,back.tab);if(!back.rooms.length)roomReturn.current=null;setState(v=>restored?{...v,...restored.layout}:{...selectSecondary(selectTab(v,back.tab),null),leftPane:back.tab});setSheetSize(restored?.sheet??null);setRoomStack(back.rooms);document.querySelector(".app>main")?.scrollTo(0,0)}
 function focusPane(tab){if(!room&&splitActive)setState(v=>focusWorkspace(v,tab))}
 function backAction(){return internalBack({modalOpen:!!document.querySelector("dialog[open], [role=dialog][aria-modal=true]"),keyboard:layout.keyboard,editable:isEditableTarget(document.activeElement),room:!!room,sheet:sheetActive,dual:splitActive,active:state.active,secondary:state.secondary})}
 function performBack(action){
  if(action==="dismiss-keyboard"){const target=document.activeElement;if(!isEditableTarget(target))return false;target.blur()}
  else if(action==="close-room")closeRoom();
  else if(action==="close-copilot")closeCopilot();
  else if(action==="close-secondary"){setSheetSize(null);setState(v=>({...v,secondary:null,leftPane:v.active}))}
  else return false;
  return true;
 }
 useEffect(()=>{if(welcome!=="done"||!layout.visible)return;function handle(e){if(!backKeyAllowed(e))return;const action=backAction();if(action&&performBack(action))e.preventDefault()}window.addEventListener("keydown",handle);return()=>window.removeEventListener("keydown",handle)},[welcome,layout.visible,layout.keyboard,roomStack,sheetActive,splitActive,state.active,state.secondary,scopeKey]);
 const headerBack=welcome==="done"&&(layout.keyboard?"dismiss-keyboard":room?"close-room":sheetActive?"close-copilot":null);
 function create(){setChat(newChat);setHistory(false)}
 function pane(tab){
  if(tab==="ai")return <section key={tab} className="workspace ai-workspace" aria-label={s.ai} data-ai-workspace="true"><LiveDialogue key={scopeKey} onValidatedHistory={()=>{if(ownerRef.current===ownerScope&&identity.isCurrentSession())setJourney(old=>journeyHistory(old,ownerScope,true,true))}} returnSummary={resumeSummary} onReturnActivity={()=>choose("activity")} preferences={personal?.profile??null} admission={admission} active={visibleTab("ai")} identity={identity} online={online} ru={lang==="ru"} asset={market.symbol} requestedAsset={chat.asset?chat.asset+"USDT":null} onClearAsset={()=>setChat(v=>setContext(v,null,null))} onResetContext={()=>{setCopilotSeed(null);setPinnedScope(null);setContextMode("FOLLOW");contextSession.setMode("FOLLOW");contextSession.cancel()}} onAsset={chooseAsset} onResultAsset={chooseMarketAsset} onSnapshot={receiveSnapshot} onOpenResearch={openRoom} contextCard={copilotCard} seed={admittedSeed} validateSeed={validateSeed} onSeedApplied={id=>setCopilotSeed(old=>old?.id===id?null:old)} onIdentity={()=>setIdentityOpen(true)} localTools={!canUseAi&&<section className="local-draft-tools" aria-label={lang==="ru"?"Локальные черновики":"Local drafts"}><p className="privacy-note">{lang==="ru"?"Локальные черновики · не отправляются AI":"Local drafts · not sent to AI"}</p><div className="local-draft-actions"><button type="button" onClick={()=>setHistory(v=>!v)}>{s.history}</button><button type="button" onClick={create}>{s.new}</button></div>{history?<div className="history"><div className="history-head"><h1>{s.history}</h1><button className="icon-button" aria-label={s.close} onClick={()=>setHistory(false)}><X size={20}/></button></div><label className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={s.search} aria-label={s.search}/></label>{searchDrafts(chat,query).length===0?<p>{s.empty}</p>:searchDrafts(chat,query).map(d=><div className="draft-row" key={d.id}><button className="draft-open" onClick={()=>{setChat(v=>openDraft(v,d.id));if(d.asset)setMarket(v=>selectMarket(v,d.asset+"USDT"));setHistory(false)}}><strong>{d.text}</strong><small>{[d.asset,d.interval,s.unsent].filter(Boolean).join(" · ")}</small></button><button className="icon-button" aria-label={s.remove} onClick={()=>setChat(v=>deleteDraft(v,d.id))}><Trash2 size={18}/></button></div>)}</div>:<><form className="composer" onSubmit={e=>{e.preventDefault();const id=crypto.randomUUID();setChat(v=>saveDraft(v,id,Date.now()))}}><details className="optional-draft-context"><summary>{[chat.asset,chat.interval].filter(Boolean).join(" · ")||(lang==="ru"?"Контекст (необязательно)":"Context (optional)")}</summary><div className="context" aria-label={s.context}><label>{s.asset}<select value={chat.asset??""} onChange={e=>e.target.value?chooseAsset(e.target.value+"USDT"):setChat(v=>setContext(v,null,v.interval))}><option value="">{lang==="ru"?"Не выбран":"None"}</option>{ASSETS.map(a=><option key={a}>{a}</option>)}</select></label><label>{s.interval}<select value={chat.interval??""} onChange={e=>setChat(v=>setContext(v,v.asset,e.target.value||null))}><option value="">{lang==="ru"?"Не выбран":"None"}</option>{INTERVALS.map(a=><option key={a}>{a}</option>)}</select></label></div></details><label className="question">{s.question}<textarea value={chat.text} onChange={e=>setChat(v=>editChat(v,e.target.value))} maxLength={4000} placeholder={s.placeholder}/></label><div className="composer-foot"><small>{chat.text.length}/4000</small><button type="submit" className="primary" disabled={!chat.text.trim()}><Bookmark size={16}/>{s.save}</button></div></form><p className="privacy-note">{s.local}</p></>}</section>}/></section>;
  if(room&&tab===state.active)return <Suspense fallback={<section className="workspace" role="status">{lang==="ru"?"Загрузка исследования…":"Loading research…"}</section>}><ResearchWorkspace key={scopeKey+":"+room.kind+":"+(room.symbol??"")} room={room} draft={readResearchDraft(researchDrafts,room)} onDraftChange={patch=>changeResearchDraft(room,patch)} onClearDraft={()=>resetResearchDraft(room)} ru={lang==="ru"} active={visibleTab(tab)} onBack={closeRoom} onOpen={openRoom} onAsset={chooseAsset} onAi={()=>{changeContextMode("INDEPENDENT");choose("ai")}} onResearch={prepareEyeResearch} onCharts={symbol=>{setChartSelection(null);setTerminalMarket({coin:symbol});choose("charts")}}/></Suspense>;
  if(tab==="activity")return <ActivityWorkspace identity={identity} ru={lang==="ru"} active={visibleTab("activity")} sessionActivity={sessionActivity} observer={observer} onClear={()=>setSessionActivity([])} onChart={()=>choose("charts")} onChartTarget={target=>{if(scopeRef.current!==scopeKey||!["BTC","ETH","SOL"].includes(target?.coin))return;setChartSelection(null);setTerminalMarket({coin:target.coin});choose("charts")}} onResearch={symbol=>{chooseAsset(symbol);choose("ai")}} onMemory={()=>{choose("you");requestAnimationFrame(()=>{const d=document.getElementById("mobile-decision-memory");if(d){d.open=true;d.scrollIntoView({block:"nearest"})}})}}/>;
  if(tab==="you")return <CommandCenter onIdentity={()=>setIdentityOpen(true)} identity={identity} journeyDiagnostics={journeyView(journey,ownerScope,identity.isCurrentSession())} devicePreferences={{language:lang,split,light,returnPreference:returnPref}} onResetDevice={resetInterfacePreferences} personalScope={ownerScope} preferences={personal} onPreferences={changePersonal} firstValue={activation?.scope===ownerScope?activation?.first:null} researchCount={sessionActivity.filter(x=>x.kind==="research").length} recentRooms={recentResearchRooms(researchDrafts,scopeKey,researchDraftEntry?.scope,identity.status.state!=="verified"||identity.isCurrentSession())} reviewMarket={canUseAi&&market.snapshotEpoch===identity.sessionEpoch?market:null} onReviewAi={symbol=>{chooseAsset(symbol);choose("ai")}} ru={lang==="ru"} onAi={()=>choose("ai")} onCharts={()=>choose("charts")} onMarkets={()=>choose("markets")} onOpenRoom={openRoom} onActivity={()=>choose("activity")} active={visibleTab("you")}/>;
  if(tab==="markets")return marketsActive||marketsVisited?<Suspense fallback={<section className="workspace" role="status">{lang==="ru"?"Загрузка рынков…":"Loading markets…"}</section>}><ProductMarkets key={scopeKey} ru={lang==="ru"} active={marketsActive} onOpenRoom={openRoom} onOpenChart={m=>{setChartSelection(null);setTerminalMarket(m);choose("charts")}}/></Suspense>:null;
  if(tab==="charts")return <ChartsWorkspace key={scopeKey} ownerEpoch={identity.sessionEpoch} market={canUseAi&&market.snapshotEpoch===identity.sessionEpoch?market:clearSnapshots(market)} onAsset={chooseMarketAsset} onAsk={symbol=>{chooseAsset(symbol);openCopilot()}} ru={lang==="ru"} terminalMarket={terminalMarket} active={visibleTab("charts")} light={light} onContext={receiveChartContext} onNavigate={terminalNavigate} chartSelection={chartSelection} onCopilot={openChartCopilot} selectedPoint={selectedPoint} onPointAsk={preparePointAsk} onWatchEvents={receiveWatchEvents} onObserverEvents={receiveObserverEvents}/>;
  const Icon=icons[tab],prefix=tab==="markets"?"market":tab;
  return <section key={tab} className="workspace module" aria-label={s[tab]}><div className="workspace-bar"><span className="eyebrow">{s[tab]}</span><Icon size={20}/></div><h1>{s[prefix+"Title"]}</h1><p>{s.pending}</p>{tab==="you"&&<IdentityPanel identity={identity} ru={lang==="ru"}/>}<div className="module-list">{s[prefix+"Items"].map(item=><div className="module-row" key={item}><div><strong>{item}</strong><small>{s.hold}</small></div><LockKeyhole size={16}/></div>)}</div><p className="privacy-note">{s.noData}</p></section>
 }
 return <div className={"app"+(light?" light":"")} data-platform={layout.platform} data-keyboard={layout.keyboard} data-visible={layout.visible} style={{"--visual-height":layout.keyboard?layout.visualHeight+"px":"100dvh"}} data-dual={adaptiveLayout.dual}><header><div className="brand">{headerBack&&<button type="button" className="icon-button native-back" data-header-action="back" onPointerDown={e=>{if(headerBack==="dismiss-keyboard"&&e.isPrimary&&e.button===0)e.preventDefault()}} aria-label={headerBack==="dismiss-keyboard"?(lang==="ru"?"Скрыть клавиатуру":"Dismiss keyboard"):(lang==="ru"?"Назад":"Back")} onClick={()=>performBack(headerBack)}>{headerBack==="dismiss-keyboard"?<Keyboard size={20}/>:<ChevronLeft size={20}/>}</button>}<VetoMark/><div><strong>{VETO_BRAND.short}</strong><span>{VETO_BRAND.wordmark}</span></div></div><div className="controls"><button className="icon-button language" data-header-action="language" aria-label={s.language} onClick={()=>setLang(v=>v==="en"?"ru":"en")}>{lang.toUpperCase()}</button><button className="icon-button" data-header-action="theme" aria-label={s.theme} aria-pressed={light} onClick={()=>setLight(v=>!v)}>{light?<Sun size={20}/>:<Moon size={20}/>}</button><button className="icon-button" data-header-action="settings" aria-label={lang==="ru"?"Настройки":"Settings"} aria-expanded={settings} onClick={()=>setSettings(v=>!v)}><Settings2 size={20}/></button></div></header>{!online&&<div className="network-status" role="status">{network==="offline"?(lang==="ru"?"Нет сети · финансовые источники могут быть недоступны":"Offline · financial sources may be unavailable"):(lang==="ru"?"Сервер Preview недоступен · локальная оболочка":"Preview server unreachable · local shell")}</div>}<main>{navigationNotice&&<div className="navigation-notice" role="status">{navigationNotice}<button className="icon-button" aria-label={s.close} onClick={()=>setNavigationNotice("")}><X size={16}/></button></div>}<dialog ref={settingsDialog} className="app-settings" aria-labelledby="mobile-settings-title" onCancel={()=>setSettings(false)} onClose={()=>setSettings(false)}><div className="settings-title"><div><strong id="mobile-settings-title">{lang==="ru"?"Настройки":"Settings"}</strong><small>{s.preview}</small></div><button autoFocus className="icon-button" aria-label={s.close} onClick={()=>setSettings(false)}><X size={20}/></button></div><PwaControls ru={lang==="ru"}/><label className="return-preference"><input type="checkbox" checked={returnPref.resume} onChange={e=>saveReturnPreference({resume:e.target.checked,tab:"ai"})}/><span>{lang==="ru"?"Восстанавливать последний публичный раздел":"Resume last public workspace"}<small className="privacy-note">{lang==="ru"?"Только AI, Рынки или Графики. Без личных данных.":"AI, Markets or Charts only. No personal data."}</small></span></label><label className="dual"><PanelRight size={18}/><span>{s.secondary}{!adaptiveLayout.dual&&<small>{lang==="ru"?"Откроется на широком экране":"Opens on a wider screen"}</small>}</span><select aria-label={s.secondary} disabled={!!room} value={state.secondary??""} onChange={e=>{setSheetSize(null);setState(v=>{const next=selectSecondary(v,e.target.value||null);return {...next,leftPane:next.secondary?leftWorkspace(next):next.active}})}}><option value="">{s.none}</option>{tabs.filter(t=>t!==state.active).map(t=><option key={t} value={t}>{s[t]}</option>)}</select></label>{splitActive&&<label className="split-setting">{lang==="ru"?"Ширина левой панели":"Left workspace width"} <output>{ratio}%</output><input type="range" min="35" max="65" value={split} onChange={e=>setSplit(Number(e.target.value))}/></label>}</dialog><div ref={panesRef} className={"panes"+(splitActive?" split":"")} style={splitActive?{"--left-pane-width":geometry.left+"px","--right-pane-width":geometry.right+"px"}:undefined}>{tabs.map(tab=><div key={tab} className="pane-slot" onFocusCapture={()=>focusPane(tab)} onPointerDownCapture={()=>focusPane(tab)} hidden={!paneShown(tab)} data-secondary={tab===state.secondary&&!sheetActive} data-workspace={tab} data-pane-side={visiblePaneSide(state,tab,splitActive)} data-copilot-sheet={sheetActive&&tab==="ai"?effectiveSheetSize:undefined} data-sheet-ready={sheetActive&&tab==="ai"?!!sheetBounds:undefined} role={sheetActive&&tab==="ai"?"region":undefined} aria-label={sheetActive&&tab==="ai"?"VETO CoPilot":undefined} style={{order:paneOrder(state,tab,splitActive),...(sheetActive&&tab==="ai"&&sheetBounds?{"--sheet-left":sheetBounds.left+"px","--sheet-right":sheetBounds.right+"px","--sheet-bottom":sheetBounds.bottom+"px","--sheet-height":sheetBounds.height+"px"}:{})}}>{sheetActive&&tab==="ai"&&<CopilotSheetBar ru={lang==="ru"} size={sheetSize} effectiveSize={effectiveSheetSize} onSize={setSheetSize} onClose={closeCopilot}/>}{pane(tab)}</div>)}</div></main><nav aria-label="VETO"><div>{tabs.map(t=>{const Icon=icons[t];return <button key={t} aria-current={activeTab===t?"page":undefined} onClick={()=>choosePublicTab(t)}><Icon size={21}/><span>{s[t]}</span></button>})}</div></nav><dialog ref={identityDialog} id="mobile-identity-dialog" className="mobile-identity-dialog" aria-label={lang==="ru"?"Доступ к VETO ID":"VETO ID access"} onCancel={()=>setIdentityOpen(false)} onClose={()=>setIdentityOpen(false)}><div className="identity-dialog-layout"><div className="identity-dialog-top"><VetoMark/><span>VETO ID</span><button type="button" autoFocus className="icon-button" aria-label={s.close} onClick={()=>setIdentityOpen(false)}><X size={22}/></button></div><IdentityPanel identity={identity} ru={lang==="ru"}/>{identity.status.state==="verified"&&<button className="primary" type="button" onClick={()=>{setIdentityOpen(false);choose("ai")}}>{lang==="ru"?"Перейти к VETO AI":"Continue to VETO AI"}</button>}<button type="button" className="identity-guest" onClick={()=>setIdentityOpen(false)}>{lang==="ru"?"Вернуться в приложение":"Return to workspace"}</button></div></dialog>{welcome!=="done"&&<FirstExperience stage={welcome} onStage={setWelcome} onFinish={finishFirstExperience} lang={lang} onLanguage={()=>setLang(v=>v==="en"?"ru":"en")} light={light} onTheme={()=>setLight(v=>!v)} identityState={identity.status.state}/>}</div>
}
createRoot(document.getElementById("root")).render(<App/>);
