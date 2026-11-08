import {useEffect,useState} from "react";
import {Activity,X} from "lucide-react";
import {summarizeV79GestureFrames,type V79GestureSummary}
  from "@/domain/veto-charts-v79-frame-samples";
import "./veto-charts-v79-perf-hud.css";

/**
 * Available only under ?perf=1, never mounted in the normal chart experience.
 * Records no identifiers, candle data, prices or network requests.
 * Test the same device on the same market/timeframe after the page settles.
 */
export function VetoChartsV79PerfHud({ru}:{ru:boolean}){
  const [summary,setSummary]=useState<V79GestureSummary|null>(null);
  const [running,setRunning]=useState(false);
  const [dismissed,setDismissed]=useState(false);
  useEffect(()=>{
    if(dismissed)return;
    const activeTouches=new Set<number>();
    const frames:number[]=[],input:number[]=[];
    let raf=0,prior=0;
    let pendingTouchAt:number|null=null;
    let finishPending=false;
    const chartTarget=(event:PointerEvent):boolean=>{
      const target=event.target;
      return target instanceof Element &&
        Boolean(target.closest('svg[data-v15-chart-ink="obsidian"]'));
    };
    const onDown=(event:PointerEvent)=>{
      if(event.pointerType!=="touch"||!chartTarget(event))return;
      if(activeTouches.size===0){
        frames.length=0;input.length=0;prior=0;
        pendingTouchAt=null;
        finishPending=false;
        setRunning(true);
      }
      activeTouches.add(event.pointerId);
    };
    const onMove=(event:PointerEvent)=>{
      if(!activeTouches.has(event.pointerId))return;
      // This is an input-to-next-rAF scheduling interval, not paint latency.
      pendingTouchAt=performance.now();
    };
    const onEnd=(event:PointerEvent)=>{
      if(!activeTouches.delete(event.pointerId))return;
      if(activeTouches.size===0)finishPending=true;
    };
    const onVisibility=()=>{
      if(document.visibilityState!=="visible"){
        activeTouches.clear();prior=0;pendingTouchAt=null;
        frames.length=0;input.length=0;finishPending=false;
        setRunning(false);
      }
    };
    const frame=(now:number)=>{
      if(document.visibilityState==="visible"){
        if(activeTouches.size>0&&prior>0){
          const interval=now-prior;
          if(interval>0&&interval<=1000&&frames.length<2500)frames.push(interval);
        }
        if(pendingTouchAt!==null&&activeTouches.size>0){
          const elapsed=performance.now()-pendingTouchAt;
          if(elapsed>=0&&elapsed<=1000&&input.length<2500)input.push(elapsed);
          pendingTouchAt=null;
        }
        prior=activeTouches.size>0?now:0;
        if(finishPending){
          finishPending=false;
          const snapshot=summarizeV79GestureFrames(frames,input);
          if(snapshot)setSummary(snapshot);
          setRunning(false);
        }
      }else prior=0;
      raf=window.requestAnimationFrame(frame);
    };
    document.addEventListener("pointerdown",onDown,{capture:true,passive:true});
    document.addEventListener("pointermove",onMove,{capture:true,passive:true});
    document.addEventListener("pointerup",onEnd,{capture:true,passive:true});
    document.addEventListener("pointercancel",onEnd,{capture:true,passive:true});
    document.addEventListener("visibilitychange",onVisibility);
    raf=window.requestAnimationFrame(frame);
    return()=>{
      window.cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown",onDown,true);
      document.removeEventListener("pointermove",onMove,true);
      document.removeEventListener("pointerup",onEnd,true);
      document.removeEventListener("pointercancel",onEnd,true);
      document.removeEventListener("visibilitychange",onVisibility);
    };
  },[dismissed]);
  if(dismissed)return null;
  return <aside className="v79-perf" aria-label={ru?"Измерение плавности VETO Charts":"VETO Charts frame measurement"}
    data-v79-perf-hud="true">
    <div className="v79-perf-head">
      <Activity size={15} aria-hidden="true"/>
      <strong>VETO / {ru?"ТЕСТ ПЛАВНОСТИ":"FRAME TEST"}</strong>
      <button type="button" onClick={()=>setDismissed(true)} aria-label={ru?"Закрыть тест":"Close test"}>
        <X size={15}/>
      </button>
    </div>
    <small>{running?(ru?"Измерение свайпа…":"Measuring gesture…"):
      summary?(ru?"Последний свайп":"Last gesture"):
        (ru?"Проведи пальцем по графику":"Swipe on the chart to sample")}</small>
    <div className="v79-perf-values">
      <div><span>rAF FPS</span><strong>{summary?.fps.toFixed(1)??"—"}</strong></div>
      <div><span>P95 FRAME</span><strong>{summary?summary.frameP95Ms+" ms":"—"}</strong></div>
      <div><span>TOUCH → RAF</span><strong>{
        summary?.touchToNextFrameP95Ms!=null
          ?summary.touchToNextFrameP95Ms+" ms":"—"
      }</strong></div>
      <div><span>FRAMES 50ms+</span><strong>{
        summary?summary.longFrameRatioPct+"%":"—"
      }</strong></div>
    </div>
    <small className="v79-perf-caption">
      {ru
        ?"Локальные измерения главного потока во время жеста. Не GPU FPS и не подтверждённая задержка отрисовки."
        :"Local main-thread samples during gestures. Not GPU FPS or verified paint latency."}
    </small>
    <small>{ru?"Кадров: ":"Frames: "}{summary?.frameCount??0}
      {" · "}{ru?"Касаний: ":"Touches: "}{summary?.touchSamples??0}</small>
  </aside>;
}
