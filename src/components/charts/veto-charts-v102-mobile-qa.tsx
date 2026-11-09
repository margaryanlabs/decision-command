import { useEffect, useRef, useState } from "react";
import type { ChartViewport } from "@/domain/chart-viewport";
import { Activity, Check, ClipboardCopy, Eye, EyeOff, MousePointer2, X } from "lucide-react";
import {
  evaluateV102VisualQa,
  type V102Rect,
  type V102VisualQaResult,
} from "@/domain/veto-charts-v102-visual-qa";
import {
  emptyV103GestureCounts, summarizeV103Gesture, verifyV103Gesture,
  type V103GestureCounts, type V103GestureSnapshot,
} from "@/domain/veto-charts-v103-gesture-proof";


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
export function VetoChartsV102MobileQa({ru, viewport, sliceKey, ready}:{
  ru:boolean;
  viewport:ChartViewport;
  sliceKey:string;
  ready:boolean;
}) {
  const [open,setOpen] = useState(false);
  const [tracking,setTracking] = useState(false);
  const [report,setReport] = useState<V102VisualQaResult|null>(null);
  const [gestures,setGestures] = useState<V103GestureCounts>(emptyV103GestureCounts);
  const [message,setMessage] = useState("");
  const counts = useRef<V103GestureCounts>(emptyV103GestureCounts());
  const currentProbe = useRef<V103GestureSnapshot>({viewport, sliceKey, ready});
  currentProbe.current = {viewport, sliceKey, ready};
  const positions = useRef<Map<number,{
    x:number;y:number;moved:boolean;start:V103GestureSnapshot;
  }>>(new Map());
  const gestureSummary = summarizeV103Gesture(gestures);
  const [manualCopy,setManualCopy] = useState("");

  useEffect(()=>{
    if (!tracking) return;
    const canvas=document.querySelector(".v10-canvas");
    if (!canvas) return;
    const down=(event:Event)=>{
      const e=event as PointerEvent;
      if(e.pointerType!=="touch")return;
      positions.current.set(e.pointerId,{
        x:e.clientX,y:e.clientY,moved:false,
        start:{...currentProbe.current,viewport:{...currentProbe.current.viewport}},
      });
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
      const pos=positions.current.get(e.pointerId);
      if(!pos)return;
      positions.current.delete(e.pointerId);
      if(e.type==="pointercancel"){
        counts.current.canceled++;
        if(pos.moved)counts.current.inconclusive++;
        return;
      }
      counts.current.completed++;
      if(!pos.moved)return;
      // Let the chart complete React state updates from pointer handlers
      // before comparing its authoritative viewport. We never alter it.
      window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
        const proof=verifyV103Gesture(pos.start,currentProbe.current,true);
        if(proof.proof==="VIEW_CHANGED")counts.current.viewportChanged++;
        else if(proof.proof==="NO_VIEW_CHANGE")counts.current.viewportUnchanged++;
        else counts.current.inconclusive++;
        setGestures({...counts.current});
      }));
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
    // Hide our own overlay during the synchronous geometry inspection.
    // Otherwise an open QA sheet can occlude the very chart it measures.
    const panel=document.querySelector(".vc102-qa-panel") as HTMLElement|null;
    if(panel)panel.style.visibility="hidden";
    const measured=checkLayout();
    if(panel)panel.style.visibility="";
    setReport(measured);
    setGestures({...counts.current});
    setMessage(ru?"Проверена геометрия сайта без перекрытия окном QA.":"Layout measured with QA sheet visually hidden.");
  };
  const start=()=>{
    positions.current.clear();
    counts.current=emptyV103GestureCounts();
    setGestures(emptyV103GestureCounts());
    setTracking(true);
    setOpen(false);
    setManualCopy("");
    setMessage(ru
      ?"Запись включена. Проведи по свечам, затем снова открой QA V103 и нажми «Стоп»."
      :"Recording. Swipe candles, reopen QA V103, then press Stop.");
  };
  const stop=()=>{
    setTracking(false);
    setGestures({...counts.current});
    setMessage(ru
      ?"Жесты проверены локально. Измерь геометрию, затем скопируй отчёт."
      :"Local gestures assessed. Measure layout, then copy the report.");
  };
  const copy=async()=>{
    if(!report)return;
    const safe={
      ...report,
      gestureCounts:gestures,
      gestureProof:gestureSummary,
      description:"Measured browser geometry and touch-to-viewport evidence; no screenshot, raw pointer path, market or user data.",
    };
    const serialized=JSON.stringify(safe,null,2);
    try{
      await navigator.clipboard.writeText(serialized);
      setManualCopy("");
      setMessage(ru?"Отчёт скопирован. Можно вставить в чат.":"Report copied. Paste it into chat.");
    }catch{
      setManualCopy(serialized);
      setMessage(ru
        ?"Буфер недоступен. Выдели текст отчёта ниже и скопируй вручную."
        :"Clipboard unavailable. Select and copy the report text below.");
    }
  };

  return <aside className="vc102-qa" aria-label={ru?"Мобильный QA VETO":"VETO mobile QA"}
    data-v102-preview-only="true" data-v102-open={open}>
    <button type="button" className="vc102-qa-toggle"
      aria-expanded={open} aria-controls="vc102-qa-detail"
      onClick={()=>setOpen(value=>!value)}>
      <Activity size={15} aria-hidden="true"/> QA V103{tracking?" · REC":""}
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
        ?"Открой сценарий, нажми «Измерить». Затем включи «Касания» (окно QA свернётся), проведи по свечам, снова открой QA и нажми «Стоп». Только изменение области графика считается подтверждением жеста."
        :"Select a scenario and Measure. Start Touches (QA closes), swipe candles, reopen QA and Stop. Only an actual viewport change proves a gesture."}</p>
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
      <div className="vc103-gesture-proof" role="status" aria-live="polite"
        data-v103-gesture-proof={gestureSummary.status}>
        <strong>{ru?"Результат жестов":"Gesture result"}: {
          gestureSummary.status==="CONFIRMED"
            ?(ru?"Изменение графика подтверждено":"Chart viewport changed")
            :gestureSummary.status==="UNVERIFIED"
              ?(ru?"Палец двигался, график не изменился":"Finger moved; viewport unchanged")
              :gestureSummary.status==="INCONCLUSIVE"
                ?(ru?"Недостаточно достоверных данных":"Source/session inconclusive")
                :(ru?"Жесты ещё не проверены":"Gestures not yet tested")
        }</strong>
        <small>{ru
          ?"Без изменения графика жест не считается подтверждённым. У края истории движение может быть ограничено."
          :"A pointer move alone proves nothing. Pan may be clamped at the edge of history."}</small>
        <span>{ru?"Начало / движение / конец / отмена":"Down / moved / up / cancel"}:
          {" "}{gestures.started} / {gestures.moved} / {gestures.completed} / {gestures.canceled}</span>
        <span>{ru?"Изменился / не изменился / неясно":"Changed / unchanged / inconclusive"}:
          {" "}{gestures.viewportChanged} / {gestures.viewportUnchanged} / {gestures.inconclusive}</span>
      </div>
      {manualCopy&&<textarea readOnly value={manualCopy}
        aria-label={ru?"Отчёт QA для ручного копирования":"QA report for manual copy"}
        rows={7} onFocus={e=>e.currentTarget.select()}/>}

      {message&&<small className="vc102-qa-message" role="status">{message}</small>}
      <small className="vc102-qa-note">{ru
        ?"PASS означает только проверку измеряемой геометрии, не реальную скорость FPS или успешность торговли."
        :"PASS covers measurable geometry only, not FPS or trading outcomes."}</small>
    </section>}
  </aside>;
}
