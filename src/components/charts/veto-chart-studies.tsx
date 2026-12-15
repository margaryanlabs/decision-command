import {StudyTemplates} from "./veto-study-templates";
import { useState } from "react";
import { CHART_STUDIES, type ChartStudy } from "@/domain/chart-studies";
import "./veto-chart-studies.css";

export function VetoChartStudies({
  owner=null,
  studies,
  onChange,
  ru,
}: {
  owner?:string|null;
  studies: ChartStudy[];
  onChange: (studies: ChartStudy[]) => void;
  ru: boolean;
}) {
  const [query, setQuery] = useState("");
  const [id, setId] = useState<ChartStudy["id"]>("ema");
  const [period, setPeriod] = useState("21");
  const [color, setColor] = useState<string>(CHART_STUDIES[1].color);
  const [dashed, setDashed] = useState(false);
  const [width, setWidth] = useState(1.5);
  const available = CHART_STUDIES.filter((study) =>
    study.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const spec = available.find((study) => study.id === id) ?? available[0];
  const hasPeriod = spec && spec.id !== "vwap" && spec.id !== "anchored-vwap" && spec.id !== "obv";
  const length = hasPeriod
    ? spec.id === id
      ? Number(period)
      : spec.period
    : 1;
  const canAdd =
    spec &&
    Number.isInteger(length) &&
    length >= 1 &&
    length <= 240 &&
    studies.length < 8 &&
    !studies.some((study) => study.id === spec.id && study.period === length);
  const activeColor = spec?.id === id ? color : (spec?.color ?? color);

  return (
    <details className="veto-chart-studies">
      <summary>
        {ru ? "Индикаторы" : "Indicators"}
        {studies.length ? " · " + studies.length : ""}
      </summary>
      <StudyTemplates key={owner} owner={owner} studies={studies} onChange={onChange} ru={ru}/>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canAdd)
            onChange([
              ...studies,
              { id: spec.id, period: length, color: activeColor, dashed, width },
            ]);
        }}
      >
        <label>
          {ru ? "Поиск" : "Search"}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          {ru ? "Индикатор" : "Indicator"}
          <select
            value={spec?.id ?? ""}
            disabled={!spec}
            onChange={(event) => {
              const next = CHART_STUDIES.find(
                (study) => study.id === event.target.value,
              );
              if (!next) return;
              setId(next.id);
              setPeriod(String(next.period));
              setColor(next.color);
            }}
          >
            {!spec && (
              <option value="">{ru ? "Нет совпадений" : "No matches"}</option>
            )}
            {available.map((study) => (
              <option key={study.id} value={study.id}>
                {study.name}
              </option>
            ))}
          </select>
        </label>
        {hasPeriod && (
          <label>
            {ru ? "Период" : "Period"}
            <input
              type="number"
              min="1"
              max="240"
              step="1"
              value={spec.id === id ? period : spec.period}
              onChange={(event) => {
                setId(spec.id);
                setColor(activeColor);
                setPeriod(event.target.value);
              }}
            />
          </label>
        )}
        <label>
          {ru ? "Цвет" : "Color"}
          <input
            type="color"
            value={activeColor}
            onChange={(event) => {
              if (spec && spec.id !== id) {
                setId(spec.id);
                setPeriod(String(spec.period));
              }
              setColor(event.target.value);
            }}
          />
        </label>
        <label>
          {ru ? "Толщина" : "Line width"}
          <select value={width} onChange={event => setWidth(Number(event.target.value))}>
            {[1, 1.5, 2, 3, 4].map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="veto-chart-study-dashed">
          <input
            type="checkbox"
            checked={dashed}
            onChange={(event) => setDashed(event.target.checked)}
          />
          {ru ? "Пунктир" : "Dashed"}
        </label>
        <button type="submit" disabled={!canAdd}>
          {ru ? "Добавить" : "Add"}
        </button>
      </form>
      {studies.length > 0 && (
        <ul aria-label={ru ? "Индикаторы на графике" : "Active indicators"}>
          {studies.map((study, index) => {
            const name = CHART_STUDIES.find(
              (item) => item.id === study.id,
            )!.name;
            const label = study.period > 1 ? name + " " + study.period : name;
            return (
              <li key={study.id + ":" + study.period}>
                <span
                  className="veto-chart-study-swatch"
                  style={{ backgroundColor: study.color }}
                  aria-hidden="true"
                />
                <span>{label}</span>
                <button type="button"
                  aria-label={(study.hidden ? (ru ? "Показать " : "Show ") : (ru ? "Скрыть " : "Hide ")) + label}
                  aria-pressed={study.hidden !== true}
                  onClick={() => onChange(studies.map((item, position) =>
                    position === index ? { ...item, hidden: !item.hidden } : item))}>
                  {study.hidden ? (ru ? "Показать" : "Show") : (ru ? "Скрыть" : "Hide")}
                </button>
                <button
                  type="button"
                  aria-label={(ru ? "Удалить " : "Remove ") + label}
                  onClick={() =>
                    onChange(studies.filter((_, item) => item !== index))
                  }
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <small>
        {ru
          ? "Только закрытые свечи. VWAP рассчитан по HLC3 и объёму свечей. Для Anchored VWAP выберите свечу."
          : "Closed bars only. VWAP uses candle HLC3 and volume. Select a candle to anchor Anchored VWAP."}
      </small>
    </details>
  );
}
