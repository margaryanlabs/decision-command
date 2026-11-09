import { useEffect, useRef, useState } from "react";
import { Activity, Check, ClipboardCopy, Eye, EyeOff, MousePointer2, X } from "lucide-react";
import {
  evaluateV102VisualQa,
  type V102Rect,
  type V102VisualQaResult,
} from "@/domain/veto-charts-v102-visual-qa";

type GestureCounts = { started: number; moved: number; completed: number; canceled: number };
const emptyGesture = (): GestureCounts => ({started:0,moved:0,completed:0,canceled:0});
const rect = (node: Element | null): V102Rect | null => {
  if (!node) return null;
  const r = node.getBoundingClientRect();
  return {x:r.left,y:r.top,width:r.width,height:r.height};
};
const checkLayout = (): V102VisualQaResult => {
  const root = document.documentElement;
  const scenario = document.querySelector("[data-v97-scenario-focus]");
  const compact = scenario?.getAttribute("data-v100-density") === "compact";
  const targets = compact
    ? [...document.querySelectorAll("[data-v100-compact-bar] button")].map(node => {
      const r = node.getBoundingClientRect();
      return {width:r.width,height:r.height};
    }) : [];
  return evaluateV102VisualQa({
    viewportWidth: root.clientWidth,
    viewportHeight: window.innerHeight,
    documentWidth: root.scrollWidth,
    chart: rect(document.querySelector(".v10-canvas")),
    scenario: rect(scenario), compact, targets,
  });
};

/** Opt-in, preview-only QA instrument. No telemetry, storage or automatic
 * collection. Only aggregate gesture counts; no mouse coordinates survive. */
export function VetoChartsV102MobileQa({ru}:{ru:boolean}) {
  const [open,setOpen] = useState(false);
  const [tracking,setTracking] = useState(false);
  const [report,setReport] = useState<V102VisualQaResult|null>(null);
  const [gestures,setGestures] = useState<GestureCounts>(emptyGesture);
  const [message,setMessage] = useState("");
  const counts = useRef<GestureCounts>(emptyGesture());
  const positions = useRef<Map<number,{x:number;y:number;moved:boolean}>>(new Map());

  useEffect(()=>{
    if (!tracking) return;
    const canvas=document.querySelector(".v10-canvas");
    if (!canvas) return;
    const down=(event:Event)=>{
      const e=event as PointerEvent;
      if(e.pointerType!=="touch")return;
      positions.current.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
      counts.current.started++;
    };
    const move=(event:Event)=>{
      const e=event as PointerEvent;
      const pos=positions.current.get(e.pointerId);
      if(!pos || pos.moved)return;
      if(Math.hypot(e.clientX-pos.x,e.clientY-pos.y)>=12){
        pos.moved=true;
        counts.current.moved++;
      }
    };
    const finish=(event:Event)=>{
      const e=event as PointerEvent;
      if(!positions.current.has(e.pointerId))return;
      positions.current.delete(e.pointerId);
      if(e.type==="pointercancel")counts.current.canceled++;
      else counts.current.completed++;
    };
    // Passive capture observes before the chart's own drag handler.
    // Never preventDefault, capturePointer, or change chart state.
    canvas.addEventListener("pointerdown",down,{capture:true,passive:true});
    window.addEventListener("pointermove",move,{capture:true,passive:true});
    window.addEventListener("pointerup",finish,{capture:true,passive:true});
    window.addEventListener("pointercancel",finish,{capture:true,passive:true});
    return()=>{
      canvas.removeEventListener("pointerdown",down,true);
      window.removeEventListener("pointermove",move,true);
      window.removeEventListener("pointerup",finish,true);
      window.removeEventListener("pointercancel",finish,true);
      positions.current.clear();
    };
  },[tracking]);

  const collect=()=>{
    setReport(checkLayout());
    setGestures({...counts.current});
    setMessage("");
  };
  const start=()=>{
    positions.current.clear();
    counts.current=emptyGesture();
    setGestures(emptyGesture());
    setTracking(true);
    setMessage(ru?"Проведи пальцем по свечам и останови запись.":"Swipe the candles, then stop recording.");
  };
  const stop=()=>{
    setTracking(false);
    setGestures({...counts.current});
    setMessage(ru?"Касания записаны локально. Запусти проверку геометрии.":"Local touch counts captured. Run layout check.");
  };
  const copy=async()=>{
    if(!report)return;
    const safe={
      ...report,
      gestureCounts:gestures,
      description:"Observed browser geometry and local touch counts; no screenshot or user data.",
    };
    try{
      await navigator.clipboard.writeText(JSON.stringify(safe,null,2));
      setMessage(ru?"Отчёт скопирован. Можно вставить в чат.":"Report copied. Paste it into chat.");
    }catch{
      setMessage(ru?"Буфер недоступен. Можно переписать показатели вручную.":"Clipboard unavailable. Read the figures above.");
    }
  };

  return <aside className="vc102-qa" aria-label={ru?"Мобильный QA VETO":"VETO mobile QA"}
    data-v102-preview-only="true" data-v102-open={open}>
    <button type="button" className="vc102-qa-toggle"
      aria-expanded={open} aria-controls="vc102-qa-detail"
      onClick={()=>setOpen(value=>!value)}>
      <Activity size={15} aria-hidden="true"/> QA V102
      {open?<EyeOff size={15} aria-hidden="true"/>:<Eye size={15} aria-hidden="true"/>}
    </button>
    {open&&<section className="vc102-qa-panel" id="vc102-qa-detail">
      <header>
        <div><strong>{ru?"Проверка на твоём экране":"Test on your screen"}</strong>
        <small>{ru?"Только превью · без отправки данных":"Preview only · no data sent"}</small></div>
        <button type="button" aria-label={ru?"Скрыть диагностику":"Hide diagnostics"}
          onClick={()=>setOpen(false)}><X size={17}/></button>
      </header>
      <p>{ru
        ?"Открой сценарий на графике, нажми «Измерить». Для жестов включи запись, проведи по свечам, затем останови."
        :"Open a chart scenario and press Measure. For touch events, record, swipe the candles, then stop."}</p>
      <div className="vc102-qa-actions">
        <button type="button" onClick={collect}><Check size={14}/>{ru?"Измерить":"Measure"}</button>
        <button type="button" onClick={tracking?stop:start} aria-pressed={tracking}>
          <MousePointer2 size={14}/>{tracking?(ru?"Стоп":"Stop"):(ru?"Касания":"Touches")}
        </button>
        <button type="button" onClick={()=>void copy()} disabled={!report}>
          <ClipboardCopy size={14}/>{ru?"Копировать":"Copy"}
        </button>
      </div>
      {report&&<div className="vc102-qa-results" role="status" aria-live="polite">
        <strong data-v102-qa-status={report.status}>
          {report.status==="PASS"?(ru?"Геометрия: без замечаний":"Geometry: no issues"):
            report.status==="ISSUES"?(ru?"Найдены замечания":"Layout issues found"):
            (ru?"Проверка неполная":"Incomplete check")}
        </strong>
        <span>{ru?"Экран":"Viewport"} {report.viewport.width} × {report.viewport.height}</span>
        <span>{ru?"Ширина документа":"Document width"} {report.viewport.documentWidth}</span>
        <span>{ru?"График":"Chart"} {report.chart
          ? `${report.chart.width} × ${report.chart.height}` : (ru?"не найден":"not found")}</span>
        <span>{ru?"Сценарий":"Scenario"}: {report.scenarioPresent
          ?(report.compact?(ru?"компактный":"compact"):(ru?"развёрнутый":"expanded"))
          :(ru?"не выбран":"not selected")}</span>
        <span>{ru?"Кнопок проверено":"Buttons measured"}: {report.tapTargetsMeasured}</span>
        <span>{ru?"Замечания":"Issues"}: {report.problems.length?
          report.problems.join(", "):(ru?"нет":"none")}</span>
      </div>}
      <small className="vc102-qa-gesture">
        {ru?"Касания":"Touch probe"}: {gestures.started} / {gestures.moved} / {gestures.completed} / {gestures.canceled}
        {" · "}{ru?"начало / движение / завершение / отмена":"down / moved / up / cancel"}
      </small>
      {message&&<small className="vc102-qa-message" role="status">{message}</small>}
      <small className="vc102-qa-note">{ru
        ?"PASS означает только проверку измеряемой геометрии, не реальную скорость FPS или успешность торговли."
        :"PASS covers measurable geometry only, not FPS or trading outcomes."}</small>
    </section>}
  </aside>;
}
