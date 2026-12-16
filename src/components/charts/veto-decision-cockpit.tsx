import { DecisionPath } from "./veto-terminal-insights";
import { useLayoutEffect,useMemo,useRef,useState } from "react";
import {chartVenueForSymbol} from "@/domain/chart-venue-capabilities";
import {createPortal} from "react-dom";
import { ArrowDownRight, ArrowUpRight, Clock3, Shield } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { type AutoChartInterval } from "@/domain/auto-chart-analysis";
import { type ChartContext } from "@/domain/chart-intelligence";
import { displayChartScenarios,chartScenarioDisplayConditions,isScenarioAtClosedSnapshot,challengeChartScenario,scenarioChallengeLabel,type ChartScenario } from "@/domain/chart-scenarios";
import { cockpitReadout } from "@/domain/veto-cockpit-readout";
import { evaluateChartSetup, summarizeHypothesisLifecycle, captureHypothesisRevision, compareHypothesisRevisions, type HypothesisRevisionReceipt, chartSetupAutopsy, chartSetupPlan, chartSetupExcursion, cockpitTimeframe, cockpitTimeframeCurrent, cockpitMtfReceiptCurrent, cockpitMtfScope, summarizeCockpitTimeframes, summarizeCockpitActivity, COCKPIT_MTF_INTERVALS, trackChartSetup, type TrackedChartSetup } from "@/domain/chart-decision-cockpit";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { VetoChartHistoricalProof } from "./veto-chart-historical-proof";
import { VetoCockpitObservations } from "./veto-cockpit-observations";
import "./veto-decision-cockpit.css";

const intervalSet = COCKPIT_MTF_INTERVALS;
const utc = (ms: number) => new Date(ms).toISOString().slice(5, 16).replace("T", " ") + " UTC";
const directionLabel = { UP: ["Восходящий", "Uptrend"], DOWN: ["Нисходящий", "Downtrend"], RANGE: ["Диапазон", "Range"] };
const eventLabel = {
  ORIGIN: ["Сценарий взят под наблюдение", "Observation started"],
  FIRST_CLOSE: ["Первое закрытие за уровнем", "First close beyond the level"],
  BREAK_FAILED: ["Закрытие вернулось за уровень", "Price closed back through the level"],
  TWO_CLOSES: ["Два последовательных закрытия", "Two consecutive closes"],
  OPPOSITE_LEVEL: ["Закрытие пересекло уровень отмены", "Close crossed the invalidation level"],
  HORIZON: ["Истёк горизонт наблюдения", "Observation window ended"],
};
type Frame = { interval: AutoChartInterval; view: ReturnType<typeof cockpitTimeframe> };

/** Remount only the observation session when its identity changes. Ordinary
 * closed-bar updates must retain the tracked hypothesis and revision history. */
export function VetoDecisionCockpit(props:Parameters<typeof ScopedDecisionCockpit>[0]){
 const {context,historyOwner,spot}=props;
 const sessionKey=JSON.stringify([historyOwner,context.symbol,context.interval,spot,context.replaying]);
 return <ScopedDecisionCockpit key={sessionKey} {...props}/>;
}
function ScopedDecisionCockpit({ onInterval, context, marketReady, candidates, sliceKey, spot, ru, onScenario, onEvidence, onPlan, onPaper, onWatch, onTrackOpened, now:parentNow, historyOwner, recoveryLayout=false,mtfTarget=null }: {
  onInterval?:(interval:AutoChartInterval)=>void;
  recoveryLayout?:boolean;
  mtfTarget?:HTMLDivElement|null;
  historyOwner: string | null;
  context: ChartContext;
  marketReady: boolean;
  candidates: readonly ChartScenario[];
  sliceKey: string;
  spot: boolean;
  ru: boolean;
  now: number;
  onScenario: (candidate: ChartScenario) => void;
  onEvidence: (id: string) => void;
  onPlan: (entry: number, stop: number, target: number, side: "LONG" | "SHORT") => void;
  onPaper?: (candidate: ChartScenario) => void;
  onWatch?: (candidate: ChartScenario) => void;
  onTrackOpened?:()=>void;
}) {
  const pick = (pair: readonly [string, string]) => pair[ru ? 0 : 1];
  const [tracked, setTracked] = useState<TrackedChartSetup | null>(null);
  const [timeframes, setTimeframes] = useState<{ scope:string; asOf: number; observedAt: number; frames: Frame[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [mtfNow,setMtfNow]=useState<number|null>(null);
  const now=mtfNow??parentNow;
  const mtfRequest=useRef<AbortController|null>(null);
  const available = marketReady && context.result.status === "READY";
  const currentTrack = context.replaying ? null : tracked;
  const evaluation = currentTrack && evaluateChartSetup(currentTrack, context, available);
  const lifecycle=currentTrack&&evaluation?summarizeHypothesisLifecycle(currentTrack,evaluation):null;
  const receipt=useMemo(()=>currentTrack?captureHypothesisRevision(currentTrack,context,available):null,[currentTrack,context,available]);
  const revisionPrevious=useRef<HypothesisRevisionReceipt|null>(null);
  const [revision,setRevision]=useState<{identity:string;change:ReturnType<typeof compareHypothesisRevisions>}|null>(null);
  useLayoutEffect(()=>{
    const previous=revisionPrevious.current;
    revisionPrevious.current=receipt;
    if(!receipt||!previous||previous.identity!==receipt.identity){setRevision(null);return;}
    const change=compareHypothesisRevisions(previous,receipt);
    if(change.kind!=="UNCHANGED")setRevision({identity:receipt.identity,change});
  },[receipt]);
  const revisionLabels={DIFFERENT_HYPOTHESIS:["Другая гипотеза","Different hypothesis"],CLOCK_REGRESSION:["Срез старше предыдущего","Older cutoff"],EVIDENCE_CONFLICT:["Конфликт исходных данных","Source evidence conflict"],INSUFFICIENT:["Недостаточно доказательств","Insufficient evidence"],RECOVERED:["Данные восстановлены","Evidence recovered"],EVIDENCE_REVISED:["Свечи пересмотрены","Candle evidence revised"],STATE_CHANGED:["Состояние изменилось","State changed"],EVIDENCE_EXTENDED:["Новые закрытые свечи","Closed evidence extended"],UNCHANGED:["Без изменений","Unchanged"]} as const;
  const autopsy=useMemo(()=>currentTrack?chartSetupAutopsy(currentTrack,context,available):null,[currentTrack,context,available]);
  const autopsyLabels={INVALIDATED_AFTER_CONFIRMATION:["Отмена после подтверждения","Invalidated after confirmation"],INVALIDATED_BEFORE_CONFIRMATION:["Отмена до подтверждения","Invalidated before confirmation"],EXPIRED_AFTER_CONFIRMATION:["Истечение после подтверждения","Expired after confirmation"],EXPIRED_UNCONFIRMED:["Истечение без подтверждения","Expired without confirmation"]} as const;
  const lifecycleLabels={WAITING:["Ожидание","Waiting"],ACTIVE:["Проверяется","Active"],CHALLENGED:["Оспорена","Challenged"],CONFIRMED:["Условие подтверждено","Condition confirmed"],INVALIDATED:["Опровергнута","Invalidated"],EXPIRED:["Истекла","Expired"],INSUFFICIENT:["Недостаточно данных","Insufficient evidence"]} as const;
  const plan = available && currentTrack && evaluation && chartSetupPlan(currentTrack, evaluation);
  const excursion = currentTrack && evaluation && chartSetupExcursion(currentTrack, evaluation, context);
  const last = context.result.lastCloseTime;
  const orderedCases = displayChartScenarios(candidates.filter(item=>isScenarioAtClosedSnapshot(item,last)),sliceKey);
  const scenarioReviews=useMemo(()=>new Map(candidates.filter(item=>item.state==="CONDITIONAL").map(item=>[item.id,challengeChartScenario(context,item)])),[context,candidates]);
  const primary = orderedCases.find(item => item.category === "PRIMARY");
  const readout = cockpitReadout({
    available, replaying: context.replaying, spot,
    primaryDirection: primary?.state === "CONDITIONAL" ? primary.direction : null,
    trackedDirection: currentTrack?.scenario.direction ?? null,
    evaluationState: evaluation?.state,
    hasConditional: orderedCases.length>0,
  });
  const long = readout.side === "up";
  const status = readout.label;
  const waiting = readout.phase === "watch" || readout.phase === "wait";
  // WATCH is a market hypothesis. The independent trade-admission HUD may still
  // say WAIT even after the price-only SETUP confirms: these are not competing orders.
  const authorityExplanation = readout.phase === "watch" || readout.phase === "confirming"
    ? pick(["Условие ещё не подтверждено. Нужны два последовательных закрытия за уровнем. Допуск к сделке проверяется отдельно (VETO WAIT).",
            "WATCH means an unconfirmed scenario under observation. The main VETO WAIT is correct: no trade is confirmed. Two candle closes are required; trade authorization is separate."])
    : readout.phase === "confirmed"
      ? pick(["Условие на графике подтверждено. Это не ордер: риск и допуск к исполнению проверяются отдельно.",
              "SETUP confirms the chart condition only. It is not an order: risk and execution approval remain separate."])
      : null;
  const explanation = !available ? pick(["Ожидаем проверенные закрытые свечи выбранного рынка.", "Waiting for verified closed bars for this market."])
    : evaluation?.evidenceIssue ? pick(["Исходные свечи изменились или выпали из окна. Требуется новая проверка.", "Original bars changed or left the window. Start a fresh observation."])
      : evaluation && evaluation.events.length > 1
        ? pick(eventLabel[evaluation.events.at(-1)!.reason] as [string, string])
        : waiting ? pick(["Для подтверждения нужны два последовательных закрытия за уровнем.", "Confirmation needs two consecutive closes beyond the level."])
          : pick(["Проверенного направленного сценария пока нет.", "No verified directional case is available."]);
  const mtfScope=cockpitMtfScope(context.symbol,context.interval,sliceKey,spot,historyOwner);
  useLayoutEffect(()=>{
    setLoading(false);setTimeframes(null);setMtfNow(null);
    return ()=>{
      const retired=mtfRequest.current;mtfRequest.current=null;retired?.abort();
    };
  },[mtfScope,context.asOf,context.replaying,available]);
  // The chart clock ticks every 15s; a just-completed MTF receipt must not wait
  // for that older clock. Refresh only while a receipt exists, including on focus.
  useLayoutEffect(()=>{
    if(!timeframes)return;
    const tick=()=>setMtfNow(Date.now());
    tick();
    const timer=window.setInterval(tick,1000);
    window.addEventListener("focus",tick);
    document.addEventListener("visibilitychange",tick);
    return ()=>{window.clearInterval(timer);window.removeEventListener("focus",tick);document.removeEventListener("visibilitychange",tick);};
  },[timeframes]);
  const tied = !!timeframes && timeframes.scope===mtfScope && timeframes.asOf === context.asOf && cockpitMtfReceiptCurrent(timeframes.observedAt,now);
  const currentFrames=tied?timeframes.frames.map(frame=>({...frame,view:frame.view&&cockpitTimeframeCurrent(frame.view.close,frame.interval,now)?frame.view:null})):[];
  const mtfSummary = summarizeCockpitTimeframes(currentFrames);
  const mtfActivity = summarizeCockpitActivity(currentFrames,now);
  const mtfLabels = {
    CONFLICT: ["Таймфреймы расходятся по направлению.", "Measured timeframes conflict."],
    INCOMPLETE: ["Недостаточно данных для общего вывода.", "Incomplete evidence; no alignment claim."],
    ALIGNED_UP: ["Все пять интервалов восходящие.", "All five intervals show upward direction."],
    ALIGNED_DOWN: ["Все пять интервалов нисходящие.", "All five intervals show downward direction."],
    RANGE: ["Все пять интервалов в диапазоне.", "All five intervals show range conditions."],
    MIXED: ["Направление и диапазон смешаны.", "Directional and range conditions are mixed."],
  } as const;

  async function loadTimeframes() {
    if (!available || context.replaying || mtfRequest.current) return;
    const controller=new AbortController();mtfRequest.current=controller;
    setLoading(true);
    const asOf = Date.now();
    const source=chartVenueForSymbol(context.symbol);
    const venue=source==="BINANCE_SPOT"?"binance-spot":source==="BINANCE_USDM"?"binance-usdm":"hyperliquid";
    // Race even a transport that ignores AbortSignal. A deadline preserves
    // completed frames; retirement prevents publication of the whole batch.
    const cancelled=new Promise<null>(resolve=>controller.signal.addEventListener("abort",()=>resolve(null),{once:true}));
    const deadline=window.setTimeout(()=>controller.abort(),7_000);
    try{
      const frames = await Promise.all(intervalSet.map(async interval => {
        try {
          const rows = interval === context.interval ? context.result.rows
            : await Promise.race([fetchCandles(context.symbol, interval, 96, controller.signal),cancelled]);
          return { interval, view: rows===null?null:cockpitTimeframe(rows, interval, asOf,venue) };
        } catch {
          return { interval, view: null };
        }
      }));
      if(mtfRequest.current!==controller)return;
      setMtfNow(Date.now());
      setTimeframes({ scope:mtfScope, asOf: context.asOf, observedAt: asOf, frames });
    }finally{
      window.clearTimeout(deadline);
      if(mtfRequest.current===controller){mtfRequest.current=null;setLoading(false);}
    }
  }

  const mtf=available && !context.replaying && <div className="vdc-mtf" data-mtf-receipt={loading?"loading":tied?"current":timeframes?"expired":"idle"}>
          <div className="vdc-row"><b>{pick(["Контекст таймфреймов", "Timeframe context"])}</b>
            <button type="button" disabled={loading} onClick={() => void loadTimeframes()}>
              {loading ? pick(["Загрузка…", "Loading…"]) : pick(["Проверить 5 интервалов", "Check 5 intervals"])}</button></div>
          {timeframes && !tied && <p>{pick(["Срез от предыдущего закрытия. Обновите интервалы.", "Previous snapshot. Refresh intervals."])}</p>}
          {tied&&onInterval&&<div className="vt-intervals" role="group" aria-label={pick(["Выбрать график","Open timeframe"])}>
            {currentFrames.map(f=><button key={f.interval} type="button" aria-pressed={context.interval===f.interval} disabled={!f.view} data-direction={f.view?.direction} onClick={()=>onInterval(f.interval)}>
              {f.interval.toUpperCase()}<span>{f.view?.direction==="UP"?"↗":f.view?.direction==="DOWN"?"↘":f.view?"→":"—"}</span>
            </button>)}
          </div>}
          {timeframes && tied && <ul>{currentFrames.map(frame => <li key={frame.interval} data-mtf-interval={frame.interval}>
            <b>{frame.interval.toUpperCase()}</b> · {frame.view?.direction
              ? pick(directionLabel[frame.view.direction] as [string, string]) + " · " + utc(frame.view.close)
              : pick(["Нет свежих данных", "Fresh data unavailable"])}
            {frame.view && <>
              <small>S {formatVetoPrice(frame.view.support)} · R {formatVetoPrice(frame.view.resistance)} · ATR {formatVetoPrice(frame.view.atr)}</small>
              {frame.view.volatility&&<small>NATR 14 {frame.view.volatility.normalizedAtr14Pct.toPrecision(4)}% · RV 20 {frame.view.volatility.realized20Pct.toPrecision(4)}% · {pick(["не годовая","not annualized"])}</small>}
              {frame.view.volumeActivity&&<small>RVOL 20 {frame.view.volumeActivity.relativeVolume===null?"—":frame.view.volumeActivity.relativeVolume.toPrecision(4)+"×"}</small>}
              <small>{pick(["Структура: ", "Structure: "])}{frame.view.swingState ?? "—"}</small>
              {frame.view.latestEvent && <small>{frame.view.latestEvent.kind.replaceAll("_"," ")} · {utc(frame.view.latestEvent.time)}</small>}
              {frame.view.latestFailure && <small>{pick(["Неудавшийся пробой", "Failed break"])} {frame.view.latestFailure.direction === "UP" ? "↑" : "↓"} · {utc(frame.view.latestFailure.time)}</small>}
            </>}
          </li>)}</ul>}
          {tied && timeframes && <div data-mtf-summary={mtfSummary.state}>
            <p role="status">{pick(mtfLabels[mtfSummary.state])} · {mtfSummary.covered}/{mtfSummary.total}</p>
            <small>↑ {mtfSummary.counts.UP} · ↓ {mtfSummary.counts.DOWN} · ↔ {mtfSummary.counts.RANGE}</small>
            <div data-mtf-activity={mtfActivity.volatilityState}>
              <small>{pick(["Волатильность: покрытие","Volatility coverage"])} {mtfActivity.volatilityCovered}/{mtfActivity.total} · {pick(["расширение","expanding"])} {mtfActivity.volatility.EXPANDING} · {pick(["сжатие","compressing"])} {mtfActivity.volatility.COMPRESSING}</small>
              <small>{pick(["Объём: покрытие","Volume coverage"])} {mtfActivity.volumeCovered}/{mtfActivity.total} · {pick(["повышенный","elevated"])} {mtfActivity.volume.ELEVATED} · {pick(["низкий","low"])} {mtfActivity.volume.LOW}</small>
              <p>{pick(["Каждый интервал сравнивается со своей базой. Общий рынок, не независимые подтверждения. Объём не равен ликвидности.","Each interval uses its own baseline. Same market, not independent confirmations. Volume is not liquidity."])}</p>
            </div>
            <p>{pick(["Единое время проверки: ", "Shared evaluation time: "])}{utc(timeframes.observedAt)} · {pick(["Не торговый сигнал.", "Not a trade signal."])}</p>
          </div>}
        </div>;
  const scenarioCards=(available||recoveryLayout) && <div className="vdc-cases" data-vcd-scenario-cards={recoveryLayout?"true":undefined}>
          {(recoveryLayout?(available?orderedCases:[]):candidates).map(item => {const review=scenarioReviews.get(item.id);return <article key={item.id} data-scenario-category={item.category}>
            <div className="vdc-row"><b>{recoveryLayout&&(item.category==="PRIMARY"?"A · ":"B · ")}{recoveryLayout?(item.category==="PRIMARY"?pick(["Основной","Primary"]):pick(["Альтернативный","Alternative"])):item.direction === "ABOVE" ? pick(["Бычий", "Bull"]) : pick(["Медвежий", "Bear"])}</b>
              {recoveryLayout?<small>{item.direction==="ABOVE"?pick(["Выше","Above"]):pick(["Ниже","Below"])}</small>:primary?.id === item.id && <small>{pick(["Основной по структуре", "Primary by structure"])}</small>}</div>
            <p className={recoveryLayout?"vcd-case-condition":undefined}>{recoveryLayout&&<small>{pick(["Подтверждение","Confirmation"])} </small>}<span>{recoveryLayout?(chartScenarioDisplayConditions(item)?.confirmationOperator??"—"):(item.direction === "ABOVE" ? "↑" : "↓")} {formatVetoPrice(item.trigger)}</span> · {pick(["2 закрытия", "2 closes"])}</p>
            <p className={recoveryLayout?"vcd-case-invalidation":undefined}>{pick(["Отмена", "Invalidation"])} · <span>{recoveryLayout?(chartScenarioDisplayConditions(item)?.invalidation!=null?`${chartScenarioDisplayConditions(item)!.invalidationOperator} ${formatVetoPrice(chartScenarioDisplayConditions(item)!.invalidation)}`:pick(["Граница не установлена","Boundary unavailable"])):formatVetoPrice(item.invalidation)}</span></p>
            {recoveryLayout&&<small data-cockpit-condition-authority>{pick(["Гипотеза · не торговый допуск","Hypothesis · no trade authorization"])}</small>}
            {recoveryLayout&&<p data-cockpit-horizon>{pick(["Горизонт наблюдения", "Observation horizon"])} · {item.horizonBars} {pick(["закрытых свечей", "closed bars"])}</p>}
            {review&&<details data-scenario-challenge={review.state}>
              <summary>{pick(["Проверка гипотезы","Scenario challenge"])} · {review.issues.length}</summary>
              {review.issues.length>0?<ul>{review.issues.map(issue=><li key={issue}>{scenarioChallengeLabel(issue,ru)}</li>)}</ul>:<small>{pick(["Противоречий по этим правилам не найдено; подтверждения сделки нет.","No conflict under these rules; no trade confirmation."])}</small>}
              {review.alternative&&<small>{pick(["Альтернативное условие","Alternative condition"])} · {review.alternative.direction==="ABOVE"?">":"<"} {formatVetoPrice(review.alternative.trigger)} · {pick(["2 закрытия","2 closes"])}</small>}
            </details>}
            <div className="vdc-actions">
              <button type="button" onClick={() => onScenario(item)}>{pick(["Показать на графике", "Show on chart"])}</button>
              {item.evidenceObjectId && <button type="button" onClick={() => onEvidence(item.evidenceObjectId!)}>{pick(["Основание", "Evidence"])}</button>}
              {onPaper && !context.replaying && <button type="button" onClick={() => onPaper(item)}>
                {pick(["Открыть Paper Review", "Open Paper review"])}</button>}
              {recoveryLayout&&onWatch&&!context.replaying&&<button type="button" data-cockpit-watch-setup onClick={()=>onWatch(item)}>{pick(["Настроить наблюдение", "Set up Watch"])}</button>}
              {!context.replaying && <button type="button" aria-pressed={currentTrack?.scenario.id===item.id} onClick={() => {
                if(currentTrack?.scenario.id===item.id){onTrackOpened?.();return;}
                const next = trackChartSetup(context, item, sliceKey);
                if (next){setTracked(next);onTrackOpened?.();}
              }}>{currentTrack?.scenario.id===item.id?pick(["Под наблюдением", "Tracking"]):pick(["Отслеживать", "Track setup"])}</button>}
              {recoveryLayout&&onWatch&&!context.replaying&&<small className="vdc-observation-scope">{pick(["Отслеживание — в этой вкладке. Настройка наблюдения — отдельное условие.", "Track observes in this tab. Watch opens a separate condition setup."])}</small>}
            </div>
          </article>;})}
          {recoveryLayout&&(!available||orderedCases.length===0)&&<p className="vdc-empty-conditions" role="status">{pick(["Подтверждённых условий пока нет.","No verified conditions available."])}</p>}
          {available&&context.result.direction === "RANGE" && <article>
            <b>{pick(["Диапазон", "Range"])}</b>
            <p>{pick(["Структура не даёт преимущества одной стороне.", "The measured structure favors neither side."])}</p>
          </article>}
        </div>;
  return <section className="vdc" data-decision-cockpit data-market-state={status}
    data-decision-phase={readout.phase} data-direction={readout.side}
    data-trade-authorized="false" aria-label="VETO Decision Cockpit">
    <details open={recoveryLayout?true:undefined}>
      <summary onClick={recoveryLayout?event=>event.preventDefault():undefined}>
        <span className="vdc-heading"><b>{pick(["Панель решений","Decision Cockpit"])}</b>
          <small>{context.symbol} · {context.interval.toUpperCase()}{context.replaying ? " · Replay" : ""}</small></span>
        {!recoveryLayout&&<span className="vdc-direction-rail" aria-label={pick(["Режим анализа, не торговая команда", "Research readout, not a trading command"])}>
          <span data-readout-pill="wait" data-active={readout.phase === "wait"}
            data-available={available && !context.replaying}>WAIT</span>
          <span data-readout-pill="long" data-active={readout.side === "up"}
            data-available={available && !context.replaying}>
            {spot ? "BUY" : "LONG"}</span>
          <span data-readout-pill="short" data-active={readout.side === "down"}
            data-available={available && !context.replaying}>
            {spot ? "SELL" : "SHORT"}</span>
        </span>}
        <strong className="vdc-state" data-side={readout.side}
          data-phase={readout.phase} role="status" aria-live="polite"
          title={authorityExplanation ?? undefined}>
          {readout.phase === "confirmed" && (long
            ? <ArrowUpRight size={15} aria-hidden/> : <ArrowDownRight size={15} aria-hidden/>)}
          {recoveryLayout&&readout.phase==="watch" ? (readout.side==="up"?pick(["Выше уровня","Watch above"]):readout.side==="down"?pick(["Ниже уровня","Watch below"]):pick(["Ожидание","Watch"])) : status}
        </strong>
      </summary>
      <div className="vdc-body">
        {recoveryLayout&&<DecisionPath ru={ru} hasCase={available&&!!orderedCases.length}
          hasEvidence={available&&orderedCases.some(c=>c.evidenceObjectId&&context.objects.some(o=>o.id===c.evidenceObjectId))}
          observing={!!currentTrack} outcome={lifecycle&&["CONFIRMED","INVALIDATED","EXPIRED"].includes(lifecycle.state)?lifecycle.state:undefined}/>}
        {authorityExplanation && <div className="vdc-authority-note" data-cockpit-authority-note role="note">
          <strong>{pick(["VETO · НАБЛЮДЕНИЕ, НЕ СДЕЛКА", "VETO · OBSERVATION, NOT AN ORDER"])}</strong>
          <span>{authorityExplanation}</span>
        </div>}
        <div className="vdc-summary">
          <p aria-live="polite">{explanation}</p>
          {recoveryLayout&&currentTrack&&<small data-cockpit-selected-direction>{pick(["Выбранное наблюдение", "Selected observation"])} · {currentTrack.scenario.direction==="ABOVE"?pick(["Выше уровня", "Above level"]):pick(["Ниже уровня", "Below level"])}</small>}
          <small><Clock3 size={13} aria-hidden/>{last == null ? "—" : utc(last + 1)}</small>
          <small><Shield size={13} aria-hidden/>{pick(["Исследовательский сценарий · торговый допуск не запрошен", "Research setup · trade authorization not requested"])}</small>
          {spot && <small>{pick(["Продажа на споте относится к имеющемуся активу.", "Spot SELL refers to an asset already held."])}</small>}
        </div>
        {scenarioCards}
        {historyOwner && !context.replaying && <div className="vdc-observation-history"><VetoCockpitObservations owner={historyOwner}
          market={context.symbol} timeframe={context.interval} track={currentTrack} ru={ru} onRestore={setTracked} /></div>}
        {evaluation && currentTrack && <div className="vdc-track">
          <div className="vdc-row"><b>{pick(["Изменения сценария", "Decision evolution"])}</b>
            <button type="button" onClick={() => setTracked(null)}>{pick(["Снять наблюдение", "Clear observation"])}</button></div>
          <small>{pick(["Сессия этой вкладки", "This tab’s session"])} · {currentTrack.scenario.algorithmVersion}</small>
          <p>{formatVetoPrice(currentTrack.scenario.trigger)} · {currentTrack.source} · {currentTrack.scenario.horizonBars} {pick(["свечей", "bars"])}</p>
          {lifecycle&&<div data-hypothesis-lifecycle={lifecycle.state}>
            <strong>{pick(lifecycleLabels[lifecycle.state])}</strong>
            {lifecycle.failedBreaks!==null&&<small>{pick(["Неудачные попытки пробоя","Failed break attempts"])} · {lifecycle.failedBreaks}</small>}
            {lifecycle.firstConfirmation!==null&&<small>{pick(["Первое подтверждение","First confirmation"])} · {utc(lifecycle.firstConfirmation)}</small>}
            <small>{pick(["Переоценка по загруженным свечам. Не доказательство доходности и не торговый допуск.","Re-evaluated from loaded candles. No performance proof or trade authorization."])}</small>
          </div>}
          {receipt&&revision?.identity===receipt.identity&&<details data-hypothesis-revision={revision.change.kind}>
            <summary>{pick(["Последнее изменение в сессии","Latest session revision"])} · {pick(revisionLabels[revision.change.kind])}</summary>
            <small>{pick(lifecycleLabels[revision.change.previousState])} → {pick(lifecycleLabels[revision.change.currentState])}</small>
            <small>{utc(revision.change.previousCutoff)} → {utc(revision.change.currentCutoff)}</small>
            {revision.change.changedBars.length>0&&<small>{pick(["Изменённые свечи","Revised bars"])} · {revision.change.changedBars.map(t=>utc(t+1)).join(", ")}</small>}
            <p>{pick(["Сравнение в этой вкладке; не сохранённый серверный результат.","Comparison in this tab; not a persisted server outcome."])}</p>
          </details>}
          {!evaluation.evidenceIssue&&<ol>{evaluation.events.map(event => <li key={event.at + ":" + event.reason}><time dateTime={new Date(event.at).toISOString()}>
            {utc(event.at)}</time> {pick(eventLabel[event.reason] as [string, string])}</li>)}</ol>}
          {autopsy?.status==="RECONSTRUCTED"&&<details data-scenario-autopsy>
            <summary>{pick(["Разбор завершённой гипотезы","Terminal hypothesis review"])}</summary>
            <p>{pick(autopsyLabels[autopsy.review.outcome])}</p>
            <small>{utc(autopsy.review.terminalAt)} · {pick(["Цена закрытия","Closing price"])} {formatVetoPrice(autopsy.review.terminalClose)} · {autopsy.review.observedBars} {pick(["свечей","bars"])}</small>
            <small>{pick(["Исходный триггер","Original trigger"])} {formatVetoPrice(autopsy.review.trigger)} · {pick(["Граница отмены","Invalidation boundary"])} {formatVetoPrice(autopsy.review.invalidation)}</small>
            <small>{pick(["Изменение цены от начала","Price change from origin"])} · {autopsy.review.originToTerminalPricePct===null?"—":autopsy.review.originToTerminalPricePct.toFixed(2)+"%"}</small>
            <p>{pick(["Восстановлено по свечам. Не причина рыночного движения, не P&L и не доказательство исполнения.","Reconstructed from candles. Not a cause of market movement, P&L or proof of execution."])}</p>
          </details>}
          {excursion && <p data-cockpit-excursion>
            {pick(["Диапазон после подтверждения", "Range after confirmation"])} · {excursion.bars} {pick(["закр. свечей", "closed bars"])} ·
            {" "}MFE +{excursion.favorable.toFixed(2)}% / MAE −{excursion.adverse.toFixed(2)}% ·
            {" "}{excursion.terminal ? pick(["окно завершено", "window complete"]) : pick(["окно открыто", "window open"])}
          </p>}
        </div>}
        {plan && <div className="vdc-plan">
          <b>{pick(["Структурный план", "Structural plan"])}</b>
          <p>{pick(["Зона подтверждения", "Confirmation zone"])} · {plan.entry.map(formatVetoPrice).join(" – ")}</p>
          <p>{pick(["Стоп по отмене", "Invalidation stop"])} · {formatVetoPrice(plan.stop)} · {plan.stopPct.toFixed(2)}%</p>
          {plan.targets.length ? <ol>{plan.targets.map((target, index) => <li key={target.evidenceId}>
            TP{index + 1} · {formatVetoPrice(target.price)} · {target.rewardRisk.toFixed(2)} R
          </li>)}</ol> : <p>{pick(["Подтверждённой цели за зоной нет.", "No confirmed target beyond the zone."])}</p>}
          <small>{pick(["R от неблагоприятного края зоны, до издержек.", "R uses the adverse edge of the zone, before costs."])}</small>
          {plan.targets[0] && currentTrack && (!spot || currentTrack.scenario.direction === "ABOVE") && <button type="button" onClick={() =>
            onPlan(plan.worst, plan.stop, plan.targets[0]!.price, currentTrack.scenario.direction === "ABOVE" ? "LONG" : "SHORT")}>
            {pick(["Открыть черновик позиции", "Open position draft"])}</button>}
        </div>}
        {recoveryLayout?(mtfTarget?createPortal(mtf,mtfTarget):null):mtf}
        {available && !context.replaying && last !== null && <div className="vdc-historical-proof"><VetoChartHistoricalProof
          symbol={context.symbol} interval={context.interval} closedAt={last} ru={ru} /></div>}
        <p className="vdc-proof">{pick(["Калиброванной вероятности для этого сценария пока нет.", "Calibrated probability is unavailable for this setup."])}</p>
      </div>
    </details>
  </section>;
}
