import { useEffect, useMemo, useState } from "react";
import {createPortal} from "react-dom";
import { ArrowDownRight, ArrowUpRight, Clock3, Shield } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { type AutoChartInterval } from "@/domain/auto-chart-analysis";
import { type ChartContext } from "@/domain/chart-intelligence";
import { displayChartScenarios,chartScenarioDisplayConditions,isScenarioAtClosedSnapshot,type ChartScenario } from "@/domain/chart-scenarios";
import { cockpitReadout } from "@/domain/veto-cockpit-readout";
import { advanceChartSetup, chartSetupPlan, chartSetupExcursion, cockpitTimeframe, trackChartSetup, type TrackedChartSetup } from "@/domain/chart-decision-cockpit";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { VetoChartHistoricalProof } from "./veto-chart-historical-proof";
import { VetoCockpitObservations } from "./veto-cockpit-observations";
import "./veto-decision-cockpit.css";

const intervalSet = ["5m", "15m", "1h", "4h", "1d"] as const;
const utc = (ms: number) => new Date(ms).toISOString().slice(5, 16).replace("T", " ") + " UTC";
const directionLabel = { UP: ["Восходящий", "Uptrend"], DOWN: ["Нисходящий", "Downtrend"], RANGE: ["Диапазон", "Range"] };
const eventLabel = {
  ORIGIN: ["Сценарий взят под наблюдение", "Observation started"],
  FIRST_CLOSE: ["Первое закрытие за уровнем", "First close beyond the level"],
  BREAK_FAILED: ["Закрытие вернулось за уровень", "Price closed back through the level"],
  TWO_CLOSES: ["Два последовательных закрытия", "Two consecutive closes"],
  OPPOSITE_LEVEL: ["Закрытие достигло уровня отмены", "Close reached the invalidation level"],
  HORIZON: ["Истёк горизонт наблюдения", "Observation window ended"],
};
type Frame = { interval: AutoChartInterval; view: ReturnType<typeof cockpitTimeframe> };

export function VetoDecisionCockpit({ context, marketReady, candidates, sliceKey, spot, ru, onScenario, onEvidence, onPlan, onPaper, onWatch, onAskHypothesis, now, historyOwner, recoveryLayout=false,mtfTarget=null }: {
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
  onAskHypothesis?: (track: TrackedChartSetup) => void;
}) {
  const pick = (pair: readonly [string, string]) => pair[ru ? 0 : 1];
  const [tracked, setTracked] = useState<TrackedChartSetup | null>(null);
  const [timeframes, setTimeframes] = useState<{ asOf: number; observedAt: number; frames: Frame[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const available = marketReady && context.result.status === "READY";
  const currentTrack = context.replaying ? null : tracked;
  const review = useMemo(() => currentTrack && advanceChartSetup(currentTrack, context, available),
    [currentTrack, context, available]);
  const reviewedTrack = review?.track;
  const evaluation = review?.evaluation;
  useEffect(() => {
    if (reviewedTrack && reviewedTrack !== currentTrack) {
      setTracked(previous => previous === currentTrack ? reviewedTrack : previous);
    }
  }, [currentTrack, reviewedTrack]);
  const plan = available && currentTrack && evaluation && chartSetupPlan(currentTrack, evaluation);
  const excursion = currentTrack && evaluation && chartSetupExcursion(currentTrack, evaluation, context);
  const last = context.result.lastCloseTime;
  const orderedCases = displayChartScenarios(candidates.filter(item=>isScenarioAtClosedSnapshot(item,last)),sliceKey);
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
    : evaluation?.evidenceIssue === "REVISED"
      ? pick(["Источник изменил ранее проверенную свечу. Вывод приостановлен.", "The source revised a previously checked candle. The verdict is withheld."])
    : evaluation?.evidenceIssue === "GAP"
      ? pick(["Для проверки не хватает закрытой свечи.", "A closed candle required for this check is unavailable."])
    : evaluation?.evidenceIssue === "SOURCE"
      ? pick(["Текущий рыночный срез не подтверждён для этого наблюдения.", "The current market snapshot is unavailable for this observation."])
      : evaluation && evaluation.events.length > 1
        ? pick(eventLabel[evaluation.events.at(-1)!.reason] as [string, string])
        : waiting ? pick(["Для подтверждения нужны два последовательных закрытия за уровнем.", "Confirmation needs two consecutive closes beyond the level."])
          : pick(["Проверенного направленного сценария пока нет.", "No verified directional case is available."]);
  const aligned = timeframes?.frames.flatMap(frame => frame.view?.direction ? [frame.view.direction] : []) ?? [];
  const mtfConflict = aligned.includes("UP") && aligned.includes("DOWN");
  const tied = timeframes?.asOf === context.asOf && now >= timeframes.observedAt && now - timeframes.observedAt < 120_000;

  async function loadTimeframes() {
    if (!available || context.replaying || loading) return;
    setLoading(true);
    const asOf = Date.now();
    const frames = await Promise.all(intervalSet.map(async interval => {
      try {
        const rows = interval === context.interval ? context.result.rows
          : await fetchCandles(context.symbol, interval, 96, AbortSignal.timeout(7_000));
        return { interval, view: cockpitTimeframe(rows, interval, asOf) };
      } catch {
        return { interval, view: null };
      }
    }));
    setTimeframes({ asOf: context.asOf, observedAt: asOf, frames });
    setLoading(false);
  }

  const mtf=available && !context.replaying && <div className="vdc-mtf">
          <div className="vdc-row"><b>{pick(["Контекст таймфреймов", "Timeframe context"])}</b>
            <button type="button" disabled={loading} onClick={() => void loadTimeframes()}>
              {loading ? pick(["Загрузка…", "Loading…"]) : pick(["Проверить 5 интервалов", "Check 5 intervals"])}</button></div>
          {timeframes && !tied && <p>{pick(["Срез от предыдущего закрытия. Обновите интервалы.", "Previous snapshot. Refresh intervals."])}</p>}
          {timeframes && tied && <ul>{timeframes.frames.map(frame => <li key={frame.interval}>
            <b>{frame.interval.toUpperCase()}</b> · {frame.view?.direction
              ? pick(directionLabel[frame.view.direction] as [string, string]) + " · " + utc(frame.view.close)
              : pick(["Нет свежих данных", "Fresh data unavailable"])}
            {frame.view && <small>S {formatVetoPrice(frame.view.support)} · R {formatVetoPrice(frame.view.resistance)} · ATR {formatVetoPrice(frame.view.atr)}</small>}
          </li>)}</ul>}
          {tied && mtfConflict && <p role="status">{pick(["Таймфреймы расходятся по направлению.", "Measured timeframes conflict."])}</p>}
        </div>;
  const scenarioCards=(available||recoveryLayout) && <div className="vdc-cases" data-vcd-scenario-cards={recoveryLayout?"true":undefined}>
          {(recoveryLayout?(available?orderedCases:[]):candidates).map(item => <article key={item.id} data-scenario-category={item.category}>
            <div className="vdc-row"><b>{recoveryLayout?(item.category==="PRIMARY"?pick(["Основной","Primary"]):pick(["Альтернативный","Alternative"])):item.direction === "ABOVE" ? pick(["Бычий", "Bull"]) : pick(["Медвежий", "Bear"])}</b>
              {recoveryLayout?<small>{item.direction==="ABOVE"?pick(["Выше","Above"]):pick(["Ниже","Below"])}</small>:primary?.id === item.id && <small>{pick(["Основной по структуре", "Primary by structure"])}</small>}</div>
            <p className={recoveryLayout?"vcd-case-condition":undefined}>{recoveryLayout&&<small>{pick(["Подтверждение","Confirmation"])} </small>}<span>{recoveryLayout?(chartScenarioDisplayConditions(item)?.confirmationOperator??"—"):(item.direction === "ABOVE" ? "↑" : "↓")} {formatVetoPrice(item.trigger)}</span> · {pick(["2 закрытия", "2 closes"])}</p>
            <p className={recoveryLayout?"vcd-case-invalidation":undefined}>{pick(["Отмена", "Invalidation"])} · <span>{recoveryLayout?(chartScenarioDisplayConditions(item)?.invalidation!=null?`${chartScenarioDisplayConditions(item)!.invalidationOperator} ${formatVetoPrice(chartScenarioDisplayConditions(item)!.invalidation)}`:pick(["Граница не установлена","Boundary unavailable"])):formatVetoPrice(item.invalidation)}</span></p>
            {recoveryLayout&&<small data-cockpit-condition-authority>{pick(["Гипотеза · не торговый допуск","Hypothesis · no trade authorization"])}</small>}
            {recoveryLayout&&<p data-cockpit-horizon>{pick(["Горизонт наблюдения", "Observation horizon"])} · {item.horizonBars} {pick(["закрытых свечей", "closed bars"])}</p>}
            <div className="vdc-actions">
              <button type="button" onClick={() => onScenario(item)}>{pick(["Показать на графике", "Show on chart"])}</button>
              {item.evidenceObjectId && <button type="button" onClick={() => onEvidence(item.evidenceObjectId!)}>{pick(["Основание", "Evidence"])}</button>}
              {onPaper && !context.replaying && <button type="button" onClick={() => onPaper(item)}>
                {pick(["Открыть Paper Review", "Open Paper review"])}</button>}
              {recoveryLayout&&onWatch&&!context.replaying&&<button type="button" data-cockpit-watch-setup onClick={()=>onWatch(item)}>{pick(["Настроить наблюдение", "Set up Watch"])}</button>}
              {!context.replaying && <button type="button" aria-pressed={currentTrack?.scenario.id===item.id} onClick={() => {
                if(currentTrack?.scenario.id===item.id)return;
                const next = trackChartSetup(context, item, sliceKey);
                if (next) setTracked(next);
              }}>{currentTrack?.scenario.id===item.id?pick(["Под наблюдением", "Tracking"]):pick(["Отслеживать", "Track setup"])}</button>}
              {recoveryLayout&&onWatch&&!context.replaying&&<small className="vdc-observation-scope">{pick(["Отслеживание — в этой вкладке. Настройка наблюдения — отдельное условие.", "Track observes in this tab. Watch opens a separate condition setup."])}</small>}
            </div>
          </article>)}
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
          {status}
        </strong>
      </summary>
      <div className="vdc-body">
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
        {historyOwner && !context.replaying && <VetoCockpitObservations owner={historyOwner}
          market={context.symbol} timeframe={context.interval} track={reviewedTrack ?? currentTrack} ru={ru} onRestore={setTracked} />}
        {evaluation && currentTrack && <div className="vdc-track">
          <div className="vdc-row"><b>{pick(["Изменения сценария", "Decision evolution"])}</b>
            <button type="button" onClick={() => setTracked(null)}>{pick(["Снять наблюдение", "Clear observation"])}</button></div>
          {onAskHypothesis && <button type="button" data-cockpit-ask-hypothesis
            onClick={() => onAskHypothesis(reviewedTrack ?? currentTrack)}>
            {pick(["Проверить в Ask VETO", "Check in Ask VETO"])}
          </button>}
          <small>{pick(["Сессия этой вкладки", "This tab’s session"])} · {currentTrack.scenario.algorithmVersion}</small>
          <p>{formatVetoPrice(currentTrack.scenario.trigger)} · {currentTrack.source} · {currentTrack.scenario.horizonBars} {pick(["свечей", "bars"])}</p>
          {evaluation.lastChecked && <p data-cockpit-checked-close>
            {pick(["Проверено по закрытию", "Checked through close"])} · {utc(evaluation.lastChecked.closeTime + 1)}
            {" · "}{formatVetoPrice(evaluation.lastChecked.close)}
          </p>}
          {evaluation.issueAt !== null && <small data-cockpit-evidence-issue={evaluation.evidenceIssue}>
            {pick(["Свеча для перепроверки", "Candle requiring recheck"])} · {utc(evaluation.issueAt + 1)}
          </small>}
          <ol>{evaluation.events.map(event => {
            const level = event.level;
            const evidenceId = level?.evidenceId;
            const link = evidenceId && context.objects.some(item => item.id === evidenceId && item.price === level?.price);
            return <li key={event.at + ":" + event.reason}><time dateTime={new Date(event.at).toISOString()}>
              {utc(event.at)}</time> {pick(eventLabel[event.reason] as [string, string])}
              {event.closes && <small data-cockpit-event-closes>
                {event.closes.map(candle => utc(candle.closeTime + 1) + " · " + formatVetoPrice(candle.close)).join(" / ")}
              </small>}
              {level && <small>{pick(["Уровень", "Level"])} · {formatVetoPrice(level.price)}
                {evidenceId && link && <button type="button" onClick={() => onEvidence(evidenceId)}>
                  {pick(["На графике", "On chart"])}
                </button>}
              </small>}
            </li>;
          })}</ol>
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
        {available && !context.replaying && last !== null && <VetoChartHistoricalProof
          symbol={context.symbol} interval={context.interval} closedAt={last} ru={ru} />}
        <p className="vdc-proof">{pick(["Калиброванной вероятности для этого сценария пока нет.", "Calibrated probability is unavailable for this setup."])}</p>
      </div>
    </details>
  </section>;
}
