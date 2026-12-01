import { useMemo, useState } from "react";
import { ArrowLeftRight, Clock3, GitCompareArrows, Info, ShieldCheck } from "lucide-react";
import type { AutoChartInterval, AutoChartLevel, AutoChartResult } from "@/domain/auto-chart-analysis";
import { computeDecisionDelta, type DeltaLevelEvent } from "@/domain/veto-charts-decision-delta";

const price = (n: number | null | undefined) => n == null || !Number.isFinite(n) ? "—" :
  new Intl.NumberFormat("en-US", { maximumFractionDigits: n < 10 ? 4 : n < 100 ? 3 : 2 }).format(n);
const signed = (n: number | null | undefined, unit = "") =>
  n == null || !Number.isFinite(n) ? "—" : (n > 0 ? "+" : "") + n.toFixed(2) + unit;
const stamp = (n: number | null | undefined, ru: boolean) =>
  n == null ? "—" : new Date(n).toLocaleString(ru ? "ru-RU" : "en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }) + " UTC";
const direction = (dir: AutoChartResult["direction"], ru: boolean) =>
  dir === "UP" ? (ru ? "Восходящий" : "Upward") :
  dir === "DOWN" ? (ru ? "Нисходящий" : "Downward") :
  (ru ? "Диапазон" : "Range");

export function VetoChartsDecisionDelta({
  ru, result, interval, ready, onSelectLevel,
}: {
  ru: boolean;
  result: AutoChartResult;
  interval: AutoChartInterval;
  ready: boolean;
  onSelectLevel: (level: AutoChartLevel | null) => void;
}) {
  const [barsBack, setBarsBack] = useState(24);
  const delta = useMemo(() => computeDecisionDelta(
    result.rows, interval, result.lastCloseTime == null ? Number.NaN : result.lastCloseTime + 1, barsBack
  ), [result, interval, barsBack]);
  const usable = ready && delta.status === "READY" && delta.before && delta.after;
  const events: DeltaLevelEvent[] = usable ? delta.levelEvents : [];

  return <div className="v4-decision-delta" data-vcd-delta-kind="reconstructed" data-vcd-delta-available={!!usable}>
    <div className="v4-delta-intro">
      <div className="v4-delta-head"><GitCompareArrows size={19}/><div>
        <strong>{ru?"Изменение рыночного контекста":"Decision evolution"}</strong>
        <span>{ru ? "Что изменилось между двумя срезами?" : "What changed between two market states?"}</span>
      </div></div>
      <p>{ru ? "Сравнение двух реконструированных анализов по закрытым свечам. Предыдущий срез пересчитывается отдельно, без будущих данных." :
        "Comparison of two reconstructed closed-candle analyses. The earlier state is recalculated without future bars."}</p>
      <div className="v4-delta-time" role="group" aria-label={ru ? "Сравнить с числом свечей назад" : "Compare earlier bars"}>
        {[12, 24, 48].map(n=><button type="button" key={n} aria-pressed={barsBack===n}
          onClick={()=>setBarsBack(n)}>{n} {ru ? "свечей" : "bars"}</button>)}
      </div>
    </div>
    {!usable ? <div className="v4-delta-missing">
      <Info size={17}/><strong>{ru ? "Недостаточно проверенной истории для сравнения" : "Insufficient verified history"}</strong>
      <p>{ru ? "Нужны свежие непрерывные закрытые свечи — не менее 60 для предыдущего среза. Если источник устарел, результаты скрываются." :
        "Requires fresh continuous closed bars, at least 60 for the earlier state. Stale sources are not compared."}</p>
    </div> : <>
      <div className="v4-delta-snapshots">
        <div><span>{ru?"РАНЬШЕ":"BEFORE"}</span><strong>{stamp(delta.earlierTime,ru)}</strong>
          <small>{direction(delta.change.directionBefore,ru)} · {price(delta.before!.latestPrice)}</small></div>
        <ArrowLeftRight size={19}/>
        <div><span>{ru?"ПОЗЖЕ":"AFTER"}</span><strong>{stamp(delta.currentTime,ru)}</strong>
          <small>{direction(delta.change.directionAfter,ru)} · {price(delta.after!.latestPrice)}</small></div>
      </div>
      <div className="v4-delta-metrics">
        <div><span>{ru ? "Изменение цены" : "Price change"}</span>
          <strong className={delta.change.pricePct != null && delta.change.pricePct<0?"down":""}>{signed(delta.change.pricePct,"%")}</strong></div>
        <div><span>RSI 14</span><strong>{signed(delta.change.rsiPoints," pt")}</strong></div>
        <div><span>ATR 14</span><strong>{signed(delta.change.atrPct,"%")}</strong></div>
      </div>
      <div className="v4-delta-direction"><span><Clock3 size={14}/>{ru?"Структура" : "Structure"}</span>
        <strong>{delta.change.directionChanged ?
          direction(delta.change.directionBefore,ru)+" → "+direction(delta.change.directionAfter,ru) :
          (ru ? "Без изменения: " : "Unchanged: ")+direction(delta.change.directionAfter,ru)}</strong>
      </div>
      <div className="v4-delta-events">
        <div className="v4-delta-events-head"><span>{ru?"ИЗМЕНЕНИЯ УРОВНЕЙ":"LEVEL CHANGES"}</span><strong>{events.length}</strong></div>
        {events.length===0?<p className="v4-delta-no-events">{ru?"Сопоставимые уровни не изменились в пределах выбранных правил." :
          "No level differences under this matching rule."}</p>:events.slice(0,12).map((event,i)=>{
          const label=event.kind==="ADDED"?(ru?"Выявлен":"Detected"):
            event.kind==="UPDATED"?(ru?"Пересчитан":"Updated"):
            (ru?"Больше не определяется":"No longer detected");
          const level=event.after ?? event.before;
          return <div className="v4-delta-event" key={i}>
            <div className="v4-delta-event-label"><span className={"v4-delta-event-status "+event.kind.toLowerCase()}>{label}</span>
              <small>{event.side==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance")}</small></div>
            <div className="v4-delta-event-values"><strong>{price(event.before?.price??null)} → {price(event.after?.price??null)}</strong>
              {event.touchChange!=null&&<small>{ru?"Изменение числа точек: ":"Pivot count change: "}{signed(event.touchChange)}</small>}</div>
            {event.after&&<button type="button" onClick={()=>onSelectLevel(event.after)}>{ru?"На графике":"Highlight"} ↗</button>}
          </div>;
        })}
        {events.length>12&&<small className="v4-delta-more">{ru?"Показаны первые 12 изменений":"Showing first 12 changes"}</small>}
      </div>
    </>}
    <div className="v4-delta-foot"><ShieldCheck size={16}/><p>{ru ?
      "Реконструкция ≠ сохранённый прогноз. Исчезновение уровня не доказывает его пробой; оно может быть связано с изменением цены или правила группировки. Здесь нет оценки точности предсказаний." :
      "Reconstruction is not a saved prediction. A missing level does not prove a breach; it may follow repricing or regrouping. No prediction accuracy is claimed."}</p></div>
  </div>;
}
