import { ArrowUpRight, Clock3, X } from "lucide-react";
import { explainChartObject } from "@/domain/veto-charts-tools";
import type { ChartIntelligenceObject } from "@/domain/veto-charts-workspace";

export function VetoChartsEvidence({
  object,
  ru,
  onReplay,
  onAsk,
  onClose,
}: {
  object: ChartIntelligenceObject | null;
  ru: boolean;
  onReplay: (time: number) => void;
  onAsk: () => void;
  onClose: () => void;
}) {
  if (!object)
    return (
      <div className="v10-pane-empty">
        <span>⌖</span>
        <strong>{ru ? "Выберите объект на графике" : "Select a chart object"}</strong>
        <p>
          {ru
            ? "Здесь появятся его опорные свечи, метод построения и правило нарушения."
            : "Inspect source candles, formation rules and invalidation."}
        </p>
      </div>
    );
  const title =
    object.type === "TRENDLINE"
      ? ru
        ? "Трендовая линия"
        : "Trendline"
      : object.type === "LEVEL"
        ? ru
          ? "Техническая зона"
          : "Technical zone"
        : object.type === "SWING"
          ? "Swing"
          : object.type === "FIBONACCI"
            ? "Fibonacci"
            : object.type === "BOS"
              ? "BOS"
              : ru
                ? "Кандидат смены структуры"
                : "Structure-shift candidate";
  const method =
    object.type === "LEVEL"
      ? ru
        ? "Средняя цена группы подтверждённых экстремумов. Заливка показывает допуск группировки; это техническая зона, не биржевой стакан."
        : "Mean of a confirmed pivot cluster. Shading shows clustering tolerance; not order-book liquidity."
      : object.type === "TRENDLINE"
        ? ru
          ? "Построена через две подтверждённые swing-точки, разделённые минимум пятью свечами. Продолжение ограничено наблюдаемой историей и не является прогнозом."
          : "Two confirmed swing anchors separated by at least five bars. Extension is bounded by observed history, not a price forecast."
        : object.type === "FIBONACCI"
          ? ru
            ? "Уровни коррекции последней пары разнонаправленных подтверждённых swing-точек. Доступны после закрытия трёх правых свечей."
            : "Retracement ratios of the latest alternating confirmed swing pair, available after three right-side closed bars."
          : object.type === "SWING"
            ? ru
              ? "Экстремум подтверждён тремя закрытыми свечами слева и справа. Метка сравнивает предыдущий экстремум того же типа."
              : "Extremum confirmed by three closed bars on either side. Label compares the preceding pivot of the same kind."
            : ru
              ? "Закрытие пересекло ранее подтверждённый экстремум с допуском, рассчитанным к моменту события. Shift означает кандидата, не доказанный разворот."
              : "A close crossed a previously confirmed pivot using the tolerance available at that event. Shift is a candidate, not a proven reversal.";
  const invalidation =
    object.type === "TRENDLINE"
      ? ru
        ? "Два последовательных закрытия за линией с допуском max(0,12 ATR14; 0,005% цены). ATR пересчитывается на каждой исторической свече."
        : "Two consecutive closes beyond the line using max(0.12 ATR14, 0.005% price). ATR is evaluated at each historical candle."
      : object.type === "LEVEL"
        ? ru
          ? "Уровень пересчитывается на закрытых свечах. При переходе цены на другую сторону он удаляется из текущей группы; это не доказательство успешного прогноза."
          : "Recomputed on closed bars. A side change removes the level from the current group; this is not a scored forecast."
        : object.type === "FIBONACCI"
          ? ru
            ? "Новая подтверждённая пара swing заменяет текущую. Реакция на коэффициенты не гарантирована."
            : "A new confirmed alternating swing pair replaces this one. No guaranteed reaction at ratios."
          : ru
            ? "Это подтверждённое историческое наблюдение. Последующее противоположное событие создаёт новый контекст и не удаляет прошлый факт."
            : "Confirmed historical observation. Subsequent opposing events create new context without erasing the fact.";
  return (
    <div className="v10-evidence" data-evidence-id={object.id}>
      <div className="v10-evidence-title">
        <span>
          {object.type} / {object.state}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={ru ? "Снять выделение" : "Clear selection"}
        >
          <X size={16} />
        </button>
      </div>
      <h3>{title}</h3>
      <p>{method}</p>
      <h4>{ru ? "Доказательства" : "Evidence"}</h4>
      <ol>
        {explainChartObject(object, ru).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
      <details>
        <summary>
          {ru ? "Все связанные свечи" : "All source candles"} · {object.evidence.length}
        </summary>
        <div className="v10-evidence-candles">
          {object.evidence.map((e, i) => (
            <button key={i} type="button" onClick={() => onReplay(e.candleCloseTime)}>
              <b>{e.role}</b>
              <span>{new Date(e.candleCloseTime).toISOString()}</span>
              <strong>{e.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}</strong>
            </button>
          ))}
        </div>
      </details>
      <h4>{ru ? "Условие нарушения" : "Invalidation"}</h4>
      <p>{invalidation}</p>
      <div className="v10-evidence-priority">
        <span>{ru ? "Почему показан" : "Why displayed"}</span>
        <p>
          {ru
            ? "Подтверждения, давность, структурная значимость и близость к последней закрытой цене."
            : "Confirmations, recency, structural significance and proximity to the last closed price."}
        </p>
        <small>
          {ru
            ? "Приоритет отображения ≠ вероятность результата"
            : "Display priority ≠ outcome probability"}
        </small>
      </div>
      <div className="v10-evidence-actions">
        <button type="button" onClick={() => onReplay(object.confirmedAt)}>
          <Clock3 size={14} />
          {ru ? "Момент формирования" : "Formation time"}
        </button>
        <button type="button" onClick={onAsk}>
          {ru ? "Исследовать с VETO" : "Ask VETO"}
          <ArrowUpRight size={14} />
        </button>
      </div>
      <small className="v10-provenance">
        {object.asset} · {object.interval.toUpperCase()} · {object.source}
        <br />
        {object.algorithmVersion} · {ru ? "Срез" : "As of"} {new Date(object.asOf).toISOString()}
      </small>
    </div>
  );
}
