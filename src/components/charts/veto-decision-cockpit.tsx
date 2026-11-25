import { useState } from "react";
import {decisionReviewState,reviewableScenario} from "@/domain/chart-decision-workspace";
import { ArrowDownRight, ArrowUpRight, Clock3, Shield } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { type AutoChartInterval } from "@/domain/auto-chart-analysis";
import { type ChartContext } from "@/domain/chart-intelligence";
import { type ChartScenario } from "@/domain/chart-scenarios";
import { cockpitReadout } from "@/domain/veto-cockpit-readout";
import { evaluateChartSetup, chartSetupPlan, chartSetupExcursion, cockpitTimeframe, trackChartSetup, type TrackedChartSetup } from "@/domain/chart-decision-cockpit";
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
  OPPOSITE_LEVEL: ["Закрытие пересекло уровень отмены", "Close crossed the invalidation level"],
  HORIZON: ["Истёк горизонт наблюдения", "Observation window ended"],
};
type Frame = { interval: AutoChartInterval; view: ReturnType<typeof cockpitTimeframe> };

export function VetoDecisionCockpit({ context, marketReady, candidates, sliceKey, spot, ru, onScenario, onEvidence, onPlan, onPaper, now, historyOwner }: {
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
}) {
  const pick = (pair: readonly [string, string]) => pair[ru ? 0 : 1];
  const [tracked, setTracked] = useState<TrackedChartSetup | null>(null);
  const [timeframes, setTimeframes] = useState<{ asOf: number; observedAt: number; frames: Frame[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const reviewState=decisionReviewState({replaying:context.replaying,marketReady,status:context.result.status,lastClose:context.result.lastCloseTime,visibleClose:context.visibleWindow?.lastCloseTime??null});
  const available = reviewState==="current";
  const eligible=available?candidates.filter(item=>reviewableScenario(item,sliceKey)):[];
  const currentTrack = context.replaying ? null : tracked;
  const evaluation = currentTrack && evaluateChartSetup(currentTrack, context, available);
  const plan = currentTrack && evaluation && chartSetupPlan(currentTrack, evaluation);
  const excursion = currentTrack && evaluation && chartSetupExcursion(currentTrack, evaluation, context);
  const last = context.result.lastCloseTime;
  const primary = eligible.find(item => item.category === "PRIMARY");
  const readout = cockpitReadout({
    available, replaying: context.replaying, spot,
    primaryDirection: primary?.state === "CONDITIONAL" ? primary.direction : null,
    trackedDirection: currentTrack?.scenario.direction ?? null,
    evaluationState: evaluation?.state,
    hasConditional: eligible.length>0,
  });
  const long = readout.side === "up";
  const status = readout.label;
  const waiting = readout.phase === "watch" || readout.phase === "wait";
  // WATCH is a market hypothesis. The independent trade-admission HUD may still
  // say WAIT even after the price-only SETUP confirms: these are not competing orders.
  const authorityExplanation = readout.phase === "watch" || readout.phase === "confirming"
    ? pick(["WATCH — это лишь наблюдение за условным сценарием. Верхний VETO WAIT означает, что вход не подтверждён. Нужны два закрытия; торговый допуск проверяется отдельно.",
            "WATCH means an unconfirmed scenario under observation. The main VETO WAIT is correct: no trade is confirmed. Two candle closes are required; trade authorization is separate."])
    : readout.phase === "confirmed"
      ? pick(["SETUP подтверждает только условие на графике. Это не ордер: допуск по риску и исполнению проверяется отдельно.",
              "SETUP confirms the chart condition only. It is not an order: risk and execution approval remain separate."])
      : null;
  const explanation = reviewState==="historical"?pick(["Вы просматриваете историю. Вернитесь к последней закрытой свече для текущего решения.","Historical viewport. Return to the latest closed candle for current review."]):reviewState==="replay"?pick(["Историческое воспроизведение, не текущее решение.","Historical replay, not a current decision."]):!available ? pick(["Ожидаем проверенные закрытые свечи выбранного рынка.", "Waiting for verified closed bars for this market."])
    : evaluation?.evidenceIssue ? pick(["Исходные свечи изменились или выпали из окна. Требуется новая проверка.", "Original bars changed or left the window. Start a fresh observation."])
      : evaluation && evaluation.events.length > 1
        ? pick(eventLabel[evaluation.events.at(-1)!.reason] as [string, string])
        : waiting ? pick(["Для подтверждения нужны два последовательных закрытия за уровнем.", "Confirmation needs two consecutive closes beyond the level."])
          : pick(["Проверенного направленного сценария пока нет.", "No verified directional case is available."]);
  const aligned = timeframes?.frames.flatMap(frame => frame.view?.direction ? [frame.view.direction] : []) ?? [];
  const mtfConflict = aligned.includes("UP") && aligned.includes("DOWN");
  const tied = timeframes?.asOf === context.asOf && now - timeframes.observedAt < 120_000;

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

  return <section className="vdc" data-decision-cockpit data-market-state={status}
    data-decision-phase={readout.phase} data-direction={readout.side}
    data-review-state={reviewState} data-trade-authorized="false" aria-label="VETO Decision Cockpit">
    <details>
      <summary>
        <span className="vdc-heading"><b>Decision Cockpit</b>
          <small>{context.symbol} · {context.interval.toUpperCase()}{context.replaying ? " · Replay" : ""}</small></span>
        <span className="vdc-direction-rail" aria-label={pick(["Режим анализа, не торговая команда", "Research readout, not a trading command"])}>
          <span data-readout-pill="wait" data-active={readout.phase === "wait"}
            data-available={available && !context.replaying}>WAIT</span>
          <span data-readout-pill="long" data-active={readout.side === "up"}
            data-available={available && !context.replaying}>
            {spot ? "BUY" : "LONG"}</span>
          <span data-readout-pill="short" data-active={readout.side === "down"}
            data-available={available && !context.replaying}>
            {spot ? "SELL" : "SHORT"}</span>
        </span>
        <strong className="vdc-state" data-side={readout.side}
          data-phase={readout.phase} role="status" aria-live="polite"
          title={authorityExplanation ?? undefined}>
          {readout.phase === "confirmed" && (long
            ? <ArrowUpRight size={15} aria-hidden/> : <ArrowDownRight size={15} aria-hidden/>)}
          {status}
        </strong>
      </summary>
      <div className="vdc-body">
        <div className="vdc-review-gate" aria-label={pick(["Статус допуска","Trade admission status"])}><Shield size={16}/><div><b>WAIT · NO TRADE</b><small>{pick(["Серверный Risk Firewall и исполнение здесь не аттестованы.","Server Risk Firewall and execution are not certified here."])}</small></div></div>
        {authorityExplanation && <div className="vdc-authority-note" data-cockpit-authority-note role="note">
          <strong>{pick(["VETO · НАБЛЮДЕНИЕ, НЕ СДЕЛКА", "VETO · OBSERVATION, NOT AN ORDER"])}</strong>
          <span>{authorityExplanation}</span>
        </div>}
        <div className="vdc-summary">
          <p aria-live="polite">{explanation}</p>
          <small><Clock3 size={13} aria-hidden/>{last == null ? "—" : utc(last + 1)}</small>
          <small><Shield size={13} aria-hidden/>{pick(["Исследовательский сценарий · торговый допуск не запрошен", "Research setup · trade authorization not requested"])}</small>
          {spot && <small>{pick(["Продажа на споте относится к имеющемуся активу.", "Spot SELL refers to an asset already held."])}</small>}
        </div>
        {available && <div className="vdc-cases">
          {eligible.map(item => <article key={item.id}>
            <div className="vdc-row"><b>{item.direction === "ABOVE" ? pick(["Бычий", "Bull"]) : pick(["Медвежий", "Bear"])}</b>
              {primary?.id === item.id && <small>{pick(["Основной по структуре", "Primary by structure"])}</small>}</div>
            <p>{item.direction === "ABOVE" ? "↑" : "↓"} {formatVetoPrice(item.trigger)} · {pick(["2 закрытия", "2 closes"])}</p>
            <p>{pick(["Отмена", "Invalidation"])} · {formatVetoPrice(item.invalidation)}</p>
            <div className="vdc-actions">
              <button type="button" onClick={() => onScenario(item)}>{pick(["Показать на графике", "Show on chart"])}</button>
              {item.evidenceObjectId && <button type="button" onClick={() => onEvidence(item.evidenceObjectId!)}>{pick(["Основание", "Evidence"])}</button>}
              {onPaper && !context.replaying && <button type="button" onClick={() => onPaper(item)}>
                {pick(["Открыть Paper Review", "Open Paper review"])}</button>}
              {!context.replaying && <button type="button" onClick={() => {
                const next = trackChartSetup(context, item, sliceKey);
                if (next) setTracked(next);
              }}>{pick(["Отслеживать", "Track setup"])}</button>}
            </div>
          </article>)}
          {context.result.direction === "RANGE" && <article>
            <b>{pick(["Диапазон", "Range"])}</b>
            <p>{pick(["Структура не даёт преимущества одной стороне.", "The measured structure favors neither side."])}</p>
          </article>}
        </div>}
        {historyOwner && available && <VetoCockpitObservations owner={historyOwner}
          market={context.symbol} timeframe={context.interval} track={currentTrack} ru={ru} onRestore={setTracked} />}
        {available && evaluation && currentTrack && <div className="vdc-track">
          <div className="vdc-row"><b>{pick(["Изменения сценария", "Decision evolution"])}</b>
            <button type="button" onClick={() => setTracked(null)}>{pick(["Снять наблюдение", "Clear observation"])}</button></div>
          <small>{pick(["Сессия этой вкладки", "This tab’s session"])} · {currentTrack.scenario.algorithmVersion}</small>
          <p>{formatVetoPrice(currentTrack.scenario.trigger)} · {currentTrack.source} · {currentTrack.scenario.horizonBars} {pick(["свечей", "bars"])}</p>
          <ol>{evaluation.events.map(event => <li key={event.at + ":" + event.reason}><time dateTime={new Date(event.at).toISOString()}>
            {utc(event.at)}</time> {pick(eventLabel[event.reason] as [string, string])}</li>)}</ol>
          {excursion && <p data-cockpit-excursion>
            {pick(["Диапазон после подтверждения", "Range after confirmation"])} · {excursion.bars} {pick(["закр. свечей", "closed bars"])} ·
            {" "}MFE +{excursion.favorable.toFixed(2)}% / MAE −{excursion.adverse.toFixed(2)}% ·
            {" "}{excursion.terminal ? pick(["окно завершено", "window complete"]) : pick(["окно открыто", "window open"])}
          </p>}
        </div>}
        {available && plan && <div className="vdc-plan">
          <b>{pick(["Структурный план", "Structural plan"])}</b>
          <p>{pick(["Зона подтверждения", "Confirmation zone"])} · {plan.entry.map(formatVetoPrice).join(" – ")}</p>
          <p>{pick(["Стоп по отмене", "Invalidation stop"])} · {formatVetoPrice(plan.stop)} · {plan.stopPct.toFixed(2)}%</p>
          {plan.targets.length ? <ol>{plan.targets.map((target, index) => <li key={target.evidenceId}>
            TP{index + 1} · {formatVetoPrice(target.price)} · {target.rewardRisk.toFixed(2)} R
          </li>)}</ol> : <p>{pick(["Подтверждённой цели за зоной нет.", "No confirmed target beyond the zone."])}</p>}
          <small>{pick(["R от неблагоприятного края зоны, до издержек.", "R uses the adverse edge of the zone, before costs."])}</small>
          {plan.targets[0] && (!spot || long) && <button type="button" onClick={() =>
            onPlan(plan.worst, plan.stop, plan.targets[0]!.price, long ? "LONG" : "SHORT")}>
            {pick(["Открыть черновик позиции", "Open position draft"])}</button>}
        </div>}
        {available && !context.replaying && <div className="vdc-mtf">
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
        </div>}
        {available && !context.replaying && last !== null && <VetoChartHistoricalProof
          symbol={context.symbol} interval={context.interval} closedAt={last} ru={ru} />}
        <p className="vdc-proof">{pick(["Калиброванной вероятности для этого сценария пока нет.", "Calibrated probability is unavailable for this setup."])}</p>
      </div>
    </details>
  </section>;
}
