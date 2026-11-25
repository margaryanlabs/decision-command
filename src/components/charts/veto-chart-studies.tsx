import { useEffect, useState } from "react";
import { editChartStudy, readStudyTemplate, searchChartStudy, STUDY_TEMPLATE_KEY } from "@/domain/chart-tool-management";
import { Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import "./veto-chart-tool-management.css";
import { CHART_STUDIES, type ChartStudy } from "@/domain/chart-studies";
import "./veto-chart-studies.css";

export function VetoChartStudies({
  studies,
  onChange,
  ru,
}: {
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
  const [editing,setEditing]=useState<string|null>(null);
  const [template,setTemplate]=useState<ChartStudy[]|null>(null);
  const [notice,setNotice]=useState("");
  const editIndex=studies.findIndex(study=>study.id+":"+study.period===editing);
  useEffect(()=>{try{setTemplate(readStudyTemplate(JSON.parse(localStorage.getItem(STUDY_TEMPLATE_KEY)??"null")));}catch{}},[]);
  const available = searchChartStudy(query);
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
    (editIndex>=0 || studies.length < 8) &&
    !studies.some((study,index) => index!==editIndex && study.id === spec.id && study.period === length);
  const activeColor = spec?.id === id ? color : (spec?.color ?? color);

  return (
    <details className="veto-chart-studies vcp-study-manager">
      <summary>
        {ru ? "Индикаторы" : "Indicators"}
        {" · " + studies.length + "/8"}
      </summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!canAdd || !spec) return;
          const candidate:ChartStudy={id:spec.id,period:length,color:activeColor,dashed,width,...(editIndex>=0&&studies[editIndex]?.hidden?{hidden:true}:{})};
          if(editIndex>=0){const updated=editChartStudy(studies,editIndex,candidate);if(!updated)return;onChange(updated);setEditing(null);}
          else onChange([...studies,candidate]);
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
          {editIndex>=0?(ru?"Сохранить":"Save"):(ru ? "Добавить" : "Add")}
        </button>
        {editIndex>=0&&<button type="button" onClick={()=>setEditing(null)}>{ru?"Отмена":"Cancel"}</button>}
      </form>
      <div className="vcp-study-templates">
        <button type="button" onClick={()=>{try{localStorage.setItem(STUDY_TEMPLATE_KEY,JSON.stringify(studies));setTemplate(studies.map(s=>({...s})));setNotice(ru?"Шаблон сохранён":"Template saved");}catch{setNotice(ru?"Не удалось сохранить шаблон":"Template could not be saved");}}}>{ru?"Сохранить шаблон":"Save template"}</button>
        <button type="button" disabled={template===null} onClick={()=>{if(template===null)return;onChange(template.map(s=>({...s})));setEditing(null);setNotice(ru?"Шаблон применён":"Template applied");}}>{ru?"Применить шаблон":"Apply template"}</button>
        <small role="status">{notice}</small>
      </div>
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
                <span className="vcp-study-label">{label}</span>
                <button type="button" aria-label={(ru?"Настроить ":"Edit ")+label} title={ru?"Настройки":"Settings"} onClick={()=>{setQuery("");setEditing(study.id+":"+study.period);setId(study.id);setPeriod(String(study.period));setColor(study.color);setDashed(study.dashed);setWidth(study.width??1.5);}}><Pencil size={15}/></button>
                <button type="button"
                  aria-label={(study.hidden ? (ru ? "Показать " : "Show ") : (ru ? "Скрыть " : "Hide ")) + label}
                  aria-pressed={study.hidden !== true}
                  onClick={() => onChange(studies.map((item, position) =>
                    position === index ? { ...item, hidden: !item.hidden } : item))}>
                  {study.hidden ? <EyeOff size={15}/> : <Eye size={15}/>}
                </button>
                <button
                  type="button"
                  aria-label={(ru ? "Удалить " : "Remove ") + label}
                  onClick={() =>
                    {onChange(studies.filter((_, item) => item !== index));if(editIndex===index)setEditing(null);}
                  }
                >
                  <Trash2 size={15}/>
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
