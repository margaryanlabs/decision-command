/**
 * VETO Charts V87 — actual interactive, cinematic landing chart.
 *
 * A deterministic, explicitly labeled ILLUSTRATION, never a live quote or
 * trading signal. The production Hyperliquid feed remains in /veto-charts.
 * React + SVG, no Three.js/WebGL requirement (Android/legacy friendly).
 */
import {useEffect,useMemo,useRef,useState,type CSSProperties} from "react";
import {Link} from "@tanstack/react-router";
import {
  ArrowUpRight,ChartCandlestick,Layers3,Maximize2,Minimize2,Pause,Play,RotateCcw,ScanLine,
} from "lucide-react";
import "./veto-charts-v87-motion-chart.css";

import {buildV87DemoCandles,EXAMPLE_PATHS,type Frame,type DemoCandle} from "@/domain/veto-charts-v87-demo-candles";
import {
  v89ClampVisibleCandles,v89ConfirmedDemoPivots,v89ReplayDelayMs,
  type V89ReplaySpeed,
} from "@/domain/veto-charts-v89-hero-scene";
import "./veto-charts-v89-hero-scene.css";
const PLOT={left:42,right:639,top:34,bottom:280,volumeBottom:323} as const;
const toY=(value:number)=>PLOT.bottom-value*2.35;
const toX=(index:number)=>PLOT.left+11+index*14.0;

function rounded(value:number):string{return Math.round(value).toString();}
function averageLine(candles:readonly DemoCandle[],visible:number):string{
  if(!visible)return "";
  let sum=0;
  return candles.slice(0,visible).map((c,i)=>{
    sum+=c.close;
    const count=Math.min(7,i+1);
    if(i>=7)sum-=candles[i-7]!.close;
    return (i===0?"M":"L")+rounded(toX(i))+" "+rounded(toY(sum/count));
  }).join(" ");
}

export function VetoV87MotionChart({ru}:{ru:boolean}){
  const [frame,setFrame]=useState<Frame>("4H");
  const [visibleCount,setVisibleCount]=useState(0);
  const [playing,setPlaying]=useState(true);
  const [inView,setInView]=useState(true);
  const [pageVisible,setPageVisible]=useState(true);
  const [playbackSpeed,setPlaybackSpeed]=useState<V89ReplaySpeed>(1);
  const [reducedMotion,setReducedMotion]=useState(false);
  const [hovered,setHovered]=useState<number|null>(null);
  const [pinned,setPinned]=useState<number|null>(null);
  const [fullscreen,setFullscreen]=useState(false);
  const [fullscreenUnavailable,setFullscreenUnavailable]=useState(false);
  const [showLevels,setShowLevels]=useState(true);
  const [showStructure,setShowStructure]=useState(true);
  const hostRef=useRef<HTMLDivElement|null>(null);
  const candles=useMemo(()=>buildV87DemoCandles(frame),[frame]);
  const total=candles.length;
  const pivots=useMemo(
    ()=>v89ConfirmedDemoPivots(candles,visibleCount),
    [candles,visibleCount],
  );
  const latestPivot=pivots.at(-1)??null;

  useEffect(()=>{
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>{
      setReducedMotion(media.matches);
      if(media.matches){setVisibleCount(total);setPlaying(false);}
    };
    update();
    media.addEventListener?.("change",update);
    return()=>media.removeEventListener?.("change",update);
  },[total]);

  useEffect(()=>{
    const onVisibility=()=>setPageVisible(document.visibilityState==="visible");
    onVisibility();
    document.addEventListener("visibilitychange",onVisibility);
    return()=>document.removeEventListener("visibilitychange",onVisibility);
  },[]);

  useEffect(()=>{
    const sync=()=>setFullscreen(document.fullscreenElement===hostRef.current);
    document.addEventListener("fullscreenchange",sync);
    return()=>document.removeEventListener("fullscreenchange",sync);
  },[]);

  const toggleFullscreen=async()=>{
    const host=hostRef.current;
    if(!host)return;
    try{
      if(document.fullscreenElement===host){
        await document.exitFullscreen();
      }else if(typeof host.requestFullscreen==="function"){
        await host.requestFullscreen();
        setFullscreenUnavailable(false);
      }else{
        setFullscreenUnavailable(true);
      }
    }catch{
      // Fullscreen may be unavailable in embedded WebViews.
      // The interactive chart remains usable without claiming success.
      setFullscreenUnavailable(true);
    }
  };

  useEffect(()=>{
    if(!hostRef.current||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(
      entries=>setInView(entries.some(entry=>entry.isIntersecting)),
      {threshold:.06},
    );
    observer.observe(hostRef.current);
    return()=>observer.disconnect();
  },[]);

  useEffect(()=>{
    if(!playing||!inView||!pageVisible||reducedMotion)return;
    if(visibleCount>=total){setPlaying(false);return;}
    const id=window.setTimeout(
      ()=>setVisibleCount(count=>Math.min(total,count+1)),
      visibleCount===0?260:v89ReplayDelayMs(playbackSpeed),
    );
    return()=>window.clearTimeout(id);
  },[playing,inView,pageVisible,reducedMotion,visibleCount,total,playbackSpeed]);

  const chooseFrame=(next:Frame)=>{
    if(next===frame)return;
    setFrame(next);
    setHovered(null);setPinned(null);
    setVisibleCount(reducedMotion?EXAMPLE_PATHS[next].length:0);
    setPlaying(!reducedMotion);
  };
  const restart=()=>{
    setHovered(null);setPinned(null);
    setVisibleCount(reducedMotion?total:0);
    setPlaying(!reducedMotion);
  };
  const scrubTo=(count:number)=>{
    setVisibleCount(v89ClampVisibleCandles(count,total));
    setPlaying(false);
    setHovered(null);setPinned(null);
  };
  const lastIndex=Math.max(0,visibleCount-1);
  const pointerIndex=hovered??pinned;
  const active=pointerIndex!==null&&pointerIndex<visibleCount
    ?pointerIndex:lastIndex;
  const selected=candles[active];
  const played=candles.slice(0,visibleCount);
  const graphLine=averageLine(candles,visibleCount);
  const selectedX=toX(active);
  const selectedY=selected?toY(selected.close):PLOT.bottom;
  const latestX=toX(lastIndex);

  return <div ref={hostRef} className="vc87-terminal"
    onPointerMove={event=>{
      // Move visual-only spotlight without triggering React renders or touching price data.
      if(event.pointerType!=="mouse")return;
      const rect=event.currentTarget.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      event.currentTarget.style.setProperty("--vc91-pointer-x",
        ((event.clientX-rect.left)/rect.width*100).toFixed(1)+"%");
      event.currentTarget.style.setProperty("--vc91-pointer-y",
        ((event.clientY-rect.top)/rect.height*100).toFixed(1)+"%");
    }}
    onPointerLeave={event=>{
      event.currentTarget.style.removeProperty("--vc91-pointer-x");
      event.currentTarget.style.removeProperty("--vc91-pointer-y");
    }}
    data-v87-motion-chart="true" data-frame={frame}
    data-rendered-candles={visibleCount} data-v89-evidence-count={pivots.length}
    aria-label={ru?"Интерактивная демонстрация графика VETO":"Interactive VETO chart illustration"}>
    <div className="vc87-terminal-chrome">
      <div className="vc87-terminal-name">
        <div className="vc87-terminal-mark"><ChartCandlestick size={17}/></div>
        <div><strong>VETO <em>CHARTS</em></strong><small>RESEARCH STATION / PREVIEW</small></div>
      </div>
      <button type="button" className="vc93-expand" onClick={()=>void toggleFullscreen()}
        aria-label={fullscreen?(ru?"Свернуть демонстрацию графика":"Exit full-screen chart")
          :(ru?"Развернуть график на весь экран":"Expand chart to full screen")}
        aria-pressed={fullscreen} title={ru?"Полный экран":"Full screen"}>
        {fullscreen?<Minimize2 size={16}/>:<Maximize2 size={16}/>}
        <span>{fullscreen?(ru?"Свернуть":"Close"):(ru?"Развернуть":"Expand")}</span>
      </button>
    </div>
    {fullscreenUnavailable&&<div className="vc93-fullscreen-note" role="status">
      {ru?"Полный экран недоступен в этом браузере. График продолжает работать.":"Full screen is not supported here. The chart remains interactive."}
    </div>}
    <div className="vc87-terminal-toolbar">
      <div className="vc87-market-meta">
        <div className="vc87-demo-name">MARKET INTELLIGENCE</div>
        <strong>{ru?"Аналитическая модель":"Analytical model"} <span>· 01</span></strong>
        <small>{ru?"ДЕМО · НОРМАЛИЗОВАННЫЕ ДАННЫЕ":"DEMO · NORMALIZED DATA"}</small>
      </div>
      <div className="vc87-periods" role="group" aria-label={ru?"Масштаб демонстрации":"Demo chart scale"}>
        {(["1H","4H","1D"] as const).map(next=>
          <button key={next} type="button" aria-pressed={frame===next}
            onClick={()=>chooseFrame(next)}>{next}</button>
        )}
      </div>
    </div>
    <div className="vc87-chart-stage">
      <div className="vc87-stage-halo" aria-hidden="true"/>
      <div className="vc89-chart-atmosphere" aria-hidden="true">
        <i/><i/><i/>
      </div>
      <div className="vc87-chart-top-label">
        <span><i/>{ru?"СЦЕНАРИЙ ВОСПРОИЗВЕДЕНИЯ":"REPLAY SCENARIO"}</span>
        <span>{rounded(visibleCount/total*100)}%</span>
      </div>
      <svg viewBox="0 0 680 355" preserveAspectRatio="xMidYMid meet"
        className="vc87-chart-svg" role="img"
        onPointerLeave={()=>setHovered(null)}
        aria-label={ru?"Анимированные демонстрационные свечи, не реальные цены":"Animated demonstration candles, not actual market quotes"}>
        <defs>
          <linearGradient id="vc87StructureGradient" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#e9e9ec" stopOpacity=".85"/>
            <stop offset="1" stopColor="#9aa9ba" stopOpacity=".85"/>
          </linearGradient>
          <linearGradient id="vc87PathFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ff553d" stopOpacity=".2"/>
            <stop offset="1" stopColor="#ff553d" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id="vc87Scan" x1="0" x2="1">
            <stop offset="0" stopColor="#e9e9ec" stopOpacity="0"/>
            <stop offset=".5" stopColor="#e9e9ec" stopOpacity=".22"/>
            <stop offset="1" stopColor="#e9e9ec" stopOpacity="0"/>
          </linearGradient>
          <filter id="vc87Glowy" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="5"/>
          </filter>
        </defs>
        {[55,105,155,205,255].map((y,i)=><g key={y}>
          <line x1="34" x2="646" y1={y} y2={y}
            stroke="#9aa9ba" strokeWidth=".7" strokeOpacity=".22"/>
          <text x="655" y={y+3} textAnchor="middle"
            fill="#959ba5" fontSize="10" fontFamily="monospace">{90-i*17}</text>
        </g>)}
        {[78,158,238,318,398,478,558,638].map(x=>
          <line key={x} x1={x} x2={x} y1="34" y2="325"
            stroke="#9aa9ba" strokeWidth=".7" strokeOpacity=".12"/>
        )}
        <g aria-hidden="true">
          <line x1="34" x2="646" y1="284" y2="284" stroke="#34373e" strokeOpacity=".5"/>
          <text x="40" y="345" fontSize="10" fill="#959ba5" fontFamily="monospace">T-40</text>
          <text x="333" y="345" fontSize="10" fill="#959ba5" fontFamily="monospace">T-20</text>
          <text x="608" y="345" fontSize="10" fill="#959ba5" fontFamily="monospace">T-01</text>
        </g>
        {showLevels&&visibleCount>=17&&<g className="vc87-level-lines">
          <line x1="60" x2="640" y1={toY(58)} y2={toY(58)}
            stroke="#ff553d" strokeWidth="1" strokeDasharray="6 5" strokeOpacity=".67"/>
          <rect x="481" y={toY(58)-27} width="148" height="20" rx="5"
            fill="#191b21" stroke="#5a1929" strokeWidth=".8"/>
          <text x="489" y={toY(58)-13} fill="#ff553d" fontSize="10">
            {ru?"УРОВЕНЬ · ДЕМО":"LEVEL · DEMO"}
          </text>
        </g>}
        {showLevels&&visibleCount>=30&&<g className="vc87-level-lines">
          <line x1="60" x2="640" y1={toY(76)} y2={toY(76)}
            stroke="#9aa9ba" strokeWidth="1" strokeDasharray="4 6" strokeOpacity=".36"/>
        </g>}
        {showStructure&&played.length>1&&<g>
          <path d={graphLine} fill="none" stroke="#dce5ed" strokeWidth="10"
            strokeLinecap="round" strokeLinejoin="round" opacity=".19"
            filter="url(#vc87Glowy)"/>
          <path d={graphLine} fill="none" stroke="url(#vc87StructureGradient)"
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
            className="vc87-structure-trail"/>
        </g>}
        {showStructure&&pivots.slice(-4).map(pivot=>{
          const x=toX(pivot.index);
          const y=toY(pivot.value);
          const isHigh=pivot.kind==="high";
          const label=ru?(isHigh?"МАКС · ДЕМО":"МИН · ДЕМО"):
            (isHigh?"SWING H · DEMO":"SWING L · DEMO");
          const labelY=Math.min(270,Math.max(42,y+(isHigh?-13:18)));
          return <g key={`${pivot.index}-${pivot.kind}`}
            className="vc89-pivot" data-v89-confirmed-at={pivot.confirmedAt}
            aria-label={label}>
            <circle cx={x} cy={y} r="11" fill="none"
              stroke="#ff553d" strokeWidth=".8" opacity=".36"/>
            <circle cx={x} cy={y} r="4.4" fill="#0e1014"
              stroke="#e9e9ec" strokeWidth="1.3"/>
            <line x1={x} y1={y} x2={x} y2={labelY+(isHigh?3:-8)}
              stroke="#959ba5" strokeWidth=".8" strokeDasharray="2 3"/>
            <text x={Math.min(542,Math.max(44,x+9))} y={labelY}
              fontSize="9" fill="#ff553d" letterSpacing=".6">
              {label}
            </text>
          </g>;
        })}
        {played.map((c,i)=>{
          const x=toX(i),bull=c.close>=c.open,upper=toY(Math.max(c.close,c.open));
          const h=Math.max(2,Math.abs(toY(c.close)-toY(c.open)));
          // Reuse VETO terminal bull/bear ink, not the unrelated V87 palette.
          const shade=bull?"#3acb9e":"#ff553d";
          return <g key={i} className="vc87-candle" style={{animationDelay:"0ms"}}>
            <line x1={x} x2={x} y1={toY(c.high)} y2={toY(c.low)}
              stroke={shade} strokeWidth="1.5"/>
            <rect x={x-4.1} y={upper} width="8.2" height={h}
              rx="1.35" fill={shade}/>
            <rect x={x-3.3} y={322-c.volume*.55} width="6.6"
              height={c.volume*.55} fill={shade} opacity=".32"/>
            <rect x={x-7} y={PLOT.top} width="14" height={PLOT.volumeBottom-PLOT.top}
              fill="transparent" role="button" tabIndex={0}
              aria-label={ru?`Демо-свеча ${i+1}`:`Demo candle ${i+1}`}
              onPointerEnter={()=>setHovered(i)}
              onFocus={()=>setHovered(i)}
              onBlur={()=>setHovered(null)}
              onClick={()=>setPinned(current=>current===i?null:i)}
              onKeyDown={event=>{
                if(event.key==="Enter"||event.key===" "){
                  event.preventDefault();setPinned(current=>current===i?null:i);
                }
              }}/>
          </g>;
        })}
        {visibleCount>0&&<g className="vc87-scan-head" aria-hidden="true">
          <rect x={latestX-18} y="35" width="36" height="288" fill="url(#vc87Scan)"/>
          <line x1={latestX} x2={latestX} y1="35" y2="323"
            stroke="#ff553d" strokeWidth="1" strokeOpacity=".38" strokeDasharray="3 5"/>
          <circle cx={latestX} cy={toY(candles[lastIndex]!.close)} r="7"
            fill="#ff553d" opacity=".16" filter="url(#vc87Glowy)"/>
        </g>}
        {visibleCount>0&&<g aria-hidden="true">
          <line x1={selectedX} x2={selectedX} y1="35" y2="322"
            stroke="#9aa9ba" strokeDasharray="3 5" opacity=".24"/>
          <line x1="35" x2="639" y1={selectedY} y2={selectedY}
            stroke="#9aa9ba" strokeDasharray="3 5" opacity=".24"/>
          <circle cx={selectedX} cy={selectedY} r="4.5" fill="#e9e9ec"
            stroke="#07080b" strokeWidth="2"/>
        </g>}
      </svg>
      {showStructure&&latestPivot&&<div className="vc89-evidence" aria-live="off">
        <span className="vc89-evidence-label">
          {ru?"ПОДТВЕРЖДЁННЫЙ ПИВОТ · ДЕМО":"CONFIRMED PIVOT · DEMO"}
        </span>
        <strong>
          {latestPivot.kind==="high"?(ru?"Локальный максимум":"Local swing high"):
            (ru?"Локальный минимум":"Local swing low")}
          <span>{latestPivot.value.toFixed(1)}</span>
        </strong>
        <small>{ru?"Только после двух следующих свечей":"Only after two following candles"}</small>
      </div>}
      {selected&&visibleCount>0&&<div className="vc87-inspector" aria-live="off">
        <span>{ru?"СВЕЧА":"CANDLE"} {String(active+1).padStart(2,"0")} / {total}</span>
        <div><b>O</b> {selected.open} <b>H</b> {selected.high}
          <b>L</b> {selected.low} <b>C</b> {selected.close}</div>
      </div>}
    </div>
    <div className="vc89-scrubber">
      <div className="vc89-scrubber-meta">
        <span>{ru?"ВРЕМЕННАЯ ШКАЛА · ДЕМО":"RESEARCH TIMELINE · DEMO"}</span>
        <span>{String(visibleCount).padStart(2,"0")} / {total}</span>
      </div>
      <input type="range" min={0} max={total} step={1}
        value={visibleCount}
        aria-label={ru?"Перемотать демонстрационный график":"Scrub demonstration chart"}
        onChange={event=>scrubTo(Number(event.target.value))}
        style={{"--vc89-progress":`${rounded(visibleCount/total*100)}%`} as CSSProperties}
        data-v89-scrubber="true"/>
      <div className="vc89-scrubber-stages" aria-hidden="true">
        <span>OBSERVE</span><span>VERIFY</span><span>EXPLORE</span>
      </div>
    </div>
    <div className="vc87-controller">
      <div className="vc87-switches" role="group" aria-label={ru?"Демонстрационные слои":"Demo overlays"}>
        <button type="button" aria-pressed={showStructure} onClick={()=>setShowStructure(v=>!v)}>
          <ScanLine size={14}/>{ru?"Структура":"Structure"}
        </button>
        <button type="button" aria-pressed={showLevels} onClick={()=>setShowLevels(v=>!v)}>
          <Layers3 size={14}/>{ru?"Уровни":"Levels"}
        </button>
      </div>
      <div className="vc87-replay-actions">
        <button type="button" className="vc89-speed"
          aria-label={ru?"Скорость построения графика":"Chart replay speed"}
          title={ru?"Скорость":"Speed"}
          onClick={()=>setPlaybackSpeed(speed=>speed===1?2:speed===2?.5:1)}>
          {playbackSpeed}×
        </button>
        <button type="button" onClick={restart}
          aria-label={ru?"Повторить анимацию":"Replay chart animation"} title={ru?"Повторить":"Replay"}>
          <RotateCcw size={15}/>
        </button>
        <button type="button" className="vc87-play-btn" onClick={()=>{
          if(reducedMotion)return;
          if(visibleCount===total)setVisibleCount(0);
          setPlaying(v=>!v||visibleCount===total);
        }} aria-label={playing?(ru?"Пауза":"Pause"):(ru?"Воспроизвести":"Play")}
          aria-pressed={playing} disabled={reducedMotion}>
          {playing?<Pause size={14}/>:<Play size={14}/>}
          {playing?(ru?"Пауза":"Pause"):(ru?"Пуск":"Play")}
        </button>
      </div>
    </div>
    <div className="vc87-bottom-row">
      <p>{ru
        ?"Интерактивная визуализация · нормализованные условные данные. Не котировки и не торговый сигнал."
        :"Interactive illustration · normalized example data. Not quotes or trade signals."}</p>
      <Link to="/veto-charts">{ru?"Реальный терминал":"Real terminal"}<ArrowUpRight size={14}/></Link>
    </div>
  </div>;
}
