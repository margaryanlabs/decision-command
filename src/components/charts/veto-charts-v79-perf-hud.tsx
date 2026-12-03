import {useEffect,useRef,useState} from "react";
import {Activity,ClipboardCopy,RotateCcw,X} from "lucide-react";
import {parseHighlightMode,type HighlightMode} from "@/domain/chart-smart-highlight";
import {summarizeV79GestureFrames,type V79GestureSummary}
  from "@/domain/veto-charts-v79-frame-samples";
import {
  appendV80Gesture,formatV80GestureReport,summarizeV80GestureSession,
  V80_MAX_GESTURES,
} from "@/domain/veto-charts-v80-perf-session";
import {
  v81CompareRendererSamples,v81ComparisonReport,v81RendererLabel,
  type V81RendererMode,
} from "@/domain/veto-charts-v81-renderer-comparison";
import "./veto-charts-v79-perf-hud.css";

/**
 * Available only under ?perf=1. A sampling rAF exists ONLY during an active
 * chart gesture (or its final release). Idle users never pay an animation tax.
 * All readings stay in React memory until the user explicitly copies them.
 */
export function VetoChartsV79PerfHud({ru,mode,onModeChange}:{
  ru:boolean;mode:V81RendererMode;onModeChange:(mode:V81RendererMode)=>void;
}){
  const [samplesByRenderer,setSamplesByRenderer]=useState<
    Record<V81RendererMode,V79GestureSummary[]>
  >({batch:[],legacy:[]});
  const [highlightSamples,setHighlightSamples]=useState<Record<string,V79GestureSummary[]>>({});
  const cohort=useRef<string|null>(null);
  const samples=samplesByRenderer[mode];
  const [running,setRunning]=useState(false);
  const [dismissed,setDismissed]=useState(false);
  const [notice,setNotice]=useState("");
  const summary=summarizeV80GestureSession(samples);
  const batchSummary=summarizeV80GestureSession(samplesByRenderer.batch);
  const legacySummary=summarizeV80GestureSession(samplesByRenderer.legacy);
  const comparison=v81CompareRendererSamples(samplesByRenderer.batch,samplesByRenderer.legacy);
  useEffect(()=>{
    if(dismissed)return;
    setRunning(false);
    const activeTouches=new Set<number>();
    const frames:number[]=[],input:number[]=[];
    let raf:number|null=null,prior=0;
    let pendingTouchAt:number|null=null;
    let finishPending=false;
    let cancelled=false;
    let sampledMode:HighlightMode="off",sampledPlot:SVGSVGElement|null=null,sampledEnd:string|null=null,sampledScope:string|null=null,sampledHistory:string|null=null;
    const sameObservation=()=>!!sampledPlot&&sampledPlot.isConnected&&sampledPlot.getAttribute("data-vcd-perf-snapshot")===sampledEnd&&sampledPlot.getAttribute("data-vcd-perf-scope")===sampledScope&&sampledPlot.getAttribute("data-vcd-perf-history")===sampledHistory&&sampledPlot.getAttribute("data-vcd-perf-renderer")===mode&&parseHighlightMode(sampledPlot.getAttribute("data-vcd-perf-highlight"))===sampledMode;
    const chartTarget=(event:PointerEvent):boolean=>{
      const target=event.target;
      return target instanceof Element &&
        Boolean(target.closest('svg[data-v15-chart-ink="obsidian"]'));
    };
    const stopFrame=()=>{
      if(raf!==null)window.cancelAnimationFrame(raf);
      raf=null;
    };
    const clearGesture=()=>{
      stopFrame();
      activeTouches.clear();
      frames.length=0;input.length=0;
      prior=0;pendingTouchAt=null;finishPending=false;sampledPlot=null;
      setRunning(false);
    };
    const frame=(now:number)=>{
      raf=null;
      if(cancelled||document.visibilityState!=="visible")return;
      if(!sameObservation()){clearGesture();return;}
      const active=activeTouches.size>0;
      if(active&&prior>0){
        const interval=now-prior;
        if(interval>0&&interval<=1000&&frames.length<2500)frames.push(interval);
      }
      if(pendingTouchAt!==null&&(active||finishPending)){
        const elapsed=now-pendingTouchAt;
        if(elapsed>=0&&elapsed<=1000&&input.length<2500)input.push(elapsed);
        pendingTouchAt=null;
      }
      prior=active?now:0;
      if(finishPending&&!active){
        finishPending=false;
        const snapshot=summarizeV79GestureFrames(frames,input);
        if(snapshot){
          const bucket=mode+":"+sampledMode;
          setHighlightSamples(previous=>({...previous,[bucket]:appendV80Gesture(previous[bucket]??[],snapshot)}));
          if(sampledMode==="off")setSamplesByRenderer(previous=>({...previous,
            [mode]:appendV80Gesture(previous[mode],snapshot),
          }));
          if(snapshot.frameCount<4||snapshot.touchSamples<1)
            setNotice(ru?"Слишком короткий свайп. Проведите пальцем дольше.":"Gesture too short. Swipe longer.");
          else setNotice("");
        }else
          setNotice(ru?"Недостаточно кадров. Попробуйте более длинный свайп.":"Not enough frames. Try a longer swipe.");
        setRunning(false);
        return; // no perpetual requestAnimationFrame loop while idle
      }
      if(active)raf=window.requestAnimationFrame(frame);
    };
    const requestFrame=()=>{
      if(raf===null&&!cancelled&&document.visibilityState==="visible")
        raf=window.requestAnimationFrame(frame);
    };
    const onDown=(event:PointerEvent)=>{
      if(event.pointerType!=="touch"||!chartTarget(event))return;
      const plot=(event.target as Element).closest<SVGSVGElement>('svg[data-v15-chart-ink="obsidian"]');
      if(!plot||plot.getAttribute("data-vcd-perf-renderer")!==mode||!plot.getAttribute("data-vcd-perf-snapshot")||!plot.getAttribute("data-vcd-perf-scope"))return;
      if(activeTouches.size&&plot!==sampledPlot){clearGesture();return;}
      if(activeTouches.size===0){
        const identity=JSON.stringify(["data-vcd-perf-scope","data-vcd-perf-snapshot","data-vcd-perf-history","data-vcd-perf-interval","data-vcd-perf-scale","data-v19-chart-theme","data-bars","data-end","viewBox"].map(name=>plot.getAttribute(name)));
        if(cohort.current!==null&&cohort.current!==identity){
          setNotice(ru?"Условия замера изменились. Верните исходный вид или сбросьте отчёт.":"Measurement conditions changed. Restore the initial view or reset the report.");
          return;
        }
        cohort.current=identity;
        sampledPlot=plot;sampledMode=parseHighlightMode(plot.getAttribute("data-vcd-perf-highlight"));sampledEnd=plot.getAttribute("data-vcd-perf-snapshot");
        sampledScope=plot.getAttribute("data-vcd-perf-scope");sampledHistory=plot.getAttribute("data-vcd-perf-history");
        frames.length=0;input.length=0;prior=0;
        pendingTouchAt=null;finishPending=false;
        setNotice("");
        setRunning(true);
      }
      activeTouches.add(event.pointerId);
      requestFrame();
    };
    const onMove=(event:PointerEvent)=>{
      if(!activeTouches.has(event.pointerId))return;
      // Input event -> next rAF callback, NOT touch-to-paint latency.
      pendingTouchAt=performance.now();
      requestFrame();
    };
    const onUp=(event:PointerEvent)=>{
      if(!activeTouches.delete(event.pointerId))return;
      if(activeTouches.size===0)finishPending=true;
      requestFrame();
    };
    const onCancel=(event:PointerEvent)=>{
      if(!activeTouches.has(event.pointerId))return;
      // Interrupted touches do not produce a usable measurement.
      clearGesture();
    };
    const onVisibility=()=>{
      if(document.visibilityState!=="visible")clearGesture();
    };
    const onLostCapture=(event:PointerEvent)=>{
      if(activeTouches.has(event.pointerId))clearGesture();
    };
    const onWindowBlur=()=>{if(activeTouches.size)clearGesture();};
    document.addEventListener("pointerdown",onDown,{capture:true,passive:true});
    document.addEventListener("pointermove",onMove,{capture:true,passive:true});
    document.addEventListener("pointerup",onUp,{capture:true,passive:true});
    document.addEventListener("pointercancel",onCancel,{capture:true,passive:true});
    document.addEventListener("lostpointercapture",onLostCapture,{capture:true,passive:true});
    document.addEventListener("visibilitychange",onVisibility);
    window.addEventListener("blur",onWindowBlur);
    return()=>{
      cancelled=true;
      stopFrame();
      document.removeEventListener("pointerdown",onDown,true);
      document.removeEventListener("pointermove",onMove,true);
      document.removeEventListener("pointerup",onUp,true);
      document.removeEventListener("pointercancel",onCancel,true);
      document.removeEventListener("lostpointercapture",onLostCapture,true);
      document.removeEventListener("visibilitychange",onVisibility);
      window.removeEventListener("blur",onWindowBlur);
    };
  },[dismissed,ru,mode]);

  const copyReport=async()=>{
    const base=v81ComparisonReport(samplesByRenderer.batch,samplesByRenderer.legacy)??formatV80GestureReport(samples);
    const highlights=Object.entries(highlightSamples).flatMap(([bucket,values])=>{const report=formatV80GestureReport(values);return report?[bucket+"\n"+report]:[];});
    const text=[base,...highlights].filter(Boolean).join("\n\n");
    if(!text)return;
    try{
      await navigator.clipboard.writeText(text);
      setNotice(ru?"Отчёт скопирован. Можно отправить его в чат.":"Report copied. You can share it.");
    }catch{
      setNotice(ru?"Не удалось скопировать: браузер заблокировал буфер обмена.":"Browser denied clipboard access.");
    }
  };

  if(dismissed)return null;
  return <aside className="v79-perf" aria-label={ru?"Измерение плавности VETO Charts":"VETO Charts frame measurement"}
    data-v79-perf-hud="true" data-v80-gesture-samples={summary?.gestures??0}
    data-vcd-perf-session={summary?JSON.stringify(summary):undefined}>
    <div className="v79-perf-head">
      <Activity size={15} aria-hidden="true"/>
      <strong>VETO / {ru?"ТЕСТ ПЛАВНОСТИ":"FRAME TEST"}</strong>
      <button type="button" onClick={()=>setDismissed(true)} aria-label={ru?"Закрыть тест":"Close test"}>
        <X size={15}/>
      </button>
    </div>
    <div className="v81-mode-select" role="group"
      aria-label={ru?"Сравнить способы отрисовки":"Compare chart renderers"}>
      <button type="button" aria-pressed={mode==="batch"} disabled={running}
        className={mode==="batch"?"active":""}
        onClick={()=>onModeChange("batch")}>BATCH / V79</button>
      <button type="button" aria-pressed={mode==="legacy"} disabled={running}
        className={mode==="legacy"?"active":""}
        onClick={()=>onModeChange("legacy")}>LEGACY / DOM</button>
    </div>
    <small>{ru?"Измеряем: ":"Measuring: "}{v81RendererLabel(mode)}.
      {" "}{ru?"Сделайте 5 одинаковых свайпов в каждом режиме.":"Do 5 similar swipes in each mode."}</small>
    <small>{running?(ru?"Измеряем жест…":"Measuring gesture…"):
      summary?(ru?"Медиана свайпов · Off":"Median across gestures · Off"):
        (ru?"Проведи пальцем по графику 5 раз":"Swipe the chart 5 times")}</small>
    <div className="v79-perf-values">
      <div><span>{ru?"FPS (медиана)":"MEDIAN rAF FPS"}</span>
        <strong>{summary?.medianFps.toFixed(1)??"—"}</strong></div>
      <div><span>P95 FRAME</span>
        <strong>{summary?summary.medianP95FrameMs+" ms":"—"}</strong></div>
      <div><span>TOUCH → RAF</span>
        <strong>{summary?.medianP95InputToRafMs!=null
          ?summary.medianP95InputToRafMs+" ms":"—"}</strong></div>
      <div><span>FRAMES 50ms+</span>
        <strong>{summary?summary.longFramePct+"%":"—"}</strong></div>
    </div>
    <small>{ru?"Свайпов: ":"Gestures: "}{summary?.gestures??0}/{V80_MAX_GESTURES}
      {" · "}{ru?"Кадров: ":"Frames: "}{summary?.frameCount??0}
      {" · "}{ru?"Касаний: ":"Touches: "}{summary?.touchSamples??0}</small>
    <div className="v81-comparison">
      <span>БЫСТРЫЙ / BATCH: {batchSummary?batchSummary.medianFps+" rAF FPS":"—"} ({batchSummary?.gestures??0})</span>
      <span>КОНТРОЛЬ / LEGACY: {legacySummary?legacySummary.medianFps+" rAF FPS":"—"} ({legacySummary?.gestures??0})</span>
      {comparison&&<strong>Δ BATCH − LEGACY: {comparison.deltaFps>0?"+":""}{comparison.deltaFps.toFixed(1)} FPS</strong>}
    </div>
    <div className="v81-comparison" data-vcd-highlight-performance>
      {(["off","subtle","smart","pro"] as const).map(highlight=>{const sample=summarizeV80GestureSession(highlightSamples[mode+":"+highlight]??[]);return <span key={highlight}>{highlight.toUpperCase()}: {sample?`${sample.medianFps} rAF FPS · P95 ${sample.medianP95FrameMs} ms · ${sample.gestures} gestures`:"—"}</span>;})}
      <small>{ru?"Перед каждым свайпом возвращайте исходный вид. Смена рынка, среза, масштаба или размеров требует сброса отчёта.":"Restore the initial view before each swipe. Changed market, snapshot, scale or size requires a report reset."}</small>
    </div>
    <div className="v80-perf-actions">
      <button type="button" onClick={()=>void copyReport()}
        disabled={!batchSummary&&!legacySummary&&!Object.values(highlightSamples).some(values=>values.length)}>
        <ClipboardCopy size={14}/>{ru?"Копировать отчёт":"Copy report"}
      </button>
      <button type="button" onClick={()=>{setSamplesByRenderer({batch:[],legacy:[]});setHighlightSamples({});cohort.current=null;setNotice("");}}
        disabled={running}>
        <RotateCcw size={13}/>{ru?"Сброс":"Reset"}
      </button>
    </div>
    {notice&&<small className="v80-perf-notice" role="status">{notice}</small>}
    <small className="v79-perf-caption">
      {ru
        ?"Данные только на этом устройстве. Измеряется частота вызовов браузера, не GPU FPS и не реальная задержка появления кадра."
        :"Local-only rAF cadence. Not GPU FPS or actual touch-to-photon latency."}
    </small>
  </aside>;
}
