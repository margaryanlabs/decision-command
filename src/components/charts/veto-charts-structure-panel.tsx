import {
  ArrowUpRight,
  ChevronRight,
  GitBranch,
  Info,
  Layers3,
  MoveUpRight,
  ShieldCheck,
} from "lucide-react";
import type { ChartStructure, EvidenceTrendline } from "@/domain/veto-charts-structure";

const format = (value: number) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: value < 10 ? 4 : value < 100 ? 3 : 2,
  }).format(value);

export function VetoChartsStructurePanel({
  structure,
  ru,
  selectedLineId,
  onShowLine,
  onShowEvents,
  onSelectEvent,
}: {
  structure: ChartStructure;
  ru: boolean;
  selectedLineId: string | null;
  onShowLine: (line: EvidenceTrendline) => void;
  onShowEvents: () => void;
  onSelectEvent?: (time: number) => void;
}) {
  const confirmed = structure.status === "READY";
  return (
    <section
      className="v7-structure"
      aria-label={ru ? "Подтверждённая структура рынка" : "Confirmed market structure"}
    >
      <div className="v7-structure-heading">
        <div className="v7-section-monogram">
          <GitBranch size={17} />
        </div>
        <div>
          <span className="v7-eyebrow">STRUCTURE / EXPLAINED</span>
          <h3>{ru ? "Карта структуры" : "Market structure"}</h3>
        </div>
        <span className="v7-structure-count">
          {confirmed ? String(structure.swings.length).padStart(2, "0") : "—"}
        </span>
      </div>
      {!confirmed ? (
        <div className="v7-empty-evidence">
          <Info size={15} />
          <span>
            {ru
              ? "Свежих подтверждённых свечей недостаточно. Линии и BOS скрыты."
              : "Insufficient verified data. Structure and trendlines are withheld."}
          </span>
        </div>
      ) : (
        <>
          <div className="v7-structure-state">
            <span>{ru ? "Последние swing-точки" : "Recent swing evidence"}</span>
            <strong>{structure.latestSwingState}</strong>
          </div>
          <div className="v7-structure-metrics">
            <div>
              <span>{ru ? "Трендовые" : "Trendlines"}</span>
              <strong>{structure.trendlines.length}</strong>
            </div>
            <div>
              <span>{ru ? "BOS / Shift" : "BOS / Shift"}</span>
              <strong>{structure.events.length}</strong>
            </div>
            <div>
              <span>{ru ? "Swing-точки" : "Swing pivots"}</span>
              <strong>{structure.swings.length}</strong>
            </div>
          </div>
          <div className="v7-subtitle">
            {ru ? "ТРЕНДОВЫЕ ЛИНИИ" : "EXPLAINABLE TRENDLINES"}
            <span>{ru ? "ПО ПОДТВЕРЖДЁННЫМ ТОЧКАМ" : "PIVOT-ANCHORED"}</span>
          </div>
          {structure.trendlines.length === 0 && (
            <p className="v7-sub-empty">
              {ru
                ? "Подходящих подтверждённых пар swing-точек нет. Ничего не дорисовываем."
                : "No valid separated confirmed pivot pairs. No imaginary lines."}
            </p>
          )}
          {structure.trendlines.map((line) => (
            <button
              key={line.id}
              type="button"
              className={"v7-structure-line" + (selectedLineId === line.id ? " selected" : "")}
              onClick={() => onShowLine(line)}
            >
              <div className="v7-line-row">
                <span className={"v7-line-mark " + line.side} />
                <strong>
                  {line.side === "support"
                    ? ru
                      ? "Линия поддержки"
                      : "Pivot support"
                    : ru
                      ? "Линия сопротивления"
                      : "Pivot resistance"}
                </strong>
                <span className={"v7-line-status " + line.status.toLowerCase()}>
                  {line.status === "ACTIVE"
                    ? ru
                      ? "Действует"
                      : "Active"
                    : ru
                      ? "Нарушена"
                      : "Broken"}
                </span>
              </div>
              <div className="v7-line-values">
                <span>
                  {format(line.anchors[0].price)} → {format(line.anchors[1].price)}
                </span>
                <small>
                  {ru ? "Касаний: " : "Pivot touches: "}
                  {line.touches}
                </small>
              </div>
              <div className="v7-line-action">
                {ru ? "Почему эти точки?" : "Explain anchors"} <ChevronRight size={13} />
              </div>
            </button>
          ))}
          <div className="v7-subtitle">
            {ru ? "СЛОМЫ СТРУКТУРЫ" : "STRUCTURE EVENTS"}
            <button type="button" onClick={onShowEvents}>
              {ru ? "На графике" : "Show on chart"} <ArrowUpRight size={12} />
            </button>
          </div>
          {structure.events.length === 0 && (
            <p className="v7-sub-empty">
              {ru
                ? "Нет подтверждённых закрытием сломов выбранных swing-уровней."
                : "No confirmed close-based breaks of observed swings."}
            </p>
          )}
          {structure.events
            .slice(-3)
            .reverse()
            .map((event) => (
              <button
                type="button"
                onClick={() => onSelectEvent?.(event.time)}
                className="v7-structure-event"
                key={event.time + ":" + event.kind}
              >
                <span className={"v7-event-symbol " + (event.kind.endsWith("UP") ? "up" : "down")}>
                  {event.kind.endsWith("UP") ? "↗" : "↘"}
                </span>
                <div>
                  <strong>{event.kind.replaceAll("_", " ")}</strong>
                  <small>
                    {ru ? "Закрытие " : "Closed at "}
                    {format(event.close)} · {ru ? "свинг " : "swing "}
                    {format(event.brokenPivot.price)}
                  </small>
                </div>
              </button>
            ))}
        </>
      )}
      <div className="v7-structure-footer">
        <ShieldCheck size={14} />
        <span>
          {ru
            ? "BOS — закрытие за подтверждённым swing. Shift — смена направления последовательности таких пробоев, не гарантированный разворот."
            : "BOS means a close beyond a confirmed swing. Shift means reversal of successive break direction, not a forecast."}
        </span>
      </div>
    </section>
  );
}
