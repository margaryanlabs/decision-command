import { EvidenceQuestions } from "./veto-terminal-insights";
import { MarketTrace } from "./veto-terminal-insights";
import { Maximize2 as Enlarge, Minimize2 as Shrink } from "lucide-react";
import {ActionReceipts,type ChartControl} from "./veto-chart-control";
import {MIN_CHART_STRUCTURE_BARS,type RangeReport} from "@/domain/veto-copilot-selected-range";
import {VetoExactCandleEvidence} from "./veto-exact-candle-evidence";
import {isKeyLevelsQuestion,buildKeyLevelsPlan,type KeyLevelsPlan} from "@/domain/veto-copilot-key-levels";
import type {ChartCandleSource} from "@/domain/chart-intelligence";
import {pinnedArchiveKey,readPinnedArchive,writePinnedArchive} from "@/domain/veto-pinned-hypothesis-archive";
import {chartAiAssetHref,decisionAiNavigationAvailable} from "@/domain/veto-pcc-ai-handoff";
import {chartsProductSite} from "@/lib/veto-charts-public-seo";
import {takeArchiveRequest} from "@/domain/veto-archive-request-scope.mjs";
import {nextEvidenceReveal,type EvidenceTurnPhase} from "@/domain/veto-evidence-reveal.mjs";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {createPortal} from "react-dom";
import {
  Activity,
  ArrowUpRight,
  BookmarkPlus,
  GitBranch,
  Info,
  Layers3,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  MessageSquare,
  X,
} from "lucide-react";
import {
  askChartEvidence,
  pinChartLevel, pinnedLevelScope, selectedLevelQuestion, isSelectedLevelBreakoutQuestion, reviewPinnedChartLevel, capturePinnedEvidence, comparePinnedEvidence, type PinnedEvidenceReceipt, type PinnedEvidenceChange, type PinnedChartLevel,
  describeChartObject,
  type EvidenceReply,
} from "@/domain/chart-analyst-tools";
import {
  chartContextKeys,
  chartObjectLabel,
  type ChartContext,
  type ChartIntelligenceObject,
  type ChartUIAction,
} from "@/domain/chart-intelligence";
import type { ChartScenario } from "@/domain/chart-scenarios";
import type { CopilotProjection } from "@/domain/veto-copilot-chart-context.mjs";
import {sentinelPreviewEnabled} from "@/domain/veto-sentinel-preview.mjs";
const VetoSentinelResearchPanel = lazy(() => import("./veto-sentinel-research-panel").then(m => ({default:m.VetoSentinelResearchPanel})));
import {answerIntelligenceFusion,isFusionQuestion} from "@/domain/veto-copilot-eye-context.mjs";
const VetoCopilotModes = lazy(() => import("./veto-copilot-modes").then(m => ({default:m.VetoCopilotModes})));
const VetoCopilotObserver = lazy(() => import("./veto-copilot-observer").then(m => ({default:m.VetoCopilotObserver})));
const VetoCopilotWatchIntent = lazy(() => import("./veto-copilot-watch-intent").then(m => ({default:m.VetoCopilotWatchIntent})));
import type {NativeDrawingProposal} from "@/domain/veto-copilot-drawing.mjs";
const CopilotCouncilArchive = lazy(() => import("@/components/ai/veto-synapse").then(m => ({default:m.CopilotCouncilArchive})));
const VetoCopilotHistorical = lazy(() => import("./veto-copilot-historical").then(m => ({default:m.VetoCopilotHistorical})));
const VetoCopilotEyeContext = lazy(() => import("./veto-copilot-eye-context").then(m => ({default:m.VetoCopilotEyeContext})));
const VetoCopilotResearchSession = lazy(() => import("./veto-copilot-research-session").then(m => ({default:m.VetoCopilotResearchSession})));
const VetoCopilotScenarioComparison = lazy(() => import("./veto-copilot-scenario-comparison").then(m => ({default:m.VetoCopilotScenarioComparison})));
const VetoCopilotBlindSpots = lazy(() => import("./veto-copilot-blind-spots").then(m => ({default:m.VetoCopilotBlindSpots})));
const VetoCopilotDrawing = lazy(() => import("./veto-copilot-drawing").then(m => ({default:m.VetoCopilotDrawing})));
const VetoCopilotAction = lazy(() => import("./veto-copilot-action").then(m => ({default:m.VetoCopilotAction})));
import type { VetoNowSnapshot } from "@/domain/veto-charts-now";
import { initialMobileChartSheetStop } from "@/domain/veto-charts-v64-mobile-flow";
import { evaluateVetoChartObjectReview, chartObjectReviewStatusLabel } from "@/domain/veto-charts-object-review";
import { VetoChartsTradeGuide } from "./veto-charts-trade-guide";
import { explainV95ChartObject } from "@/domain/veto-charts-v95-rationale";
import type { ScenarioWatch } from "@/domain/veto-charts-scenario-watch";
import { buildChartEventStudy } from "@/domain/chart-event-study";
import { guardReplayRecordedHistory, isRecordedChartHistoryQuestion, isHistoricalAskSeedCurrent } from "@/domain/chart-replay-history-guard";
import {reviewProspectiveDecisionMemory} from "@/domain/veto-decision-memory-review";
import {
  isChartMemoryArchive,
  MAX_CHART_MEMORY_OBSERVATIONS,
  type ChartMemoryObservation,
} from "@/domain/chart-memory";
// Research-only panels are split into separate production chunks. The local
// Scenario Watch is deliberately NOT lazy: its existing timer and pending
// confirmed-bar checks must remain mounted while this page is open.
const VetoChartsMarketRadar = lazy(() =>
  import("./veto-charts-market-radar").then(m => ({default: m.VetoChartsMarketRadar})));
const VetoChartsDecisionDelta = lazy(() =>
  import("./veto-charts-decision-delta").then(m => ({default: m.VetoChartsDecisionDelta})));
const VetoChartsValidationPanel = lazy(() =>
  import("./veto-charts-v113-validation-panel").then(m => ({default:m.VetoChartsValidationPanel})));
const VetoChartsV121EvidenceBridge = lazy(() =>
  import("./veto-charts-v121-evidence-bridge").then(m => ({default:m.VetoChartsV121EvidenceBridge})));
import { VetoChartsScenarioWatch, type WatchPrefill } from "./veto-charts-scenario-watch";
import { VetoChartsScenarioLab } from "./veto-charts-scenario-lab";
const VetoChartsProspectiveMemory = lazy(() =>
  import("./veto-charts-prospective-memory").then(m => ({default: m.VetoChartsProspectiveMemory})));
// Supabase Auth is deliberately not eagerly imported by the chart.
// Only a user asking about authenticated *recorded* history needs it;
// ordinary Ask VETO answers remain fully local and source-backed.
import type { AutoChartLevel } from "@/domain/auto-chart-analysis";
import { resolveChartScenarioWatchPrefill, canEvaluateLocalChartWatch } from "@/domain/veto-charts-watch-center";
import "./veto-charts-intelligence-panel.css";
import "./veto-intelligence-signature.css";
import "./veto-charts-final-evidence-default.css";

export type ContextTab = "overview" | "structure" | "context" | "scenarios" | "evidence" | "ask";
export type ChartSpace = "charts" | "radar" | "memory" | "research";
const fmt = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: n < 10 ? 4 : 2 }).format(n);
const date = (n: number, ru: boolean) =>
  new Date(n).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " UTC";
const MEMORY_KEY = "veto-charts-local-observations-v1";
export function VetoChartsContextPanel({
  context,
  control,keyLevelsScope,keyLevelsSource,onApplyKeyLevels,
  rangeRequested=false,rangeReport,rangeSource,onClearRange,onNavigateRangeEvidence,
  copilotProjection,
  copilotStrategyReview=false,
  sentinelMode="Clean",
  copilotPointNonce=0,
  copilotOwnerKey="guest",
  tradeNow,
  historicalAskSeed,
  tab,
  space,
  setTab,
  ru,
  onSelect,
  onAction,
  onCopilotDrawing,
  onNavigateSymbol,
  onSelectLevel,
  onClose,
  open,
  onSpace,
  onAskObject,
  onScenario,
  onWatchEvents,
  watchFocusNonce,
  watchFollowRequest,
  onFullscreen,
  fullscreen,
  onCopyEvidence,
  onExportEvidence,
  recoveryLayout=false,decisionTarget=null,decisionVisible=false,onContextTarget,onMtfTarget,
}: {
  recoveryLayout?:boolean;
  decisionTarget?:HTMLDivElement|null;
  decisionVisible?:boolean;
  onContextTarget?:(node:HTMLDivElement|null)=>void;
  onMtfTarget?:(node:HTMLDivElement|null)=>void;
  context: ChartContext;
  rangeRequested?:boolean;
  rangeReport?:RangeReport|null;
  rangeSource?:ChartCandleSource;
  onClearRange?:()=>void;
  onNavigateRangeEvidence?:(scope:string,bar:import("@/domain/veto-exact-candle-evidence").ExactCandleEvidence)=>boolean;
  control?:ChartControl|undefined;
  keyLevelsScope?:string|null;
  keyLevelsSource?:ChartCandleSource;
  onApplyKeyLevels?:(proposal:KeyLevelsPlan)=>boolean;
  copilotProjection?: CopilotProjection;
  copilotStrategyReview?:boolean;
  sentinelMode?:"Clean"|"Smart"|"Pro";
  copilotPointNonce?: number;
  copilotOwnerKey?:string;
  tradeNow: VetoNowSnapshot;
  historicalAskSeed: {nonce:number;question:string;sliceKey:string} | null;
  tab: ContextTab;
  space: ChartSpace;
  setTab: (tab: ContextTab) => void;
  ru: boolean;
  onSelect: (id: string) => void;
  onAction: (action: ChartUIAction) => void;
  onCopilotDrawing?: (proposal:NativeDrawingProposal)=>boolean;
  onNavigateSymbol: (symbol: string) => void;
  onSelectLevel: (level: AutoChartLevel | null) => void;
  onClose: () => void;
  open: boolean;
  onSpace: (space: ChartSpace) => void;
  onAskObject: () => void;
  onScenario: (scenario: ChartScenario) => void;
  onWatchEvents: (confirmed: ScenarioWatch[]) => void;
  watchFocusNonce: number;
  watchFollowRequest: { nonce: number; scenario: ChartScenario } | null;
  onFullscreen: () => void;
  fullscreen: boolean;
  onCopyEvidence?: () => void;
  onExportEvidence?: () => void;
}) {
  const selected = context.objects.find((o) => o.id === context.selectedObjectId);
  const v95Rationale = explainV95ChartObject(selected, {
    asOf: context.asOf, status: context.result.status,
    symbol: context.symbol, interval: context.interval,
  }, ru);
  // The object review clock affects labels only, never candle admission,
  // trading or Time Machine. It ticks only while inspecting Evidence.
  const copilotModesDetails=useRef<HTMLDetailsElement|null>(null);
  const copilotPointReady=copilotProjection?.status==="READY_LOCAL"&&copilotProjection.focus?.kind==="CANDLE";
  // An explicit Point & Ask selection must reveal its evidence, not leave it
  // inside a collapsed group. Ordinary Ask stays collapsible.
  useEffect(()=>{
    if(open&&space==="charts"&&tab==="ask"&&copilotPointNonce>0&&copilotPointReady&&copilotModesDetails.current)
      copilotModesDetails.current.open=true;
  },[open,space,tab,copilotPointNonce,copilotPointReady,copilotOwnerKey]);
  const [reviewClock, setReviewClock] = useState(0);
  useEffect(() => {
    if (!open || space !== "charts" || context.replaying) return;
    const tick = () => { if (document.visibilityState === "visible") setReviewClock(Date.now()); };
    tick();
    const timer = window.setInterval(tick, 30_000);
    // Resume the review clock immediately when a suspended Android tab
    // becomes visible; no background data fetch or price inference.
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [open, space, context.replaying]);
  const eventStudy = useMemo(() =>
    selected && context.result.status === "READY"
      ? buildChartEventStudy(selected, context.result.rows)
      : null, [selected,context.result.status,context.result.rows]);
  const reviewForObject = (object: ChartIntelligenceObject) =>
    evaluateVetoChartObjectReview({
      interval: context.interval,
      objectAsOf: object.asOf,
      sliceAsOf: context.asOf,
      confirmedAt: object.confirmedAt,
      lastCloseTime: context.result.lastCloseTime,
      sourceStatus: context.result.status,
      replaying: context.replaying,
      nowMs: reviewClock,
    });
  const objectReview = selected ? reviewForObject(selected) : null;
  const displayObjectState = (object: ChartIntelligenceObject) =>
    chartObjectReviewStatusLabel(object.state, reviewForObject(object).state, ru);
  const [input, setInput] = useState("");
  const [pinnedContext,pinContextView]=useState<{owner:string;chart:ChartContext;source:string}|null>(null);
  const pinnedSnapshot=pinnedContext?.owner===copilotOwnerKey&&!context.replaying?pinnedContext:null;
  useLayoutEffect(()=>{if(context.replaying||pinnedContext&&pinnedContext.owner!==copilotOwnerKey)pinContextView(null);},[copilotOwnerKey,context.replaying,pinnedContext]);
  const pinScope=pinnedLevelScope(context,copilotOwnerKey);
  const [pinSession,setPinSession]=useState<{scope:string;level:PinnedChartLevel}|null>(null);
  const pinnedLevel=pinSession?.scope===pinScope?pinSession.level:null;
  useLayoutEffect(()=>{setPinSession(old=>old?.scope===pinScope?old:null);},[pinScope]);
  const pinContext=useMemo(()=>({symbol:context.symbol,interval:context.interval,replaying:context.replaying}),[context.symbol,context.interval,context.replaying]);
  const pinStorageKey=pinnedArchiveKey(pinContext,copilotOwnerKey);
  const [pinArchive,setPinArchive]=useState<{scope:string;raw:string|null;level:PinnedChartLevel|null;state:"READY"|"BLOCKED"}|null>(null);
  const activePinArchive=pinArchive?.scope===pinScope?pinArchive:null;
  useLayoutEffect(()=>{
    if(!pinStorageKey){setPinArchive(null);return;}
    try{
      const saved=readPinnedArchive(window.localStorage,pinContext,copilotOwnerKey);
      if(saved.ok){
        setPinArchive({scope:pinScope,raw:saved.raw,level:saved.level,state:"READY"});
        if(saved.level)setPinSession({scope:pinScope,level:saved.level});
      }else setPinArchive({scope:pinScope,raw:null,level:null,state:"BLOCKED"});
    }catch{setPinArchive({scope:pinScope,raw:null,level:null,state:"BLOCKED"});}
    const changed=(event:StorageEvent)=>{
      if(event.key!==pinStorageKey&&event.key!==null)return;
      // sessionStorage events (including clear()) must not invalidate a localStorage pin.
      // If access is revoked, fail closed instead of continuing with a stale saved pin.
      try{if(event.storageArea!==window.localStorage)return;}catch{/* block below */}
      setPinArchive(old=>old?.scope===pinScope?{...old,state:"BLOCKED"}:old);
      setPinSession(old=>old?.scope===pinScope?null:old);
    };
    window.addEventListener("storage",changed);
    return()=>window.removeEventListener("storage",changed);
  },[pinScope,pinStorageKey,pinContext,copilotOwnerKey]);
  function persistPin(level:PinnedChartLevel|null){
    if(!pinStorageKey||activePinArchive?.state!=="READY")return;
    if(level&&level!==pinnedLevel)return;
    try{
      const result=writePinnedArchive(window.localStorage,pinContext,copilotOwnerKey,activePinArchive.raw,level);
      if(result.ok){
        setPinArchive({scope:pinScope,raw:result.raw,level,state:"READY"});
        if(!level)setPinSession(null);
      }else{
        setPinArchive({...activePinArchive,state:"BLOCKED"});
        setPinSession(old=>old?.scope===pinScope?null:old);
      }
    }catch{
      setPinArchive({...activePinArchive,state:"BLOCKED"});
      setPinSession(old=>old?.scope===pinScope?null:old);
    }
  }
  const livePinReady=open&&space==="charts"&&tab==="ask"&&!context.replaying&&canEvaluateLocalChartWatch(context.result,context.interval,reviewClock);
  const levelToPin=livePinReady&&selected?.id!==pinnedLevel?.watch.id?pinChartLevel(context):null;
  const pinReview=useMemo(()=>pinnedLevel&&open&&space==="charts"&&tab==="ask"?reviewPinnedChartLevel(context,pinnedLevel,reviewClock):null,[context,pinnedLevel,reviewClock,open,space,tab]);
  const receipt=useMemo(()=>pinReview?capturePinnedEvidence(context,pinnedLevel,reviewClock,copilotOwnerKey):null,[pinReview,context,pinnedLevel,reviewClock,copilotOwnerKey]);
  const previousPinReceipt=useRef<{scope:string;level:PinnedChartLevel;last:PinnedEvidenceReceipt|null;unavailable:boolean}|null>(null);
  const [pinChange,setPinChange]=useState<{scope:string;level:PinnedChartLevel;change:PinnedEvidenceChange}|null>(null);
  useLayoutEffect(()=>{
    if(!pinnedLevel){previousPinReceipt.current=null;setPinChange(null);return;}
    const previous=previousPinReceipt.current;
    const same=previous?.scope===pinScope&&previous.level===pinnedLevel;
    if(!pinReview){
      if(!same){previousPinReceipt.current=null;setPinChange(null);}
      return;
    }
    const last=same?previous.last:null;
    const change=comparePinnedEvidence(last,receipt,same&&previous.unavailable);
    // Retain the last valid receipt across outages and backwards clocks.
    previousPinReceipt.current={scope:pinScope,level:pinnedLevel,last:receipt&&change!=="CLOCK_REGRESSION"?receipt:last,unavailable:!receipt};
    setPinChange(old=>old?.scope===pinScope&&old.level===pinnedLevel&&change==="UNCHANGED"?old:{scope:pinScope,level:pinnedLevel,change});
  },[pinScope,pinnedLevel,pinReview,receipt]);
  const activePinChange=pinChange?.scope===pinScope&&pinChange.level===pinnedLevel?pinChange.change:null;
  const historicalSeedApplied = useRef<{question:string;sliceKey:string;retired:boolean}|null>(null);
  const composerOwnerRef = useRef(copilotOwnerKey);
  const ignoredHistoricalSeedRef = useRef<typeof historicalAskSeed>(null);
  const pendingArchiveControllers = useRef<Set<AbortController>>(new Set());
  const [turns, setTurns] = useState<Array<{ id:number; phase:EvidenceTurnPhase; question: string; answer: EvidenceReply; archive?: true; archiveOwner?:string; fusionOwner?: string; pinScope?:string; keyLevels?:KeyLevelsPlan }>>([]);
  const nextTurnId=useRef(0);
  const previousRevealTurns=useRef(turns);
  const [revealId,setRevealId]=useState<number|null>(null);
  const archiveAuthUnsubscribe = useRef<(() => void) | null>(null);
  useEffect(() => () => { archiveAuthUnsubscribe.current?.(); archiveAuthUnsubscribe.current = null; }, []);
  const activeContextKeyRef = useRef<string | null>(null);
  const [saved, setSaved] = useState<ChartMemoryObservation[]>([]);
  const [memoryScope,setMemoryScope]=useState<"current"|"all">("current");
  const memoryRaw=useRef<string|null>(null);
  const scopedMemory=saved.filter(record=>{
    const sameScope=record.symbol===context.symbol&&record.interval===context.interval;
    if(context.replaying)return sameScope&&record.capturedAt<=context.asOf&&record.lastClosedAt<context.asOf;
    return memoryScope==="all"||sameScope;
  });
  const [storage, setStorage] = useState("loading");
  const [watchPrefill, setWatchPrefill] = useState<WatchPrefill | null>(null);
  const handledFollowNonceRef = useRef<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const askTranscriptRef=useRef<HTMLDivElement>(null);
  const revealAskAnswer=useRef<"focus"|"scroll"|null>(null);
  // Parent callbacks may be recreated when live market data refreshes. A
  // stable ref prevents dialog focus/scroll from resetting on each render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [mobile, setMobile] = useState(false);
  // V12: three user-controlled mobile sheet stops. Never mutate chart context.
  const [sheetSize, setSheetSize] = useState<"peek" | "half" | "full">("half");
  // A glance at Overview uses a compact peek; interactive workflows keep
  // the existing half-height stop. A new tab starts with a predictable height
  // and never mutates the chart viewport or candle inspection.
  useEffect(() => {
    if (open&&!recoveryLayout) setSheetSize(initialMobileChartSheetStop(space, tab));
  }, [open, space, tab,recoveryLayout]);
  useEffect(()=>{if(open&&recoveryLayout)setSheetSize("half");},[open,recoveryLayout]);
  const sheetGesture = useRef<{ pointerId: number; startY: number } | null>(null);
  const handleSwipeConsumedClick = useRef(false);
  const stepSheet = (direction: "up" | "down") => {
    setSheetSize((current) =>
      direction === "up"
        ? current === "peek"
          ? "half"
          : "full"
        : current === "full"
          ? "half"
          : "peek",
    );
  };
  const {contextKey:key,sliceKey:activeSliceKey} = chartContextKeys(context);
  const fusionReference=useRef<{key:string;owner:string;raw:unknown}|null>(null);
  const onFusionReference=useCallback((raw:unknown)=>{fusionReference.current=raw===null?null:{key,owner:copilotOwnerKey,raw};},[key,copilotOwnerKey]);
  useLayoutEffect(()=>{setTurns(old=>old.filter(turn=>turn.fusionOwner===undefined||turn.fusionOwner===copilotOwnerKey));},[copilotOwnerKey]);
  // Server archive receipts belong to the context where they were requested.
  // Abort on market, interval, focus, viewport or Replay transitions.
  useLayoutEffect(() => {
    const active=open&&space==="charts"&&tab==="ask";
    activeContextKeyRef.current = active?key:null;
    // Private receipts do not survive an owner, context or Ask-surface transition.
    setTurns(old=>old.some(turn=>turn.archive)?old.filter(turn=>!turn.archive):old);
    return () => {
      // Distinguish a changed/unmounted workspace from a 15-second timeout
      // even when both abort the same request before its finally executes.
      activeContextKeyRef.current = null;
      const retired=[...pendingArchiveControllers.current];
      pendingArchiveControllers.current.clear();
      for (const controller of retired) controller.abort();
      archiveAuthUnsubscribe.current?.();
      archiveAuthUnsubscribe.current=null;
    };
  }, [key,copilotOwnerKey,open,space,tab]);
  // A transcript turn is evidence for one exact chart context: live answers
  // from an old symbol/timeframe/source must not appear as current evidence
  // after navigation, just as replay answers must not leak future observations.
  useLayoutEffect(()=>{setTurns(old=>old.some(turn=>turn.pinScope!==undefined&&turn.pinScope!==pinScope)?old.filter(turn=>turn.pinScope===undefined||turn.pinScope===pinScope):old);},[pinScope]);
  const visibleTurns = turns.filter((turn) => (turn.pinScope===undefined||turn.pinScope===pinScope) && turn.answer.contextKey === key && (turn.fusionOwner===undefined||turn.fusionOwner===copilotOwnerKey) && (!turn.archive||turn.archiveOwner===copilotOwnerKey));
  // An explicit Ask action brings the new answer into view. Keep keyboard
  // focus for composer submissions; tool/prompt actions focus the answer.
  // No automatic focus or scroll on background updates.
  useLayoutEffect(()=>{
    const reveal=revealAskAnswer.current;
    if(!reveal)return;
    revealAskAnswer.current=null;
    if(!open||space!=="charts"||tab!=="ask")return;
    const answer=askTranscriptRef.current?.querySelector<HTMLElement>("article:last-child");
    if(reveal==="focus")answer?.focus({preventScroll:true});
    answer?.scrollIntoView({block:"nearest",behavior:"auto"});
  },[turns,open,space,tab]);
  const ready = context.result.status === "READY";
  const briefBehindLatest=!context.replaying&&context.visibleWindow?.lastCloseTime!=null&&context.result.lastCloseTime!=null&&context.visibleWindow.lastCloseTime<context.result.lastCloseTime;
  const volatility = ready ? context.result.volatility : null;
  const volumeActivity = ready ? context.result.volumeActivity : null;
  const priceVolume = ready ? context.result.priceVolume : null;
  const priceVolumeLabel = priceVolume ? ({
    ALIGNED: ru ? "Согласованы" : "Aligned",
    OPPOSED: ru ? "Расходятся" : "Opposed",
    NEUTRAL: ru ? "Нейтрально" : "Neutral",
    NO_VOLUME: ru ? "Нет объёма" : "No volume",
  }[priceVolume.state]) : null;
  const volumeActivityLabel = volumeActivity ? ({
    ELEVATED: ru ? "Повышенный объём" : "Elevated volume",
    LOW: ru ? "Низкий объём" : "Low volume",
    TYPICAL: ru ? "Обычный объём" : "Typical volume",
    NO_ACTIVITY: ru ? "Нулевой объём" : "Zero volume",
    FROM_ZERO: ru ? "Появление объёма" : "Activity from zero",
  }[volumeActivity.activity]) : null;
  const volatilityLabel = volatility ? ({
    EXPANDING: ru ? "Расширение" : "Expansion",
    COMPRESSING: ru ? "Сжатие" : "Compression",
    STABLE: ru ? "Стабильная" : "Stable",
    FLAT: ru ? "Без изменений" : "Flat",
    FROM_FLAT: ru ? "Выход из нулевой волатильности" : "From flat",
  }[volatility.regime]) : null;
  useLayoutEffect(()=>{
    const id=nextEvidenceReveal(previousRevealTurns.current,turns,{contextKey:key,owner:copilotOwnerKey,visible:open&&space==="charts"&&tab==="ask",ready,replaying:context.replaying});
    previousRevealTurns.current=turns;
    setRevealId(id);
  },[turns,key,copilotOwnerKey,open,space,tab,ready,context.replaying]);
  useEffect(()=>{
    if(revealId===null)return;
    const timer=window.setTimeout(()=>setRevealId(null),200);
    return()=>window.clearTimeout(timer);
  },[revealId]);
  const sourceLabel=ready?(ru?"Данные подтверждены":"Data verified"):context.result.status==="STALE"?(ru?"Данные устарели":"Stale data"):(ru?"Недостаточно данных":"Insufficient data");
  useLayoutEffect(() => {
    // A seeded historical question is valid for one exact candle prefix.
    // Preserve user edits on explicit seed retirement within that slice only.
    if (composerOwnerRef.current !== copilotOwnerKey) {
      composerOwnerRef.current = copilotOwnerKey;
      ignoredHistoricalSeedRef.current = historicalAskSeed;
      historicalSeedApplied.current = null;
      setInput("");
      return;
    }
    if (historicalAskSeed !== ignoredHistoricalSeedRef.current) {
      ignoredHistoricalSeedRef.current = null;
    }
    if (historicalAskSeed !== ignoredHistoricalSeedRef.current &&
        isHistoricalAskSeedCurrent(historicalAskSeed, context.replaying, activeSliceKey)) {
      setInput(historicalAskSeed.question);
      historicalSeedApplied.current = { question:historicalAskSeed.question, sliceKey:activeSliceKey, retired:false };
      return;
    }
    // A seed rejected by this candle prefix must not revive if the cursor returns
    // before the parent has retired it. Only a new explicit seed may be admitted.
    if (historicalAskSeed && !isHistoricalAskSeedCurrent(historicalAskSeed, context.replaying, activeSliceKey)) {
      ignoredHistoricalSeedRef.current = historicalAskSeed;
    }
    const applied = historicalSeedApplied.current;
    if (!applied) return;
    if (!context.replaying || applied.sliceKey !== activeSliceKey) {
      historicalSeedApplied.current = null;
      setInput("");
    } else if (!applied.retired) {
      historicalSeedApplied.current = { ...applied, retired:true };
      setInput(old => old === applied.question ? "" : old);
    }
  }, [historicalAskSeed, context.replaying, activeSliceKey, copilotOwnerKey]);
  useLayoutEffect(() => {
    const content = panelRef.current?.querySelector(".v10-panel-scroll");
    if (content) content.scrollTop = 0;
  }, [selected?.id, tab, space]);
  useEffect(() => {
    const media = window.matchMedia("(max-width:900px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // Five chapters are wider than a phone. Bring the selected chapter into
  // view after a tap, keyboard arrow or programmatic navigation, without
  // scrolling the candle chart or changing the active research context.
  useLayoutEffect(() => {
    if (!open || !mobile || space !== "charts") return;
    const strip = tabsRef.current;
    const active = strip?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!strip || !active) return;
    const stripBox = strip.getBoundingClientRect();
    const tabBox = active.getBoundingClientRect();
    const offset = (tabBox.left + tabBox.width / 2) -
      (stripBox.left + stripBox.width / 2);
    strip.scrollLeft = Math.max(0, strip.scrollLeft + offset);
  }, [open, mobile, space, tab]);

  useEffect(() => {
    if (!open || (!mobile && !fullscreen) || (recoveryLayout && !fullscreen)) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLButtonElement>(".v10-panel-close")?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key === "Tab") {
        const controls = Array.from(
          panelRef.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), summary, a[href], [tabindex="0"]',
          ) ?? [],
        ).filter((element) => element.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        // Never leak Tab to the chart or browser chrome if content is empty
        // or focus was lost due to a nested mobile keyboard/dialog.
        if (!first || !last) {
          event.preventDefault();
          panelRef.current?.focus({preventScroll:true});
        } else if (!panelRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus({preventScroll:true});
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus({preventScroll:true});
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus({preventScroll:true});
        }
      }
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      document.body.style.overflow = overflow;
      if(previous?.isConnected)previous.focus({preventScroll:true});
    };
  }, [open, mobile, fullscreen,recoveryLayout]);
  // Run after the dialog's focus trap has focused its close control, so the
  // first-fold Watch shortcut cannot be scrolled back to Scenario Lab.
  // One-click VETO NOW follow is accepted only for this exact, current,
  // non-Replay slice. A delayed UI request cannot bind an obsolete scenario
  // to a different symbol, timeframe, or revised candle history.
  useEffect(() => {
    if (!watchFollowRequest || handledFollowNonceRef.current === watchFollowRequest.nonce ||
        (recoveryLayout ? !decisionVisible || !decisionTarget : !open || space !== "charts" || tab !== "scenarios")) return;
    const candidate = watchFollowRequest.scenario;
    // A shortcut may be received while the analysis sheet is closed. Do not
    // consume its nonce until the actual Scenarios panel is open.
    // Once visible, consume invalid stale context only once and abstain.
    handledFollowNonceRef.current = watchFollowRequest.nonce;
    const verified = resolveChartScenarioWatchPrefill(
      candidate, context.result, activeSliceKey, context.replaying,
    );
    if (!verified) return;
    setWatchPrefill(previous => ({
      nonce: (previous?.nonce ?? 0) + 1,
      symbol: context.symbol,
      interval: context.interval,
      kind: verified.kind,
      price: verified.price,
    }));
  }, [watchFollowRequest, open, space, tab, context.replaying, context.result.status,
      context.symbol, context.interval, activeSliceKey,recoveryLayout,decisionVisible,decisionTarget]);
  // The main-market Watch action should land on the actual Watch setup, not
  // at the top of the much longer Scenario Lab. This fires only for explicit
  // user requests, and after the panel's ordinary top-of-tab reset.
  useEffect(() => {
    if (!watchFocusNonce || (recoveryLayout ? !decisionVisible || !decisionTarget : !open || space !== "charts" || tab !== "scenarios")) return;
    const setup = (recoveryLayout?decisionTarget:panelRef.current)?.querySelector<HTMLElement>("[data-v29-watch-setup]");
    setup?.scrollIntoView({ block: "nearest" });
  }, [open, watchFocusNonce, space, tab,recoveryLayout,decisionTarget,decisionVisible]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = panelRef.current;
    if (!panel) return;
    const update = () => {
      const height = viewport?.height ?? window.innerHeight;
      const inset = Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0));
      panel.style.setProperty("--v11-visual-height", `${height}px`);
      panel.style.setProperty("--v11-keyboard-inset", `${inset}px`);
      panel.dataset["keyboardOpen"] = String(inset > 120);
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      panel.style.removeProperty("--v11-visual-height");
      panel.style.removeProperty("--v11-keyboard-inset");
      delete panel.dataset["keyboardOpen"];
    };
  }, []);
  useEffect(() => {
    if (!open || !mobile || recoveryLayout) return;
    const marker = "veto-chart-analysis";
    let popped = false;
    window.history.pushState({ ...window.history.state, vetoSheet: marker }, "");
    const back = () => {
      popped = true;
      onCloseRef.current();
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      if (!popped && window.history.state?.vetoSheet === marker) window.history.back();
    };
  }, [open, mobile,recoveryLayout]);
  useEffect(() => {
    try {
      const raw=localStorage.getItem(MEMORY_KEY);
      const data: unknown = JSON.parse(raw ?? "[]");
      if (!isChartMemoryArchive(data)) throw new Error("INCOMPATIBLE_CHART_MEMORY");
      memoryRaw.current=raw;
      setSaved(data);
      setStorage("ready");
    } catch {
      setStorage("failed");
    }
  }, []);
  function save(next: ChartMemoryObservation[]) {
    if (storage !== "ready" || !isChartMemoryArchive(next)) {
      setStorage("failed");
      return;
    }
    try {
      if(localStorage.getItem(MEMORY_KEY)!==memoryRaw.current)throw Error("MEMORY_CHANGED_IN_ANOTHER_TAB");
      const raw=JSON.stringify(next);
      localStorage.setItem(MEMORY_KEY, raw);
      memoryRaw.current=raw;
      setSaved(next);
    } catch {
      setStorage("failed");
    }
  }
  function exportRawMemoryBackup() {
    try {
      // A backup must use the unchanged raw string, NOT the filtered in-memory
      // model, so even unsupported future schemas can be recovered by the user.
      const raw = localStorage.getItem(MEMORY_KEY);
      if (raw === null) return;
      const url = URL.createObjectURL(new Blob([raw], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "veto-market-memory-original-" + Date.now() + ".txt";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setStorage("failed");
    }
  }
  function submitAndReveal(question:string,reveal:"focus"|"scroll"){
    if(!question.trim())return;
    revealAskAnswer.current=reveal;
    submit(question);
  }
  function submit(question: string, level=pinnedLevel) {
    const q = question.trim().slice(0, 350);
    if (!q) return;
    // A sent Time Capsule suggestion must not erase a subsequent manually
    // composed question when the replay cursor moves.
    historicalSeedApplied.current = null;
    setInput("");
    if(control&&!isKeyLevelsQuestion(q)&&control.submit(q)){
      requestAnimationFrame(()=>{const el=panelRef.current?.querySelector(".v10-panel-scroll");if(el)el.scrollTop=0;});
      return;
    }
    const baseline = askChartEvidence(q, context, ru, level, Date.now());
    const id=++nextTurnId.current;
    if(isKeyLevelsQuestion(q)){
      const plan=keyLevelsScope&&keyLevelsSource?buildKeyLevelsPlan(context,keyLevelsSource,keyLevelsScope,key):null;
      const levels=plan?plan.ids.map(id=>context.objects.find(o=>o.id===id)!):[];
      const answer:EvidenceReply={...baseline,action:null,evidenceIds:plan?[...plan.ids]:[],
        conclusion:plan?(ru?"Подтверждённые ключевые уровни: ":"Confirmed key levels: ")+levels.length:(ru?"Достаточных подтверждённых уровней нет.":"Insufficient confirmed levels."),
        evidence:levels.map(o=>(o.side==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance"))+" · "+fmt(o.price)+" · "+o.anchors.length+(ru?" опор · ":" pivots · ")+o.source+" · "+date(o.confirmedAt,ru)),
        limitations:ru?"Рейтинг значимости AutoCharts, минимум две подтверждённые опоры. Не вероятность и не торговая рекомендация. Слой временный и относится только к этому срезу.":"AutoCharts salience ranking, at least two confirmed pivots. Not a probability or trading recommendation. Temporary layer for this snapshot only.",
      };
      setTurns(old=>[...old.slice(-7),{id,phase:"LOCAL",question:q,answer,...(plan?{keyLevels:plan}:{})}]);
      return;
    }
    if(isSelectedLevelBreakoutQuestion(q)){
      setTurns(old=>[...old.slice(-7),{id,phase:"LOCAL",question:q,answer:baseline,pinScope,fusionOwner:copilotOwnerKey}]);
      return;
    }
    if(isFusionQuestion(q)){
      const ref=fusionReference.current;
      const eye=ref?.key===key&&ref.owner===copilotOwnerKey?ref.raw:null;
      const report=answerIntelligenceFusion(context,copilotProjection??{status:"UNVERIFIED_SLICE"},eye,Date.now(),ru);
      setTurns(old=>[...old.slice(-7),{id,phase:"LOCAL",question:q,answer:{...baseline,...report,action:null,evidenceIds:[]},fusionOwner:copilotOwnerKey}]);
      return;
    }
    // The server archive is queried as of *now*. During Replay its receipts
    // and retrospective outcomes may postdate the historical candle cursor.
    // Abstain before any network call, even if symbol/timeframe match.
    const replayGuard = guardReplayRecordedHistory(q, context.replaying, ru, baseline);
    if (replayGuard) {
      setTurns((old) => [...old.slice(-7), { id, phase:"LOCAL", question: q, answer: replayGuard }]);
      return;
    }
    // Live recorded-history questions may consult authenticated receipts;
    // ordinary evidence questions stay entirely within the active chart slice.
    if (!isRecordedChartHistoryQuestion(q)) {
      setTurns((old) => [...old.slice(-7), { id, phase:"LOCAL", question: q, answer: baseline }]);
      return;
    }
    if(activeContextKeyRef.current!==key)return;
    const pending: EvidenceReply = {
      ...baseline,
      conclusion: ru ? "Проверяю серверный журнал…" : "Checking server receipts…",
      evidence: [],
      evidenceIds: [],
      action: null,
    };
    setTurns((old) => [...old.slice(-7), { id, phase:"PENDING", question: q, answer: pending, archive: true, archiveOwner: copilotOwnerKey }]);
    const controller = new AbortController();
    pendingArchiveControllers.current.add(controller);
    let timedOut = false;
    let archiveReceived=false;
    // AbortSignal is not guaranteed to be honored by auth transports or a
    // stalled response.json(). Race each asynchronous step against the same
    // hard deadline so the composer never spins indefinitely.
    const canceled = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () =>
        reject(new Error("CHART_ARCHIVE_ABORTED")), { once: true });
    });
    const deadline = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);
    void (async () => {
      let answer: EvidenceReply = {
        ...pending,
        conclusion: ru ? "Исторические записи недоступны." : "Recorded history is unavailable.",
        evidence: [],
        limitations: ru
          ? "Серверный журнал или авторизация недоступны. Локальный Replay не является доказательством ранее сделанных прогнозов."
          : "Server receipts or authorization unavailable. Local Replay is not proof of previously issued predictions.",
      };
      try {
        // The 200-kB+ Supabase runtime must not block initial chart painting.
        // Import Auth only after the user explicitly asks for server receipts.
        // Race the dynamic import against the SAME abort used for stale
        // market changes and the strict 15-second deadline.
        const { vetoChartsSupabase } = await Promise.race([
          import("@/lib/veto-charts-identity"), canceled,
        ]);
        if (controller.signal.aborted) return;
        const client = vetoChartsSupabase();
        if (!client) return;
        // Auth transitions retire both in-flight and already displayed private archive turns.
        // Local chart evidence is public and can stay in the same context.
        if (!archiveAuthUnsubscribe.current) {
          const {data:{subscription}} = client.auth.onAuthStateChange((event) => {
            if (event === "INITIAL_SESSION") return;
            const retired=[...pendingArchiveControllers.current];
            pendingArchiveControllers.current.clear();
            for (const pendingController of retired) pendingController.abort();
            setTurns(old => old.filter(turn => !turn.archive));
          });
          archiveAuthUnsubscribe.current = () => subscription.unsubscribe();
        }
        const before = await Promise.race([client.auth.getUser(), canceled]);
        if (before.error || !before.data.user || before.data.user.id!==copilotOwnerKey || controller.signal.aborted) return;
        const session = await Promise.race([client.auth.getSession(), canceled]);
        if (controller.signal.aborted || session.error ||
            session.data.session?.user.id !== before.data.user.id) return;
        const token = session.data.session?.access_token;
        if (token) {
          const response = await Promise.race([fetch("/api/charts-memory", {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
            signal: controller.signal,
          }), canceled]);
          if (!(response.headers.get("content-type")??"").toLowerCase().includes("application/json")) return;
          const raw: unknown = await Promise.race([response.json(), canceled]);
          const after = await Promise.race([client.auth.getUser(), canceled]);
          if (controller.signal.aborted || after.error ||
              after.data.user?.id !== before.data.user.id) return;
          if (response.ok && raw && typeof raw === "object" &&
              (raw as {ok?:unknown}).ok===true &&
              (raw as {scope?:unknown}).scope==="PROSPECTIVE_RECEIPTS_ONLY" &&
              Array.isArray((raw as {receipts?: unknown}).receipts) &&
              reviewProspectiveDecisionMemory((raw as {receipts:unknown}).receipts).state!=="WITHHELD") {
            type Past = {symbol: string; timeframe: string; recorded_at: string;
              observed_price: number; receipt_sha256: string;
              hypotheses: Array<{direction: string; trigger: number | null}>;
              outcomes: Array<{direction: string; result: string; recorded_at:string}>};
            const yesterday = /вчера|yesterday/iu.test(q);
            const similarity = /похож|аналог|similar|analogue/iu.test(q);
            const accuracy = /ошиб|точност|успеш|прибыл|accuracy|win.rate|wrong|profit/iu.test(q);
            const yesterdayStart = new Date();
            yesterdayStart.setHours(0, 0, 0, 0);
            yesterdayStart.setDate(yesterdayStart.getDate() - 1);
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const records=(raw as {receipts: Past[]}).receipts;
            // Review validates receipt IDs, directions, complete outcomes and chronology.
            // Validate the additional fields used in this projection before formatting.
            const now=Date.now();
            if(records.some(r=>Date.parse(r.recorded_at)>now||
              r.outcomes.some(o=>Date.parse(o.recorded_at)>now)||
              r.hypotheses.some(h=>h.direction==="neutral"?h.trigger!==null:
                typeof h.trigger!=="number"||!Number.isFinite(h.trigger)||h.trigger<=0)))return;
            const historical = records
              .filter((r) => r.symbol === context.symbol && r.timeframe === context.interval)
              .filter((r) =>
                !yesterday ||
                (Date.parse(r.recorded_at) >= yesterdayStart.getTime() &&
                 Date.parse(r.recorded_at) < todayStart.getTime()))
              .slice(0, 10);
            const observedOutcomes = historical.flatMap((r) =>
              Array.isArray(r.outcomes) ? r.outcomes : []);
            answer = {
              ...pending,
              conclusion: similarity
                ? (ru ? "Проверенное сравнение похожих рынков ещё недоступно."
                  : "Validated similar-market matching is not yet available.")
                : accuracy
                  ? (ru ? "Надёжную частоту ошибок пока нельзя рассчитать."
                    : "Reliable historical error frequency is not yet measurable.")
                  : historical.length
                    ? (ru
                        ? `В последних 20 записях архива найдено ${historical.length} для ${context.symbol}/${context.interval}${yesterday ? " за вчера" : ""}.`
                        : `Found ${historical.length} records for ${context.symbol}/${context.interval}${yesterday ? " yesterday" : ""} within the latest 20 receipts.`)
                    : (ru
                        ? "В последних 20 записях не найдено подходящих гипотез."
                        : "No matching hypotheses in the latest 20 receipts."),
              evidence: similarity ? [] : [
                ...historical.map((r) =>
                  `${r.recorded_at} · ${r.symbol}/${r.timeframe} · ${r.observed_price} · ` +
                  r.hypotheses.map((h) => `${h.direction}${h.trigger == null ? "" : " @" + h.trigger}`).join(", ") +
                  ` · sha256:${r.receipt_sha256?.slice(0, 12) ?? "—"}`),
                ...(accuracy ? observedOutcomes.map((o) =>
                  `${o.direction}: ${o.result} · ${ru ? "условный исход, не прибыль" : "conditional outcome, not profit"}`) : []),
              ],
              evidenceIds: [],
              action: null,
              limitations: ru
                ? "Показаны только последние 20 серверных записей, а не полный архив. Сопоставление режимов, торговая доходность и калибровка не валидированы. Исходы означают выполнение условий, не прибыль. LLM не подключена."
                : "Only the 20 latest server records were searched, not the full archive. Regime similarity, returns and calibration are unvalidated. Outcomes are rule conditions, not profits. LLM is not connected.",
            };
            archiveReceived=true;
          }
        }
      } catch {
        // Never fall back to fabricated archive evidence.
        if (timedOut) {
          answer = {
            ...answer,
            conclusion: ru ? "Превышено время ожидания архива." : "Archive request timed out.",
            limitations: ru
              ? "Запрос не завершился за 15 секунд. Данные не подтверждены; повторите попытку позже."
              : "The request did not complete within 15 seconds. No evidence was verified; retry later.",
          };
        }
      } finally {
        window.clearTimeout(deadline);
        const mayPublish=takeArchiveRequest(pendingArchiveControllers.current,controller,timedOut);
        // Context navigation/unmount always wins over timeout, including a
        // race where the deadline fired before the chart was switched.
        // Never publish an old market's timeout or receipt in the new context.
        setTurns((old) => activeContextKeyRef.current !== key || !mayPublish
          ? old.filter((entry) => entry.answer !== pending)
          : old.map((entry) =>
            entry.answer === pending ? { ...entry, answer, phase:archiveReceived&&!timedOut?"RECEIVED":"UNAVAILABLE" } : entry));
      }
    })();
  }
  const titles: Record<ContextTab, string> = ru
    ? {
        overview: "Обзор",
        structure: "Структура",
        context: "Контекст",
        scenarios: "Сценарии",
        evidence: "Доказательства",
        ask: "Спросить VETO",
      }
    : {
        overview: "Overview",
        structure: "Structure",
        context: "Context",
        scenarios: "Scenarios",
        evidence: "Evidence",
        ask: "Ask VETO",
      };
  const chapterGuides: Record<ContextTab, string> = ru
    ? {
        overview: "Сначала проверь источник и закрытую свечу. Подтверждённый источник означает наличие наблюдаемых данных, а не торговую рекомендацию.",
        structure: "Изучай подтверждённые уровни, объекты и их время появления. Движение после выбранной свечи не учитывается как известное заранее.",
        context: "Сравните подтверждённые интервалы и дополнительные исследования. Исторический срез не использует текущие данные.",
        scenarios: "Сценарии — условные исследования, не прогноз доходности. Проверь условия, отмену гипотезы и качество источника.",
        evidence: "Сопоставляй объект на графике с основаниями, исходными свечами и историческим контекстом.",
        ask: "Задавай вопросы по текущему рынку и таймфрейму. Ответы относятся к выбранному срезу и не заменяют самостоятельный анализ.",
      }
    : {
        overview: "Check the source and latest closed candle first. READY confirms observed data, not a trade recommendation.",
        structure: "Inspect confirmed levels, objects and their confirmation times. Later candles are not treated as prior knowledge.",
        context: "Compare verified timeframes and additional research. Historical slices do not use current evidence.",
        scenarios: "Scenarios are conditional research, not return forecasts. Review conditions, invalidation and source quality.",
        evidence: "Match each chart object with source candles, context and inspectable evidence.",
        ask: "Ask about the selected symbol and timeframe. Answers apply to this chart slice, not a trading instruction.",
      };
  const heading =
    space === "charts"
      ? titles[tab]
      : space === "radar"
        ? (ru?"Рыночный радар":"Market Radar")
        : space === "memory"
          ? (ru?"Рыночная память":"Market Memory")
          : (ru?"Лаборатория исследований":"Research Lab");
  const row = (object: ChartIntelligenceObject) => (
    <button
      type="button"
      className="v10-object-row"
      key={object.id}
      onClick={() => onSelect(object.id)}
      aria-pressed={selected?.id === object.id}
      data-evidence-row={object.kind}
    >
      <span className={"v10-side-dot " + object.side} />
      <span>
        <strong>{chartObjectLabel(object, ru)}</strong>
        <small data-chart-object-status={reviewForObject(object).state}>
          {displayObjectState(object)} · {ru ? "Опора" : "Anchor"}: {date(object.confirmedAt, ru)}
          {object.state === "ACTIVE" && reviewForObject(object).lastClosedAtMs !== null
            ? <> · {ru ? "Последний закрытый бар" : "Last closed bar"}: {date(reviewForObject(object).lastClosedAtMs!, ru)}</>
            : null}
        </small>
      </span>
      <b>{fmt(object.price)}</b>
      <ChevronRight size={13} />
    </button>
  );
  const scenarioLab=(<VetoChartsScenarioLab
            context={context}
            ru={ru}
            onScenario={onScenario}
            onWatchScenario={(scenario) => {
              // Scenario Lab and NOW must have the SAME exact-revision gate:
              // old cards cannot prefill a Watch on a coincidentally equal price.
              const verified = resolveChartScenarioWatchPrefill(
                scenario, context.result, activeSliceKey, context.replaying,
              );
              if (!verified) return;
              setWatchPrefill(previous => ({
                nonce: (previous?.nonce ?? 0) + 1,
                symbol: context.symbol,
                interval: context.interval,
                kind: verified.kind,
                price: verified.price,
              }));
            }}
            onSelect={onSelect}
          />);
  const scenarioWatch=(<VetoChartsScenarioWatch
            owner={copilotOwnerKey}
            watchPrefill={watchPrefill}
            onWatchEvents={onWatchEvents}
            ru={ru}
            result={context.result}
            symbol={context.symbol}
            interval={context.interval}
            ready={ready}
            replaying={context.replaying}
            onSelectLevel={onSelectLevel}
          />);
  return (<>
    {recoveryLayout&&decisionTarget&&createPortal(<>
      <details className="vcd-scenario-lab"><summary>{ru?"Подробные сценарии":"Scenario details"}</summary>{scenarioLab}</details>
      {scenarioWatch}
    </>,decisionTarget)}
    <aside
      id="v11-intelligence-inspector"
      role={((mobile&&!recoveryLayout) || fullscreen) && open ? "dialog" : undefined}
      aria-modal={((mobile&&!recoveryLayout) || fullscreen) && open ? true : undefined}
      data-vcd-inspector={recoveryLayout?"true":undefined}
      tabIndex={-1}
      ref={panelRef}
      className={"v10-panel" + (open ? " is-open" : "")}
      data-sheet-size={mobile ? sheetSize : undefined}
      data-v46-space={space}
      data-v46-tab={tab}
      data-v94-inspector="chapter-clarity"
      data-v95-rationale="source-bound"
      aria-label={ru ? "VETO: панель анализа рынка" : "VETO: market intelligence inspector"}
      data-context-key={key}
    >
      <header
        className="v10-panel-header"
        onPointerDown={(event) => {
          if (!mobile || (event.target as HTMLElement).closest("button")) return;
          sheetGesture.current = { pointerId: event.pointerId, startY: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          const gesture = sheetGesture.current;
          sheetGesture.current = null;
          if (!mobile || !gesture || event.pointerId !== gesture.pointerId) return;
          const delta = event.clientY - gesture.startY;
          if (delta < -42) stepSheet("up");
          if (delta > 42) stepSheet("down");
        }}
        onPointerCancel={() => {
          sheetGesture.current = null;
        }}
      >
        {recoveryLayout?<span className="vcd-inspector-heading">{space!=="charts"?heading:tab==="ask"?"VETO CoPilot":ru?"Аналитика":"Intelligence"} <small>{context.symbol} · {context.interval.toUpperCase()}</small></span>:<span className="v94-inspector-heading">
          <i aria-hidden="true"/>
          <strong>VETO <em>CHARTS</em></strong>
          <b className="v94-inspector-edition">RESEARCH</b>
          <small>{ru ? "КОНТЕКСТНЫЙ АНАЛИЗ" : "CONTEXTUAL ANALYSIS"}</small>
        </span>}
        {/* Recovery has explicit size buttons and header gestures. Do not
            mount the legacy overlay handle over those controls. */}
        {!recoveryLayout&&<button
          type="button"
          className="v12-sheet-handle"
          onPointerDown={(event) => {
            if (!mobile) return;
            handleSwipeConsumedClick.current = false;
            sheetGesture.current = { pointerId: event.pointerId, startY: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => {
            const gesture = sheetGesture.current;
            sheetGesture.current = null;
            if (!mobile || !gesture || gesture.pointerId !== event.pointerId) return;
            const delta = event.clientY - gesture.startY;
            if (Math.abs(delta) < 42) return;
            handleSwipeConsumedClick.current = true;
            stepSheet(delta < 0 ? "up" : "down");
          }}
          onPointerCancel={() => {
            sheetGesture.current = null;
            handleSwipeConsumedClick.current = false;
          }}
          onClick={() => {
            if (handleSwipeConsumedClick.current) {
              handleSwipeConsumedClick.current = false;
              return;
            }
            setSheetSize((current) =>
              current === "peek" ? "half" : current === "half" ? "full" : "peek",
            );
          }}
          aria-label={ru ? "Изменить высоту панели" : "Resize analysis sheet"}
          title={ru ? "Изменить высоту панели" : "Resize analysis sheet"}
        >
          <span aria-hidden="true" />
        </button>}
        {recoveryLayout&&<button className="vt-panel-size" type="button" aria-label={fullscreen?(ru?"Свернуть исследование":"Exit full research"):(ru?"Открыть исследование на весь экран":"Open full research")} aria-pressed={fullscreen} onClick={onFullscreen}>{fullscreen?<Shrink size={16}/>:<Enlarge size={16}/>}</button>}
        {recoveryLayout&&mobile?<div className="vcd-intelligence-sizes" role="group" aria-label={ru?"Высота панели":"Panel height"}>{(["peek","half","full"] as const).map(size=><button key={size} type="button" aria-pressed={sheetSize===size} onClick={()=>setSheetSize(size)}>{ru?(size==="peek"?"Кратко":size==="half"?"Половина":"Полностью"):(size==="peek"?"Peek":size==="half"?"Half":"Full")}</button>)}</div>:<button type="button" className="v46-sheet-resize"
          aria-label={sheetSize === "full"
            ? (ru ? "Уменьшить панель анализа" : "Reduce analysis panel")
            : (ru ? "Развернуть панель анализа" : "Expand analysis panel")}
          aria-pressed={sheetSize === "full"}
          onClick={() => setSheetSize(current => current === "full" ? "half" : "full")}>
          {sheetSize === "full" ? (ru ? "Уменьшить" : "Collapse")
            : (ru ? "Развернуть" : "Expand")}
        </button>}
        <button
          type="button"
          onClick={onClose}
          onPointerDown={(event) => {
            // Keep the composer focused until click commits the close. A blur
            // changes the keyboard inset and can move this target mid-press.
            if (mobile) event.preventDefault();
          }}
          className="v10-panel-close"
          aria-label={ru ? "Вернуться к графику" : "Return to chart"}
        >
          <X size={18} />
        </button>
      </header>
      <div
        className="v10-tabs"
        ref={tabsRef}
        role="tablist"
        aria-label={ru ? "Анализ графика" : "Chart analysis"}
      >
        {(Object.keys(titles) as ContextTab[]).filter(name=>!recoveryLayout||name!=="scenarios"&&name!=="ask").filter(name=>recoveryLayout||name!=="context").map((name) => (
          <button
            type="button"
            key={name}
            role="tab"
            id={"v10-tab-" + name}
            aria-controls="v10-context-content"
            tabIndex={name === tab ? 0 : -1}
            aria-selected={space === "charts" && tab === name}
            onClick={() => {
              onSpace("charts");
              setTab(name);
            }}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const names = (Object.keys(titles) as ContextTab[]).filter(name=>!recoveryLayout||name!=="scenarios"&&name!=="ask").filter(name=>recoveryLayout||name!=="context");
              const index =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? names.length - 1
                    : (names.indexOf(name) + (event.key === "ArrowRight" ? 1 : names.length - 1)) %
                      names.length;
              onSpace("charts");
              setTab(names[index]!);
              panelRef.current
                ?.querySelector<HTMLButtonElement>("#v10-tab-" + names[index])
                ?.focus();
            }}
          >
            {name==="overview"?<Activity size={15} aria-hidden="true"/>:
              name==="structure"||name==="context"?<Layers3 size={15} aria-hidden="true"/>:
              name==="scenarios"?<GitBranch size={15} aria-hidden="true"/>:
              name==="evidence"?<ShieldCheck size={15} aria-hidden="true"/>:
              <MessageSquare size={15} aria-hidden="true"/>}
            <span>{titles[name]}</span>
          </button>
        ))}
      </div>
      <div className="v10-panel-title">
        <div>
          <small>
            {context.symbol} · {context.interval.toUpperCase()}
          </small>
          <h2>{heading}</h2>
          {context.replaying&&<span className="v94-replay-label">
            <Clock3 size={12} aria-hidden="true"/>
            {ru?"ИСТОРИЧЕСКИЙ СРЕЗ":"HISTORICAL SLICE"}
          </span>}
        </div>
        <span className={"v10-status " + context.result.status.toLowerCase()}
          aria-label={(ru?"Статус источника: ":"Source status: ")+sourceLabel}>
          {sourceLabel}
        </span>
      </div>
      <div
        className="v10-panel-scroll"
        id="v10-context-content"
        role={space === "charts" ? "tabpanel" : "region"}
        aria-labelledby={"v10-tab-" + tab}
      >
        {space==="charts"&&<details className="v94-chapter-guide" key={tab}>
          <summary>
            <Info size={15} aria-hidden="true"/>
            <span>{ru?"Как читать этот раздел":"How to use this chapter"}</span>
            <ChevronDown size={15} aria-hidden="true"/>
          </summary>
          <p>{chapterGuides[tab]}</p>
        </details>}
        {space === "radar" && (
          <Suspense fallback={<p className="v10-note" role="status">
            {ru ? "Открываем рыночный радар…" : "Loading market radar…"}
          </p>}>
            <VetoChartsMarketRadar
              ru={ru}
              interval={context.interval}
              activeSymbol={context.symbol}
              onSelectSymbol={onNavigateSymbol}
            />
          </Suspense>
        )}
        {recoveryLayout&&<div hidden={space!=="charts"||tab!=="context"} data-vcd-intelligence-context>
          <div ref={onMtfTarget} data-vcd-mtf-target/>
          <div ref={onContextTarget} data-vcd-context-target/>
        </div>}
        {(space === "research" || (recoveryLayout&&space==="charts"&&tab==="context")) && (
          <>
            <Suspense fallback={<p className="v10-note" role="status">
              {ru ? "Открываем исследование…" : "Loading research…"}
            </p>}>
              <VetoChartsDecisionDelta
                ru={ru}
                result={context.result}
                interval={context.interval}
                ready={ready}
                onSelectLevel={onSelectLevel}
              />
            </Suspense>
            <Suspense fallback={<p className="v10-note" role="status">
              {ru?"Загрузка моста Intelligence…":"Loading Intelligence evidence bridge…"}
            </p>}>
              <VetoChartsV121EvidenceBridge
                symbol={context.symbol}
                replaying={context.replaying}
                ru={ru}
              />
            </Suspense>
            {context.replaying?<p className="v10-note" role="status">{ru?"Текущая Strategy Lab недоступна в Replay: её данные могут быть позже курсора.":"Current Strategy Lab is unavailable in Replay: its data may postdate the cursor."}</p>:<details className="v118-research-lab" data-v118-research-lab>
              <summary>{ru?"Проверить торговые гипотезы против контроля":"Compare trading hypotheses with a baseline"}</summary>
              <p className="v10-note">{ru?
                "Отдельный исторический эксперимент: фиксированные окна, затраты, контроль BUY & HOLD и Proof Desk. Никаких реальных ордеров.":
                "Separate historical experiment: fixed folds, modeled costs, BUY & HOLD baseline and Proof Desk. No real orders."}</p>
              <Suspense fallback={<p className="v10-note" role="status">{ru?"Загрузка исследовательского модуля…":"Loading research module…"}</p>}>
                <VetoChartsValidationPanel copilotReview={copilotStrategyReview} ru={ru}/>
              </Suspense>
            </details>}
          </>
        )}
        {space === "memory" && (
          <div className="v10-memory">
            {!context.replaying&&<Suspense fallback={<p className="v10-note" role="status">
              {ru ? "Открываем рыночную память…" : "Loading Market Memory…"}
            </p>}>
              <VetoChartsProspectiveMemory context={context} ru={ru} />
            </Suspense>}
            {context.replaying&&<p role="status" className="v10-note">{ru?"Серверный архив скрыт в историческом режиме: более поздние записи могут содержать будущие сведения.":"Server archive hidden in Replay: later records may contain future information."}</p>}
            {!context.replaying&&<label className="v10-note">{ru?"Область локального архива":"Local archive scope"} <select value={memoryScope} onChange={e=>setMemoryScope(e.currentTarget.value==="all"?"all":"current")}><option value="current">{context.symbol} · {context.interval.toUpperCase()}</option><option value="all">{ru?"Все рынки и интервалы":"All markets and intervals"}</option></select></label>}
            <p className="v10-note">
              {ru
                ? "Локальные наблюдения этого браузера. Это не серверный журнал гипотез. Снимок Replay — историческая реконструкция."
                : "Browser-local observations, not a server hypothesis ledger. A replay snapshot is a historical reconstruction."}
            </p>
            <button
              type="button"
              className="v10-action"
              disabled={!ready || storage !== "ready" || context.replaying}
              onClick={() => {
                if (context.replaying || !ready || storage !== "ready") return;
                const capturedAt = Date.now();
                save(
                  [
                    {
                      id: key + ":" + capturedAt + ":" + crypto.randomUUID(),
                      symbol: context.symbol,
                      interval: context.interval,
                      lastClosedAt: context.result.lastCloseTime!,
                      lastPrice: context.result.latestPrice,
                      capturedAt,
                      note: "LOCAL_ONLY" as const,
                      direction: context.result.direction,
                      supports: context.result.supports.map((l) => l.price),
                      resistances: context.result.resistances.map((l) => l.price),
                    },
                    ...saved,
                  ].slice(0, MAX_CHART_MEMORY_OBSERVATIONS),
                );
              }}
            >
              <BookmarkPlus size={15} />
              {ru ? "Сохранить наблюдение" : "Save observation"}
            </button>
            {context.replaying && (
              <p className="v10-note" role="status">
                {ru
                  ? "Replay — реконструкция прошлого, а не наблюдение, записанное тогда. Вернитесь к текущему срезу, чтобы сохранить новое наблюдение."
                  : "Replay reconstructs the past; it was not recorded then. Return to the current slice to save a new observation."}
              </p>
            )}
            {storage === "failed" && (
              <div className="v10-memory-recovery">
                <p role="alert">
                  {ru
                    ? "Локальный архив недоступен или содержит несовместимые записи. Автоматическое изменение отключено; имеющиеся записи не перезаписываются."
                    : "Browser archive is unavailable or contains incompatible records. Automatic changes are disabled; existing records will not be overwritten."}
                </p>
                <button type="button" className="v10-action" onClick={exportRawMemoryBackup}>
                  {ru ? "Скачать исходный архив" : "Download original archive"}
                </button>
              </div>
            )}
            {scopedMemory.length === 0 && (
              <p className="v10-note">
                {ru ? "Нет сохранённых наблюдений для выбранной области." : "No saved observations in this scope."}
              </p>
            )}
            {scopedMemory.map((s) => (
              <article key={s.id}>
                <header>
                  <b>
                    {s.symbol} · {s.interval.toUpperCase()}
                  </b>
                  <button
                    type="button"
                    aria-label={ru ? "Удалить наблюдение" : "Remove observation"}
                    disabled={storage !== "ready"||context.replaying}
                    onClick={() => {if(!context.replaying)save(saved.filter((x) => x.id !== s.id));}}
                  >
                    <X size={14} />
                  </button>
                </header>
                <strong>{fmt(s.lastPrice)}</strong>
                <small>
                  {ru ? "Свеча: " : "Market candle: "}
                  {date(s.lastClosedAt, ru)}
                </small>
                <small>
                  {ru ? "Сохранено: " : "Saved: "}
                  {date(s.capturedAt, ru)}
                </small>
              </article>
            ))}
          </div>
        )}
        {space === "charts" && tab === "overview" && (
          <>
            {!recoveryLayout&&<VetoChartsTradeGuide ru={ru} now={tradeNow}
              onScenarios={() => setTab("scenarios")}/>}
            <div className="v10-thesis" data-bias={ready?context.result.direction:""} data-vcd-market-brief={recoveryLayout?"true":undefined}>
              <span>{recoveryLayout?(context.replaying?(ru?"ИСТОРИЧЕСКИЙ ОБЗОР":"HISTORICAL BRIEF"):(ru?"РЫНОЧНЫЙ ОБЗОР":"MARKET BRIEF")):(ru ? "ПОДТВЕРЖДЁННЫЙ КОНТЕКСТ" : "CONFIRMED CONTEXT")}</span>
              <h3>
                {!ready
                  ? ru
                    ? "Ожидаем данные"
                    : "Awaiting data"
                  : context.result.direction === "UP"
                    ? ru
                      ? "Восходящий уклон"
                      : "Upward bias"
                    : context.result.direction === "DOWN"
                      ? ru
                        ? "Нисходящий уклон"
                        : "Downward bias"
                      : ru
                        ? "Диапазон · неопределённость"
                        : "Range · unresolved"}
              </h3>
              <p>
                {!ready
                  ? ru
                    ? "Свежего непрерывного среза недостаточно для аналитики."
                    : "A fresh contiguous slice is required for analysis."
                  : context.result.direction === "RANGE"
                    ? ru
                      ? "Средние и движение за 20 свечей не подтверждают единое направление."
                      : "Moving averages and the 20-bar move do not confirm one direction."
                    : ru
                      ? "Направление EMA20 / EMA50 согласуется с движением за 20 закрытых свечей. Это описание наблюдений."
                      : "EMA20 / EMA50 agrees with the 20-closed-bar move. This describes observations."}
              </p>
              {recoveryLayout&&<div className="vcd-brief-source"><span>{sourceLabel}</span><small>{context.symbol} · {context.interval.toUpperCase()}</small><small>{ru?"Последнее закрытие":"Last close"} · {context.result.lastCloseTime!=null?date(context.result.lastCloseTime,ru):"—"}</small></div>}
              {recoveryLayout&&briefBehindLatest&&<p className="vcd-brief-scope" data-vcd-brief-scope="latest-not-visible" role="note">{ru?"Обзор относится к последнему закрытию, а не к исторической области на графике.":"This brief describes the latest close, not the historical window visible on the chart."}</p>}
            </div>
            {recoveryLayout&&<MarketTrace context={context} ru={ru} onSelect={onSelect}/>}
            {recoveryLayout&&<nav className="vcd-intelligence-path" data-vcd-intelligence-path aria-label={ru?"Инструменты анализа":"Intelligence workflow"}>
              <button type="button" data-vcd-intelligence-step="aa" aria-current="page" onClick={()=>setTab("overview")}><small>01 · AA</small><strong>{ru?"Автоанализ":"AutoAnalysis"}</strong><span>{ru?"Обзор рынка":"Market brief"}</span></button>
              <button type="button" data-vcd-intelligence-step="ac" onClick={()=>setTab("structure")}><small>02 · AC</small><strong>AutoCharts</strong><span>{ru?"Уровни и структура":"Levels & structure"}</span></button>
              <button type="button" data-vcd-intelligence-step="ma" onClick={()=>setTab("context")}><small>03 · MA</small><strong>{ru?"Контекст рынка":"Market context"}</strong><span>{ru?"Доп. исследования":"Further research"}</span></button>
              <button type="button" data-vcd-intelligence-step="ai" onClick={()=>setTab("ask")}><small>04 · AI</small><strong>Ask VETO</strong><span>{ru?"Вопрос по срезу":"Ask about this slice"}</span></button>
            </nav>}
            {recoveryLayout&&<div className="vcd-brief-next"><strong>{ru?"Что изменит вывод":"What changes the conclusion"}</strong><p>{ru?"Новое подтверждённое закрытие и пересчёт структуры. Уровни ниже — наблюдаемые границы, не торговая команда.":"A newly verified close and recalculated structure. Boundaries below are observations, not trading instructions."}</p></div>}
            {recoveryLayout&&<details className="vcd-market-brief-guide"><summary>{ru?"Условия и торговые ограничения":"Conditions and trading limitations"}</summary>            <VetoChartsTradeGuide ru={ru} now={tradeNow}
              onScenarios={() => setTab("scenarios")}/></details>}
            <dl className="v10-context-metrics">
              <div>
                <dt>RSI 14</dt>
                <dd>{ready ? fmt(context.result.rsi14) : "—"}</dd>
              </div>
              <div>
                <dt>ATR 14</dt>
                <dd>{ready ? fmt(context.result.atr14) : "—"}</dd>
              </div>
              <div>
                <dt>{ru ? "Свечи" : "Bars"}</dt>
                <dd>{context.result.rows.length}</dd>
              </div>
            </dl>
            {volatility && <details data-vcd-volatility-evidence="true">
              <summary>{ru ? "Волатильность" : "Volatility"} · {volatilityLabel}</summary>
              <dl className="v10-context-metrics">
                <div><dt>NATR 14</dt><dd>{fmt(volatility.normalizedAtr14Pct)}%</dd></div>
                <div><dt>{ru ? "RV 20 свечей" : "RV 20 bars"}</dt><dd>{fmt(volatility.realized20Pct)}%</dd></div>
                <div><dt>{ru ? "Пред. 20 свечей" : "Previous 20 bars"}</dt><dd>{fmt(volatility.previousRealized20Pct)}%</dd></div>
              </dl>
              <p className="v10-note">{ru ? "Два непересекающихся окна закрытых доходностей. RV не годовая; расширение ≥1,5×, сжатие ≤2/3×. Описание, не прогноз." : "Two disjoint closed-return windows. RV is not annualized; expansion ≥1.5×, compression ≤2/3×. Descriptive, not predictive."}</p>
            </details>}
            {volumeActivity && <details data-vcd-volume-evidence="true">
              <summary>{ru ? "Объём" : "Volume"} · {volumeActivityLabel}</summary>
              <dl className="v10-context-metrics">
                <div><dt>RVOL 20</dt><dd>{volumeActivity.relativeVolume === null ? "—" : fmt(volumeActivity.relativeVolume)+"×"}</dd></div>
                <div><dt>{ru ? "Объём свечи" : "Bar volume"}</dt><dd>{fmt(volumeActivity.lastBaseVolume)}</dd></div>
                <div><dt>{ru ? "Среднее 20" : "Prior 20 mean"}</dt><dd>{fmt(volumeActivity.priorMeanBaseVolume)}</dd></div>
              </dl>
              <p className="v10-note">{ru ? "Базовый объём закрытой свечи относительно предыдущих 20. Повышенный ≥2×, низкий ≤0,5×. Не глубина стакана и не торговый сигнал." : "Closed bar base volume versus prior 20 bars. Elevated ≥2×, low ≤0.5×. Not order-book depth or a trading signal."}</p>
            </details>}
            {priceVolume && <details data-vcd-price-volume={priceVolume.state}>
              <summary>{ru ? "Цена и объём" : "Price and volume"} · {priceVolumeLabel}</summary>
              <dl className="v10-context-metrics">
                <div><dt>{ru ? "Цена · 20 свечей" : "Price · 20 bars"}</dt><dd>{fmt(priceVolume.priceChangePct)}%</dd></div>
                <div><dt>{ru ? "Знаковая доля объёма" : "Signed volume share"}</dt><dd>{priceVolume.signedVolumeShare===null?"—":fmt(priceVolume.signedVolumeShare*100)+"%"}</dd></div>
              </dl>
              <p className="v10-note">{ru ? "Знак объёма определяется изменением закрытия. Это приближение OBV, а не CVD, поток агрессивных ордеров или прогноз. Пороги: 0,2% цены и 10% доли." : "Volume sign follows close direction. OBV-style proxy, not CVD, aggressor flow or prediction. Deadbands: 0.2% price and 10% share."}</p>
            </details>}
            <div className="v10-section-label">
              {ru ? "БЛИЖАЙШИЕ ГРАНИЦЫ" : "NEAREST BOUNDARIES"}
            </div>
            {(!recoveryLayout||ready)&&(["resistance_zone", "support_zone"] as const).map((kind) => {
              const obj = context.objects
                .filter((o) => o.kind === kind)
                .sort(
                  (a, b) =>
                    Math.abs(a.price - context.result.latestPrice!) -
                    Math.abs(b.price - context.result.latestPrice!),
                )[0];
              return obj ? row(obj) : null;
            })}
            {recoveryLayout&&!ready&&<p className="v10-note" role="status">{ru?"Границы скрыты до подтверждения источника.":"Boundaries withheld until the source is verified."}</p>}
            <div className="v10-section-label">{ru ? "ПОСЛЕДНЕЕ СОБЫТИЕ" : "LATEST EVENT"}</div>
            {(!recoveryLayout||ready)&&context.objects
              .filter((o) => o.kind === "structure_event")
              .sort((a, b) => b.confirmedAt - a.confirmedAt)
              .slice(0, 1)
              .map(row)}
            {(!recoveryLayout||ready)&&!context.objects.some((o) => o.kind === "structure_event") && (
              <p className="v10-note">
                {ru
                  ? "Подтверждённый BOS в доступном срезе не найден."
                  : "No confirmed BOS found in this slice."}
              </p>
            )}
            <button type="button" className="v10-action" onClick={() => setTab("ask")}>
              <MessageSquare size={15} />
              {ru ? "Исследовать с VETO" : "Explore with VETO"}
              <ArrowUpRight size={14} />
            </button>
          </>
        )}
        {space === "charts" && tab === "structure" && (
          <>
            {selected && v95Rationale.availability==="OK" && (
              <section className="v95-structure-preview" data-v95-selected={selected.id}
                aria-label={ru?"Объяснение выбранного построения":"Selected construction explanation"}>
                <div className="v95-structure-preview-top">
                  <span>{ru?"ПОЧЕМУ VETO НАРИСОВАЛ ЭТО?":"WHY DID VETO DRAW THIS?"}</span>
                  <b data-chart-object-status={objectReview?.state ?? "UNVERIFIED"}>{displayObjectState(selected)}</b>
                </div>
                <strong>{chartObjectLabel(selected,ru)} · {fmt(selected.price)}</strong>
                <p>{v95Rationale.why}</p>
                <button type="button" onClick={()=>setTab("evidence")}>
                  {ru?"Проверить опоры и правило отмены":"Inspect anchors and invalidation"}
                  <ArrowUpRight size={16}/>
                </button>
              </section>
            )}
            <p className="v10-note">
              {ru
                ? "Нажмите на построение: график и Inspector используют один объект и одни опоры."
                : "Select a construction: the canvas and Inspector share the same object and anchors."}
            </p>
            {recoveryLayout&&<div className="vcd-structure-readout"><strong>{!ready?sourceLabel:context.result.direction==="UP"?(ru?"Восходящая структура":"Upward structure"):context.result.direction==="DOWN"?(ru?"Нисходящая структура":"Downward structure"):(ru?"Диапазон":"Range")}</strong><p>{ru?"ПРОБОЙ (BOS) — подтверждённый пробой структуры; СМЕНА? (SHIFT?) — возможная, ещё не подтверждённая смена. HH/HL — более высокие максимумы/минимумы; LH/LL — более низкие.":"BOS is a confirmed structure break; SHIFT? is a candidate shift. HH/HL are higher highs/lows; LH/LL are lower highs/lows."}</p></div>}
            <div className="v10-section-label">{ru ? "ТРЕНДОВЫЕ" : "TRENDLINES"}</div>
            {context.objects.filter((o) => o.kind === "trendline").map(row)}
            <div className="v10-section-label">BOS / SHIFT?</div>
            {context.objects
              .filter((o) => o.kind === "structure_event")
              .sort((a, b) => b.confirmedAt - a.confirmedAt)
              .map(row)}
            <div className="v10-section-label">HH / HL / LH / LL</div>
            {context.objects
              .filter((o) => o.kind === "swing")
              .sort((a, b) => b.confirmedAt - a.confirmedAt)
              .slice(0, 12)
              .map(row)}
            {!context.objects.length && (
              <p className="v10-note">
                {ru ? "Подтверждённые объекты отсутствуют." : "No confirmed objects available."}
              </p>
            )}
          </>
        )}
        {space === "charts" && tab === "evidence" && (onCopyEvidence || onExportEvidence) && (
          <details className="vc-chart-evidence-actions vcd-evidence-export"><summary>{ru?"Экспорт доказательств":"Evidence export"}</summary>
            {onCopyEvidence && <button className="v10-action" type="button" disabled={!ready} onClick={onCopyEvidence}>
              <Copy size={15} aria-hidden="true"/>{ru ? "Копировать" : "Copy"}</button>}
            {onExportEvidence && <button className="v10-action" type="button" disabled={!ready} onClick={onExportEvidence}>
              <Download size={15} aria-hidden="true"/>{ru ? "Скачать JSON" : "Download JSON"}</button>}
          </details>
        )}
        {space === "charts" &&
          tab === "evidence" &&
          (selected ? (
            <>
              <div className="v10-evidence-hero" data-evidence-passport={selected.id}>
                <span>{selected.kind.toUpperCase()}</span>
                <h3>{chartObjectLabel(selected, ru)}</h3>
                <strong>{fmt(selected.price)}</strong>
                <small data-chart-object-status={objectReview?.state ?? "UNVERIFIED"}>{displayObjectState(selected)}</small>
              </div>
              <section className="v95-object-explanation"
                data-v95-rationale-status={v95Rationale.availability}
                aria-label={ru?"Почему VETO построил объект":"Why VETO drew this object"}>
                <div className="v95-explanation-kicker">
                  <Info size={16} aria-hidden="true"/>
                  {ru?"ПОЧЕМУ VETO НАРИСОВАЛ ЭТО?":"WHY DID VETO DRAW THIS?"}
                </div>
                <p className="v95-explanation-main">{v95Rationale.why}</p>
                {v95Rationale.availability==="OK"&&<>
                  <strong className="v95-explanation-state">{v95Rationale.confirmation}</strong>
                  <div className="v95-explanation-evidence">
                    <span>{ru?"ПРОВЕРЯЕМЫЕ ОСНОВАНИЯ":"INSPECTABLE BASIS"}</span>
                    <ul>{v95Rationale.evidence.map((evidence,i)=>
                      <li key={i}>{evidence}</li>
                    )}</ul>
                  </div>
                </>}
                <p className="v95-explanation-boundary">{v95Rationale.uncertainty}</p>
              </section>
              {objectReview && (
                <section className="veto-final-evidence-review"
                  data-veto-object-review
                  data-veto-review-state={objectReview.state}
                  aria-label={ru ? "Временная применимость построения" : "Construction validity in time"}>
                  <div className="veto-final-evidence-review__eyebrow">
                    <Clock3 size={15} aria-hidden="true"/>
                    <span>{ru ? "СРОК ПРИМЕНИМОСТИ · ЗАКРЫТЫЕ СВЕЧИ" : "VALIDITY WINDOW · CLOSED BARS"}</span>
                  </div>
                  <strong role="status" aria-live="polite">{objectReview.state === "REPLAY_ONLY"
                    ? (ru ? "Только исторический срез" : "Historical slice only")
                    : objectReview.state === "REVIEW_DUE"
                    ? (ru ? "Пора проверить следующий закрытый бар" : "Next closed-bar review is due")
                    : objectReview.state === "BOUND_TO_SLICE"
                    ? (ru ? "Статус относится только к этому срезу" : "Status applies only to this slice")
                    : (ru ? "Актуальность объекта не подтверждена" : "Object currency is unverified")}</strong>
                  <dl>
                    <div><dt>{ru ? "ПОСЛЕДНЯЯ ДОСТУПНАЯ СВЕЧА" : "LAST AVAILABLE CLOSED BAR"}</dt>
                      <dd>{objectReview.lastClosedAtMs != null
                        ? date(objectReview.lastClosedAtMs, ru) : "—"}</dd></div>
                    <div><dt>{ru ? "СЛЕДУЮЩАЯ ПЛАНОВАЯ ПРОВЕРКА" : "NEXT SCHEDULED REVIEW"}</dt>
                      <dd>{objectReview.nextExpectedCloseAtMs != null
                        ? date(objectReview.nextExpectedCloseAtMs, ru)
                        : (ru ? "Не подтверждена" : "Unverified")}</dd></div>
                  </dl>
                  <p>{objectReview.state === "REPLAY_ONLY"
                    ? (ru ? "Time Machine ограничена выбранными историческими свечами. Будущая свеча и её результат не используются."
                          : "Time Machine is limited to this historic candle prefix. Future bars and outcomes are not used.")
                    : objectReview.state === "REVIEW_DUE"
                    ? (ru ? "Расчётная граница следующей свечи наступила. Пока источник не подтвердит новый закрытый бар, текущий статус линии не перепроверен."
                          : "The next bar boundary has passed. Until the source confirms a new closed bar, this construction has not been rechecked.")
                    : objectReview.state === "BOUND_TO_SLICE"
                    ? (ru ? "Время следующей свечи расчётное, не подтверждённое наблюдение. При новом закрытом баре требуется повторный анализ."
                          : "Next-bar time is an estimate, not a recorded observation. Recompute when a new closed bar arrives.")
                    : (ru ? "Нет достаточного подтверждения времени или источника. Статус нельзя считать действующим live-сигналом."
                          : "Time or source evidence is insufficient. Do not interpret this state as a live signal.")}</p>
                </section>
              )}
              <dl className="v11-passport-summary">
                <div>
                  <dt>{ru ? "ПОДТВЕРЖДЕНИЕ" : "CONFIRMATION"}</dt>
                  <dd>{date(selected.confirmedAt, ru)}</dd>
                </div>
                <div>
                  <dt>{ru ? "ИСТОЧНИК" : "SOURCE"}</dt>
                  <dd>{selected.source}</dd>
                </div>
              </dl>
              <p className="v10-note">{describeChartObject(selected, ru).conclusion}</p>
              {selected.kind === "structure_event" && selected.anchors.length === 2 && (
                <section
                  className="v10-structure-proof"
                  data-structure-proof={selected.state}
                  aria-label={ru ? "Доказательство события структуры" : "Structure-event evidence"}
                >
                  <div className="v10-structure-proof-step">
                    <span>01 · {ru ? "ПОДТВЕРЖДЁННЫЙ SWING" : "CONFIRMED SWING"}</span>
                    <strong>{fmt(selected.anchors[0]!.price)}</strong>
                    <small>
                      {ru ? "Опора известна с " : "Pivot known since "}
                      {date(selected.anchors[0]!.confirmedAt, ru)}
                    </small>
                  </div>
                  <div className="v10-structure-proof-step">
                    <span>02 · {ru ? "ЗАКРЫТИЕ ЗА ГРАНИЦЕЙ" : "CLOSE BEYOND BOUNDARY"}</span>
                    <strong>{fmt(selected.anchors[1]!.price)}</strong>
                    <small>{date(selected.confirmedAt, ru)}</small>
                  </div>
                  <p>
                    {selected.state === "CANDIDATE"
                      ? ru
                        ? "SHIFT? означает кандидата на изменение структуры, а не подтверждённый разворот."
                        : "SHIFT? is a candidate structure change, not a confirmed reversal."
                      : ru
                        ? "BOS — наблюдаемое закрытие за ранее подтверждённым swing, а не прогноз продолжения."
                        : "BOS is an observed close beyond a previously confirmed swing, not a continuation forecast."}
                  </p>
                  {eventStudy && (
                    <div
                      className="v10-structure-study-actions"
                      role="group"
                      aria-label={
                        ru ? "Исследовать BOS/SHIFT исторически" : "Examine BOS/SHIFT in replay"
                      }
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onAction({
                            type: "event_study",
                            objectId: selected.id,
                            phase: "before",
                            contextKey: key,
                          })
                        }
                      >
                        <Clock3 size={13} />
                        {ru ? "До события" : "Before event"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAction({
                            type: "event_study",
                            objectId: selected.id,
                            phase: "at",
                            contextKey: key,
                          })
                        }
                      >
                        <Clock3 size={13} />
                        {ru ? "На подтверждении" : "At confirmation"}
                      </button>
                    </div>
                  )}
                  {!eventStudy && (
                    <small
                      className="v10-structure-study-unavailable"
                      data-event-study-status="UNAVAILABLE"
                    >
                      {ru
                        ? "Историческое сравнение недоступно: подтверждение опоры, непрерывность свечей или достаточная история не проверены. VETO не подставляет отсутствующие данные."
                        : "Historical comparison unavailable: pivot confirmation, adjacent bars or sufficient history are unverified. VETO does not fill missing evidence."}
                    </small>
                  )}
                </section>
              )}
              <div className="v10-section-label">{ru ? "РЕАЛЬНЫЕ ОПОРЫ" : "OBSERVED ANCHORS"}</div>
              {selected.anchors.map((a, i) => (
                <button
                  type="button"
                  className="v10-anchor-row"
                  key={a.time}
                  onClick={() => onAction({ type: "replay", time: a.confirmedAt, contextKey: key })}
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>
                    <strong>{fmt(a.price)}</strong>
                    <small>{date(a.time, ru)}</small>
                    <small>
                      {ru ? "Подтверждена: " : "Confirmed: "}
                      {date(a.confirmedAt, ru)}
                    </small>
                  </span>
                  <Clock3 size={14} />
                </button>
              ))}
              <div className="v10-section-label">
                {ru ? "ПРАВИЛО НАРУШЕНИЯ" : "INVALIDATION RULE"}
              </div>
              <p className="v10-note">{describeChartObject(selected, ru).invalidation}</p>
              <div className="v10-evidence-actions">
                <button
                  type="button"
                  className="v10-action"
                  onClick={() =>
                    onAction({ type: "replay", time: selected.confirmedAt, contextKey: key })
                  }
                >
                  <Clock3 size={14} />
                  {ru ? "К моменту формирования" : "Replay formation"}
                </button>
                <button type="button" className="v10-action" onClick={onAskObject}>
                  <MessageSquare size={14} />
                  {ru ? "Спросить об объекте" : "Ask about object"}
                </button>
              </div>
              <details className="v10-provenance">
                <summary>{ru ? "Источник и метод расчёта" : "Source & calculation"}</summary>
                <dl>
                  <dt>ID</dt>
                  <dd>{selected.id}</dd>
                  <dt>{ru ? "Источник" : "Source"}</dt>
                  <dd>{selected.source}</dd>
                  <dt>{ru ? "Временной срез" : "As of"}</dt>
                  <dd>{date(selected.asOf, ru)}</dd>
                  <dt>{ru ? "Алгоритм" : "Algorithm"}</dt>
                  <dd>
                    {selected.algorithm}
                    <br />
                    {selected.algorithmVersion}
                    <br />
                    {Object.entries(selected.parameters).map(([name, value]) => (
                      <span key={name}>
                        {name}: {typeof value === "number" ? fmt(value) : value}
                        <br />
                      </span>
                    ))}
                  </dd>
                  <dt>{ru ? "Выбор для отображения" : "Display salience"}</dt>
                  <dd>
                    {ru
                      ? "Актуальность, число опор, структура, близость к цене, качество. Это не вероятность исхода."
                      : "Recency, anchor count, structure, proximity and quality. Not an outcome probability."}
                  </dd>
                </dl>
              </details>
              <p className="v10-note">{describeChartObject(selected, ru).limitation}</p>
            </>
          ) : (
            <section className="veto-final-evidence-default" data-veto-evidence-default
              data-source-ready={ready ? "true" : "false"}
              aria-label={ru ? "Доказательства текущего среза графика" : "Evidence for the current chart slice"}>
              <header className="veto-final-evidence-default__header">
                <span>VETO / EVIDENCE · CHART CONTEXT</span>
                <h3>{ru ? "Что подтверждают данные сейчас" : "What the data can establish now"}</h3>
                <p>{ru
                  ? "Доступный срез рынка — без обязательного выбора линии. Отдельные построения и их опоры можно проверить ниже."
                  : "The available market slice, without needing to select a line. Inspect individual constructions and their anchors below."}</p>
              </header>
              <div className="veto-final-evidence-default__status" role="status">
                <ShieldCheck size={17} aria-hidden="true"/>
                <div>
                  <strong>{ready && typeof context.result.lastCloseTime === "number" &&
                    Number.isFinite(context.result.lastCloseTime)
                      ? (ru ? "Закрытые свечи доступны для анализа" : "Closed candles available for analysis")
                      : (ru ? "Доказательства пока не подтверждены" : "Evidence is not available yet")}</strong>
                  <small>{ru ? "Источник / состояние: " : "Source / state: "}{context.result.status}
                    {" · "}{context.replaying
                      ? (ru ? "Историческая реконструкция" : "Historical reconstruction")
                      : (ru ? "Текущий срез" : "Current chart slice")}</small>
                </div>
              </div>
              <dl className="veto-final-evidence-default__facts">
                <div><dt>{ru ? "РЫНОК" : "MARKET"}</dt><dd>{context.symbol}</dd></div>
                <div><dt>{ru ? "ТАЙМФРЕЙМ" : "TIMEFRAME"}</dt><dd>{context.interval.toUpperCase()}</dd></div>
                <div><dt>{ru ? "ПОСЛЕДНЯЯ ЗАКРЫТАЯ СВЕЧА" : "LAST CLOSED CANDLE"}</dt>
                  <dd>{ready && typeof context.result.lastCloseTime === "number" &&
                    Number.isFinite(context.result.lastCloseTime)
                      ? date(context.result.lastCloseTime, ru) : "—"}</dd></div>
                <div><dt>{ru ? "СВЕЧЕЙ В СРЕЗЕ" : "CANDLES IN SLICE"}</dt>
                  <dd>{ready ? context.result.rows.length : "—"}</dd></div>
              </dl>
              <p className="veto-final-evidence-default__boundary">
                {ru
                  ? "Наличие свечей не доказывает торгового преимущества, прогноз, реальную цену исполнения или разрешение открыть сделку. При неполных данных VETO не создаёт доказательства."
                  : "Available candles do not prove a trading edge, prediction, executable price or permission to trade. Missing evidence is never invented."}
                {context.replaying
                  ? (ru ? " Воспроизведение не является ранее записанным прогнозом." :
                      " Replay is not a previously recorded forecast.")
                  : ""}
              </p>
              <div className="veto-final-evidence-default__objects">
                <div>
                  <strong>{ru ? "Проверить конкретное построение" : "Inspect a specific construction"}</strong>
                  <small>{ru ? "Источники и опоры · открыть паспорт" : "Sources and anchors · open passport"}</small>
                </div>
                {ready && context.objects
                  .filter(object=>object.state!=="CANDIDATE" &&
                    object.state!=="BROKEN" && object.confirmedAt<=context.asOf)
                  .sort((a,b)=>b.confirmedAt-a.confirmedAt || a.id.localeCompare(b.id))
                  .slice(0,5)
                  .map(object=><button type="button" key={object.id}
                    onClick={()=>onSelect(object.id)}>
                    <span>{chartObjectLabel(object,ru)}</span>
                    <small>{date(object.confirmedAt,ru)}</small>
                    <ChevronRight size={16} aria-hidden="true"/>
                  </button>)}
                {(!ready || !context.objects.some(object=>
                  object.state!=="CANDIDATE" && object.state!=="BROKEN" &&
                  object.confirmedAt<=context.asOf)) &&
                  <p>{ru
                    ? "Подтверждённых построений в этом срезе нет. Выберите другой срез или дождитесь проверяемых данных."
                    : "No confirmed constructions for this slice. Select another slice or wait for verifiable observations."}</p>}
              </div>
            </section>
          ))}
        {!recoveryLayout&&<>{space === "charts" && tab === "scenarios" && scenarioLab}
        <div hidden={space !== "charts" || tab !== "scenarios"}
          style={{ display: space === "charts" && tab === "scenarios" ? undefined : "none" }}>{scenarioWatch}</div></>}
        {space === "charts" && tab === "ask" && (
          <>
            {recoveryLayout&&<div className="vt-mode" role="group" aria-label={ru?"Контекст запроса":"Question context"}>
              <button type="button" aria-pressed={!pinnedSnapshot} onClick={()=>pinContextView(null)}>{ru?"За графиком":"Follow chart"}</button>
              <button type="button" aria-pressed={!!pinnedSnapshot} disabled={!pinnedSnapshot&&(!ready||context.replaying||!keyLevelsSource)} onClick={()=>{
                if(pinnedSnapshot)pinContextView(null);
                else if(ready&&keyLevelsSource&&!context.replaying)pinContextView({owner:copilotOwnerKey,chart:{...context,replaying:true},source:keyLevelsSource});
              }}>{ru?"Закрепить срез":"Pin snapshot"}</button>
              {decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"])&&<a href={ru?"/veto-ai?lang=ru":"/veto-ai"} referrerPolicy="no-referrer" title={ru?"Открыть VETO AI без передачи графика":"Open VETO AI without this chart"}>{ru?"Отдельно":"Independent"} <ArrowUpRight size={13}/></a>}
            </div>}
            {pinnedSnapshot?<><div className="vt-focus-chip"><strong>{pinnedSnapshot.chart.symbol} · {pinnedSnapshot.chart.interval.toUpperCase()}</strong>
              <span>{pinnedSnapshot.source}</span><time>{date(pinnedSnapshot.chart.result.lastCloseTime!,ru)}</time></div>
              <EvidenceQuestions context={pinnedSnapshot.chart} source={pinnedSnapshot.source} ru={ru}/></>:<>
            {recoveryLayout&&<div className="vt-focus-chip">
              <span>{keyLevelsSource?.split("/")[0]} · {context.symbol} · {context.interval.toUpperCase()}</span>
              <span>{context.replaying?"Replay":sourceLabel}</span>
              {control?.point?<time>{ru?"Свеча":"Candle"} · {date(control.point,ru)}</time>:context.result.lastCloseTime&&<time>{date(context.result.lastCloseTime,ru)}</time>}
            </div>}
            <form
              className="v10-composer"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                submitAndReveal(input,"scroll");
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={350}
                aria-label={ru ? "Вопрос о графике" : "Question about chart"}
                placeholder={ru ? "Спросить о графике…" : "Ask about the chart…"}
              />
              <button type="submit" disabled={!input.trim()} aria-label={ru ? "Отправить" : "Send"}
                onPointerDown={(event) => event.preventDefault()}>
                <ArrowUpRight size={19} />
              </button>
            </form>
            {control&&<ActionReceipts control={control} ru={ru}/>}
            <div className="v11-copilot-context" data-copilot-context>
              {!recoveryLayout&&<strong>
                {context.symbol} · {context.interval}
              </strong>}
              <span>
                {context.visibleWindow?.bars ?? "—"} {ru ? "видимых свечей" : "visible bars"}
                {context.activeScenarioId
                  ? ru
                    ? " · сценарий выбран"
                    : " · scenario selected"
                  : ""}
              </span>
              <button type="button" onClick={onFullscreen}>
                {ru ? "Развернуть анализ" : "Expand analysis"}
              </button>
            </div>
            {open&&rangeRequested&&<section className="vcp-action-preview" data-veto-range-report aria-label={ru?"Анализ выбранного диапазона":"Selected range analysis"}>
              <strong>{ru?"SELECT & ASK · Выбранный диапазон":"SELECT & ASK · Selected range"}</strong>
              {rangeReport?<><small>{context.symbol} · {context.interval} · {rangeSource} · {context.replaying?"REPLAY":"CLOSED BARS"}</small><small>{date(rangeReport.first,ru)} — {date(rangeReport.last,ru)}</small>
                <p>{ru?"Свечей":"Bars"}: {rangeReport.count} · {ru?"Изменение от открытия A до закрытия B":"A open → B close"}: {rangeReport.changePct.toFixed(2)}%</p>
                <dl className="veto-range-metrics"><dt>OPEN</dt><dd>{fmt(rangeReport.open)}</dd><dt>HIGH</dt><dd>{fmt(rangeReport.high)}</dd><dt>LOW</dt><dd>{fmt(rangeReport.low)}</dd><dt>CLOSE</dt><dd>{fmt(rangeReport.close)}</dd><dt>{ru?"Размах High/Low":"High/low span"}</dt><dd>{rangeReport.spanPct.toFixed(2)}%</dd><dt>{ru?"Объём · базовые единицы":"Volume · base units"}</dt><dd>{fmt(rangeReport.volume)}</dd><dt>{ru?"Реализованная волатильность":"Realized volatility"}</dt><dd>{rangeReport.realizedPct.toFixed(3)}%</dd><dt>{ru?"Рост / падение / равенство":"Up / down / flat"}</dt><dd>{rangeReport.up} / {rangeReport.down} / {rangeReport.flat}</dd><dt>{ru?"Подтверждённые локальные экстремумы H/L":"Confirmed local pivots H/L"}</dt><dd>{rangeReport.confirmedHighs} / {rangeReport.confirmedLows}</dd></dl>
                <details data-veto-range-structure>
                  <summary>{ru?"Структура диапазона · BOS / SHIFT?":"Range structure · BOS / SHIFT?"}</summary>
                  {rangeReport.structure===null?<p role="status">{ru?`Для структурных событий нужно не менее ${MIN_CHART_STRUCTURE_BARS} закрытых свечей внутри A–B.`:`Structure events require at least ${MIN_CHART_STRUCTURE_BARS} closed bars inside A–B.`}</p>:<>
                    <p>{ru?"Последние локальные swing-метки":"Latest local swing labels"}: {rangeReport.structure.latestSwingState==="UNAVAILABLE"?(ru?"Недоступны":"Unavailable"):rangeReport.structure.latestSwingState}</p>
                    <small>{ru?"Начальная сторона структуры определяется заново в A–B. До 12 последних событий; BOS — наблюдаемое пересечение закрытием подтверждённого swing с порогом по локальной волатильности (ATR; на первых 14 свечах — ценовой порог). SHIFT? — кандидат, не подтверждённый разворот.":"Structure direction starts afresh within A–B. Up to 12 latest events; BOS is an observed close crossing a confirmed swing with a local volatility threshold (ATR; price-based fallback on the first 14 bars). SHIFT? is a candidate, not a confirmed reversal."}</small>
                    {rangeReport.structure.events.length===0?<p>{ru?"В диапазоне нет событий по этой методике.":"No events in this range under this methodology."}</p>:<ol>{rangeReport.structure.events.map(e=><li key={e.kind+":"+e.time+":"+e.pivotTime}>
                      <strong>{e.kind.replace("SHIFT_CANDIDATE_","SHIFT? ")}</strong> · {date(e.time,ru)}
                      <dl className="veto-range-metrics"><dt>{ru?"Закрытие":"Close"}</dt><dd>{fmt(e.close)}</dd><dt>{ru?"Пробитый swing":"Broken swing"}</dt><dd>{fmt(e.pivotPrice)}</dd><dt>{ru?"Порог":"Threshold"}</dt><dd>{e.tolerance===null?"—":fmt(e.tolerance)}</dd></dl>
                      <small>{ru?"Swing":"Swing"}: {date(e.pivotTime,ru)} · {ru?"Подтверждён":"Confirmed"}: {date(e.pivotConfirmedAt,ru)}</small>
                      {rangeSource&&<><VetoExactCandleEvidence bar={e.evidence?.pivot??null} source={rangeSource} ru={ru} onNavigate={onNavigateRangeEvidence?bar=>onNavigateRangeEvidence(rangeReport.scope,bar):undefined} label={ru?"Свеча swing":"Swing candle"}/><VetoExactCandleEvidence bar={e.evidence?.confirmation??null} source={rangeSource} ru={ru} onNavigate={onNavigateRangeEvidence?bar=>onNavigateRangeEvidence(rangeReport.scope,bar):undefined} label={ru?"Свеча подтверждения swing":"Swing confirmation candle"}/><VetoExactCandleEvidence bar={e.evidence?.event??null} source={rangeSource} ru={ru} onNavigate={onNavigateRangeEvidence?bar=>onNavigateRangeEvidence(rangeReport.scope,bar):undefined} label={ru?"Свеча пробоя":"Break candle"}/></>}
                    </li>)}</ol>}
                    {rangeReport.structure.failedBreaks.length>0&&<><strong>{ru?"Последующие возвраты за swing":"Subsequent returns through swing"}</strong><small>{ru?"До 12 наблюдений; возврат в пределах трёх закрытых свечей после события.":"Up to 12 observations; return within three closed bars after the event."}</small><ol>{rangeReport.structure.failedBreaks.map(e=><li key={e.direction+":"+e.breakTime+":"+e.time}>{e.direction} · {date(e.breakTime,ru)} → {date(e.time,ru)} · {ru?"Закрытие":"Close"} {fmt(e.close)} / swing {fmt(e.pivotPrice)}{rangeSource&&<><VetoExactCandleEvidence bar={e.breakCandle} source={rangeSource} ru={ru} onNavigate={onNavigateRangeEvidence?bar=>onNavigateRangeEvidence(rangeReport.scope,bar):undefined} label={ru?"Свеча пробоя":"Break candle"}/><VetoExactCandleEvidence bar={e.returnCandle} source={rangeSource} ru={ru} onNavigate={onNavigateRangeEvidence?bar=>onNavigateRangeEvidence(rangeReport.scope,bar):undefined} label={ru?"Свеча возврата":"Return candle"}/></>}</li>)}</ol></>}
                  </>}
                </details>
                <small>{ru?"Только свечи A–B; локальный экстремум требует три свечи с каждой стороны внутри диапазона. Волатильность — корень суммы квадратов лог-доходностей закрытий, без годового пересчёта. Не прогноз и не серверная аттестация.":"A–B bars only; local pivots need three bars on either side within the range. Volatility is the square root of summed squared close-to-close log returns, not annualized. Not a forecast or server attestation."}</small></>:<p role="status">{ru?"Диапазон недоступен. Нужны 2–200 последовательных закрытых свечей с подтверждёнными границами.":"Range unavailable. Requires 2–200 contiguous closed bars with verified endpoints."}</p>}
              <small>{ru?"Обычные вопросы ниже используют полный активный срез, не только диапазон. Выделение не передаётся внешнему AI.":"Ordinary questions below use the full active slice, not just the range. Selection is not sent to external AI."}</small>
              {onClearRange&&<button type="button" onClick={onClearRange}>{ru?"Снять выделение":"Clear selection"}</button>}
            </section>}
            {open&&["BTC","ETH","SOL"].includes(context.symbol)&&decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"])&&<div className="vcp-action-preview" data-veto-copilot-ai-handoff>
              <a className="v10-action" href={chartAiAssetHref(context.symbol,ru?"ru":"en")??undefined} referrerPolicy="no-referrer">{ru?"Продолжить в VETO AI · только актив":"Continue in VETO AI · asset only"} <ArrowUpRight size={14} aria-hidden="true"/></a>
              <small>{ru?"Отдельное исследование. Срез, Replay, рисунки и личный контекст не передаются.":"Separate research session. Snapshot, Replay, drawings and private context are not transferred."}</small>
            </div>}
            {open&&copilotProjection&&<details ref={copilotModesDetails} className="vsi-tool-group" data-vsi-tool-group="ai">
              <summary><span>{ru?"VETO AI · Режимы исследования":"VETO AI · Research modes"}</span><small>{ru?"Следовать · Закрепить · Отдельно":"Follow · Pin · Independent"}</small></summary>
              <div className="vsi-tool-content">
            {open&&copilotProjection&&<Suspense fallback={<small role="status">{ru?"Загрузка панели…":"Loading panel…"}</small>}><VetoCopilotModes key={copilotOwnerKey+":"+(context.replaying?"replay":"live")+":"+copilotPointNonce} snapshot={copilotProjection} ru={ru} replaying={context.replaying}/></Suspense>}
              </div>
            </details>}
            {open&&context.replaying&&copilotProjection?.status==="READY_LOCAL"&&<Suspense fallback={null}><VetoCopilotHistorical key={copilotProjection.sliceKey} context={context} projection={copilotProjection} ru={ru}/></Suspense>}
            {open&&sentinelMode!=="Clean"&&sentinelPreviewEnabled(import.meta.env)&&copilotProjection?.status==="READY_LOCAL"&&!context.replaying&&copilotProjection.focus===null&&<details className="vcp-action-preview" data-veto-sentinel-preview key={copilotOwnerKey+":"+copilotProjection.sliceKey}>
              <summary>VETO SENTINEL · {ru?"Исследовательский предпросмотр":"Research preview"}</summary>
              <Suspense fallback={null}><VetoSentinelResearchPanel projection={copilotProjection} report={null} ru={ru} mode={sentinelMode} requested={["LCX","PDI","LVI","SRI"]} maxAgeMs={15000}/></Suspense>
              <small>{ru?"Авторизованный архив ещё не подключён.":"Authorized archive is not connected yet."}</small>
            </details>}
            {context.replaying && (
              <div className="v23-ask-historical-context" data-v23-ask-historical-context
                data-as-of={context.result.lastCloseTime ?? ""}
                data-closed-bars={context.result.rows.length}>
                <Clock3 size={16} aria-hidden="true"/>
                <div>
                  <strong>{ru ? "ВОПРОС ПО ИСТОРИЧЕСКОМУ СРЕЗУ" : "HISTORICAL SNAPSHOT QUESTION"}</strong>
                  <span>{context.result.lastCloseTime != null
                    ? date(context.result.lastCloseTime,ru)
                    : "—"} · {context.result.rows.length} {ru ? "закрытых свечей" : "closed candles"}</span>
                  <small>{ru ? "Ответ только по доступным данным к курсору; это не сохранённый прошлый прогноз." :
                    "Answers use evidence available by this cursor, not a past-issued forecast."}</small>
                </div>
              </div>
            )}
            <div className="v10-assistant-mode">
              <span /> {ru?"Анализ данных":"Evidence Assistant"}{" "}
              <small>
                {ru ? "Режим правил · LLM не подключена" : "Rule-based mode · LLM not connected"}
              </small>
            </div>
            {selected && (
              <button
                type="button"
                className="v10-selected-context"
                onClick={() => setTab("evidence")}
              >
                {ru ? "Контекст: " : "Context: "}
                {chartObjectLabel(selected, ru)}
                <ArrowUpRight size={12} />
              </button>
            )}
            {open&&copilotProjection?.status==="READY_LOCAL"&&selected&&<Suspense fallback={null}>
              {onCopilotDrawing&&<VetoCopilotDrawing projection={copilotProjection} ru={ru} onAccept={onCopilotDrawing}/>}
              <VetoCopilotAction key={key+":selected-highlight"} raw={{type:"highlight",objectId:selected.id,contextKey:key}} context={context} ru={ru} onAction={onAction}/>
              {selected.kind==="structure_event"&&<VetoCopilotAction key={key+":selected-event"} raw={{type:"event_study",objectId:selected.id,phase:"at",contextKey:key}} context={context} ru={ru} onAction={onAction}/>}
            </Suspense>}
            <details className="vsi-tool-group vsi-quick-questions" data-vsi-tool-group="quick">
            <summary className="v46-ask-suggestions-label">
              {ru ? "Быстрые вопросы к текущему срезу" : "Quick questions for this chart snapshot"}
            </summary>
            <div className="v10-prompts">
              {levelToPin&&<button type="button" onClick={()=>{
                if(!canEvaluateLocalChartWatch(context.result,context.interval,Date.now()))return;
                setPinSession({scope:pinScope,level:levelToPin});
                revealAskAnswer.current="focus";
                submit(selectedLevelQuestion(ru),levelToPin);
              }}>{ru?"Закрепить уровень для проверки":"Pin level for review"}</button>}
              {pinReview&&<small role="status" data-pinned-observer-state={pinReview.state}>{ru?"Локальная проверка · ":"Session review · "}{({WAITING:ru?"Ожидание":"Waiting",ONE_CLOSE:ru?"Одно закрытие":"One close",CONFIRMED:ru?"Условие выполнено":"Condition met",STALE:ru?"Срез устарел":"Stale snapshot",UNAVAILABLE:ru?"Доказательства недоступны":"Evidence unavailable"} as const)[pinReview.state]}{pinReview.confirmedAt!==null?" · "+new Date(pinReview.confirmedAt+1).toISOString():""} · {activePinArchive?.state==="READY"&&activePinArchive.level===pinnedLevel?(ru?"Сохранено в этом браузере":"Saved in this browser"):(ru?"Не сохранено":"Not saved")}</small>}
              {pinReview&&activePinChange&&<small data-pinned-evidence-change={activePinChange} role="status">{ru?"История проверки · ":"Review history · "}{({
                FIRST_CHECK:ru?"Первичная проверка":"First check",UNCHANGED:ru?"Без изменений":"Unchanged",EXTENDED:ru?"Новые проверенные свечи":"Additional verified candles",
                STATE_CHANGED:ru?"Условие изменилось":"Condition changed",REVISED:ru?"Ранее проверенные данные изменились":"Previously checked data changed",
                CLOCK_REGRESSION:ru?"Срез старше предыдущего":"Snapshot older than previous",UNAVAILABLE:ru?"Проверка недоступна":"Review unavailable",
                RECOVERED:ru?"Доказательства снова доступны":"Evidence available again",DIFFERENT_HYPOTHESIS:ru?"Другая гипотеза":"Different hypothesis"
              } as const)[activePinChange]} · {ru?"Только текущая сессия":"Session only"}</small>}
              {pinnedLevel&&!context.replaying&&<>
                <button type="button" disabled={!ready||(selected!=null&&selected.id!==pinnedLevel.watch.id)} onClick={()=>submitAndReveal(selectedLevelQuestion(ru),"focus")}>{selectedLevelQuestion(ru)} · {pinnedLevel.watch.threshold}</button>
                <button type="button" onClick={()=>setPinSession(null)}>{ru?"Снять закрепление":"Unpin level"}</button>
                {activePinArchive?.state==="READY"&&activePinArchive.level!==pinnedLevel&&<button type="button" onClick={()=>persistPin(pinnedLevel)}>{activePinArchive.level?(ru?"Заменить сохранённую гипотезу":"Replace saved hypothesis"):(ru?"Сохранить гипотезу":"Save hypothesis")}</button>}
              </>}
              {activePinArchive?.state==="READY"&&activePinArchive.level&&<button type="button" onClick={()=>persistPin(null)}>{ru?"Удалить сохранённую гипотезу":"Delete saved hypothesis"}</button>}
              {activePinArchive?.state==="BLOCKED"&&<small role="alert">{ru?"Хранилище недоступно или изменилось в другой вкладке. Перезагрузите страницу; прежние записи не перезаписаны.":"Storage unavailable or changed in another tab. Reload; previous records were not overwritten."}</small>}
              {(ru
                ? [
                    "Покажи сильные уровни",
                    "Почему это построение?",
                    "Где BOS?",
                    "Что может опровергнуть анализ?",
                    "Включи Fibonacci",
                    "Открой Replay",
                    "Какие есть альтернативные сценарии?",
                    "Что видно в текущем окне?",
                    "Что VETO говорил раньше?",
                  ]
                : [
                    "Show key levels",
                    "Why this construction?",
                    "Show BOS",
                    "What contradicts the analysis?",
                    "Enable Fibonacci",
                    "Open replay",
                    "What are the alternative scenarios?",
                    "What is in the visible window?",
                    "What did VETO record before?",
                  ]
              ).map((q) => (
                <button type="button" key={q} onClick={() => submitAndReveal(q,"focus")}>
                  {q}
                </button>
              ))}
            </div>
            </details>
            <div className="v10-transcript vsi-native-transcript" ref={askTranscriptRef} aria-live="polite">
              {visibleTurns.length === 0 && (
                <p className="v10-note">
                  {ru
                    ? "Ответ использует текущий актив, таймфрейм, срез и выбранный объект. Явные команды меняют график."
                    : "Answers use this asset, timeframe, slice and selected object. Explicit commands can change the chart."}
                </p>
              )}
              {visibleTurns.map((turn) => (
                <article key={turn.id} tabIndex={-1} data-vsi-turn-phase={turn.phase} data-vsi-reveal={revealId===turn.id?"true":undefined} aria-busy={turn.phase==="PENDING"}>
                  <small>{turn.answer.snapshot.symbol} · {turn.answer.snapshot.interval.toUpperCase()} · {date(turn.answer.snapshot.asOf,ru)}</small>
                  <div className="v10-question">{turn.question}</div>
                  <div className="vsi-answer-state"><span aria-hidden="true"/>{turn.phase==="PENDING"?(ru?"Запрос архива":"Archive request"):turn.phase==="RECEIVED"?(ru?"Ответ архива получен":"Archive response received"):turn.phase==="UNAVAILABLE"?(ru?"Архив недоступен":"Archive unavailable"):(ru?"Локальный ответ":"Local answer")}</div>
                  <strong>{turn.answer.conclusion}</strong>
                  {turn.phase!=="PENDING"&&<>
                  <h4>{ru ? "Доказательства" : "Evidence"}</h4>
                  {turn.answer.evidence.map((line, j) => (
                    <p key={j}>{line}</p>
                  ))}
                  <h4>{ru ? "Ограничения" : "Limitations"}</h4>
                  <p>{turn.answer.limitations}</p>
                  {turn.answer.evidenceIds.map((id) => (
                    <button
                      type="button"
                      className="v10-citation"
                      disabled={turn.answer.contextKey !== key || !ready}
                      key={id}
                      onClick={() => onSelect(id)}
                    >
                      {ru ? "Источник: " : "Evidence: "}
                      {context.objects.find((o) => o.id === id)
                        ? chartObjectLabel(
                            context.objects.find((o) => o.id === id)!,
                            ru,
                          )
                        : id}
                      <ArrowUpRight size={11} />
                    </button>
                  ))}
                  {turn.keyLevels&&onApplyKeyLevels&&<button type="button" className="v10-action" data-veto-key-levels-apply disabled={!ready||turn.keyLevels.scope!==keyLevelsScope||turn.keyLevels.contextKey!==key} onClick={()=>onApplyKeyLevels(turn.keyLevels!)}>{ru?"Показать уровни на графике":"Show levels on chart"} <ArrowUpRight size={12}/></button>}
                  {turn.answer.contextKey !== key || !ready ? (
                    <small className="v10-stale-answer">
                      {ru
                        ? "Предыдущий срез; действия отключены."
                        : "Previous slice; actions disabled."}
                    </small>
                  ) : (
                    turn.answer.action && (copilotProjection ? <Suspense fallback={<small role="status">{ru?"Загрузка действия…":"Loading action…"}</small>}><VetoCopilotAction key={key+":"+turn.id} raw={turn.answer.action} context={context} ru={ru} onAction={onAction}/></Suspense> : (
                      <button
                        type="button"
                        className="v10-action"
                        onClick={() => onAction(turn.answer.action!)}
                      >
                        {ru ? "Выполнить действие на графике" : "Apply chart action"}
                        <ArrowUpRight size={12} />
                      </button>
                    ))
                  )}
                  </>}
                  <small>
                    {turn.answer.snapshot.symbol} · {turn.answer.snapshot.interval} ·{" "}
                    {date(turn.answer.snapshot.asOf, ru)} · {turn.answer.tool}
                  </small>
                </article>
              ))}
            </div>

            {open&&copilotProjection&&<section className="vsi-tools" aria-label={ru?"Инструменты CoPilot":"CoPilot tools"}>
              <h3>{ru?"Инструменты CoPilot":"CoPilot tools"}</h3>
            <details className="vsi-tool-group" data-vsi-tool-group="evidence">
              <summary><span>{ru?"Объединённые доказательства":"Combined evidence"}</span><small>{ru?"AC · AA · MA / EYE":"AC · AA · MA / EYE"}</small></summary>
              <div className="vsi-tool-content">
            {open&&copilotProjection&&<Suspense fallback={null}><VetoCopilotEyeContext key={copilotOwnerKey+":"+key} projection={copilotProjection} context={context} ru={ru} onReference={onFusionReference} onAskFusion={()=>submitAndReveal(ru?"Объединённые доказательства AC + AA + MA":"Explain combined evidence AC + AA + MA","focus")}/></Suspense>}
              </div>
            </details>
            <details className="vsi-tool-group" data-vsi-tool-group="research">
              <summary><span>{ru?"Исследование и сценарии":"Research & scenarios"}</span><small>{ru?"Сессия · сценарии · слепые зоны":"Session · scenarios · blind spots"}</small></summary>
              <div className="vsi-tool-content">
            {open&&copilotProjection&&<Suspense fallback={null}><VetoCopilotResearchSession key={copilotOwnerKey} context={context} projection={copilotProjection} ru={ru} onMemory={()=>onSpace("memory")}/></Suspense>}
            {open&&copilotProjection&&<Suspense fallback={null}><VetoCopilotScenarioComparison context={context} projection={copilotProjection} ru={ru}/></Suspense>}
            {open&&copilotProjection&&<Suspense fallback={null}><VetoCopilotBlindSpots context={context} projection={copilotProjection} ru={ru}/></Suspense>}
              </div>
            </details>
            <details className="vsi-tool-group" data-vsi-tool-group="observer">
              <summary><span>{ru?"Observer и наблюдения":"Observer & watches"}</span><small>{ru?"Локальные сессии продолжаются в свёрнутом виде":"Active local sessions continue while collapsed"}</small></summary>
              <div className="vsi-tool-content">
            {open&&copilotProjection&&<Suspense fallback={null}><VetoCopilotObserver key={copilotOwnerKey} context={context} projection={copilotProjection} ru={ru}/></Suspense>}
            {open&&copilotProjection&&<Suspense fallback={null}><VetoCopilotWatchIntent key={copilotOwnerKey} projection={copilotProjection} replaying={context.replaying} ru={ru}/></Suspense>}
              </div>
            </details>
              {!context.replaying&&copilotProjection.status==="READY_LOCAL"&&<>
            <details className="vsi-tool-group" data-vsi-tool-group="archive">
              <summary><span>{ru?"Отдельные исследования":"Independent research"}</span><small>{ru?"Council · Strategy Lab":"Council · Strategy Lab"}</small></summary>
              <div className="vsi-tool-content">
            {open&&!context.replaying&&copilotProjection?.status==="READY_LOCAL"&&<details className="vcp-action-preview" data-veto-copilot-council key={copilotOwnerKey+":"+copilotProjection.sliceKey}>
              <summary>{ru?"Research Council · архив":"Research Council · archive"}</summary>
              <small>{ru?"Отдельные архивные исследования VETO AI/EYE. Текущий график и локальная сессия не передаются. HELIX Paper и Strategy Lab не объединяются с результатами совета автоматически.":"Independent VETO AI/EYE archived research. The current chart and local session are not transmitted. HELIX Paper and Strategy Lab are not automatically merged with Council results."}</small>
              <Suspense fallback={null}><CopilotCouncilArchive ru={ru}/></Suspense>
            </details>}
            {open&&!context.replaying&&copilotProjection?.status==="READY_LOCAL"&&<div className="vcp-action-preview"><strong>Strategy Intelligence</strong><small>{ru?"Отдельный исторический эксперимент. Рынок и издержки выбираются в лаборатории, контекст текущего графика не передаётся.":"Independent historical experiment. Choose market and costs in the lab; current chart context is not transmitted."}</small><button type="button" onClick={()=>onSpace("research")}>{ru?"Открыть Strategy Lab":"Open Strategy Lab"}</button></div>}
              </div>
            </details>
              </>}
            </section>}
            </>}
          </>
        )}
      </div>
      <footer className="v10-panel-footer">
        <span>
          {context.replaying
            ? ru
              ? "ИСТОРИЧЕСКАЯ РЕКОНСТРУКЦИЯ"
              : "HISTORICAL RECONSTRUCTION"
            : ru
              ? "ПОСЛЕДНЯЯ ЗАКРЫТАЯ СВЕЧА"
              : "LAST CLOSED CANDLE"}
        </span>
        <small>{context.result.lastCloseTime ? date(context.result.lastCloseTime, ru) : "—"}</small>
      </footer>
    </aside></>
  );
}
