/**
 * VETO Charts V87 — actual interactive, cinematic landing chart.
 *
 * A deterministic, explicitly labeled ILLUSTRATION, never a live quote or
 * trading signal. The production Hyperliquid feed remains in /veto-charts.
 * React + SVG, no Three.js/WebGL requirement (Android/legacy friendly).
 */
import {useEffect,useMemo,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {
  ArrowUpRight,ChartCandlestick,Layers3,Pause,Play,RotateCcw,ScanLine,
} from "lucide-react";
import "./veto-charts-v87-motion-chart.css";

type Frame="1H"|"4H"|"1D";
type DemoCandle={
  open:number;high:number;low:number;close:number;volume:number;
};
const PLOT={
  left:42,right:639,top:34,bottom:280,volumeBottom:323,
} as const;
const EXAMPLE_PATHS:Record<Frame,readonly number[]>={
  "1H":[38,41,39,44,46,43,48,52,49,47,53,57,54,59,63,60,57,62,67,65,61,68,72,69,73,70,75,78,72,68,74,80,77,82,79,84,87,85,91,89],
  "4H":[29,33,31,36,39,34,37,43,41,38,42,46,51,47,54,57,53,49,52,60,64,61,67,65,62,69,72,68,74,79,77,70,73,80,84,79,86,89,86,92],
  "1D":[35,39,33,30,34,38,42,39,36,41,46,43,48,51,48,45,50,57,62,58,55,61,65,68,64,70,66,73,76,72,79,75,80,84,82,87,85,90,86,93],
};

export function buildV87DemoCandles(frame:Frame):DemoCandle[]{
  const closes=EXAMPLE_PATHS[frame];
  return closes.map((close,i)=>{
    const open=i===0?close-3:closes[i-1]!+(i%4===0?-1:i%5===0?1:0);
    return {
      open,close,
      high:Math.min(99,Math.max(open,close)+2+(i*7)%5),
      low:Math.max(1,Math.min(open,close)-2-(i*3)%4),
      volume:6+(i*17)%21+(i%9===0?8:0),
    };
  });
}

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
  const [reducedMotion,setReducedMotion]=useState(false);
  const [hovered,setHovered]=useState<number|null>(null);
  const [pinned,setPinned]=useState<number|null>(null);
  const [showLevels,setShowLevels]=useState(true);
  const [showStructure,setShowStructure]=useState(true);
  const hostRef=useRef<HTMLDivElement|null>(null);
  const candles=useMemo(()=>buildV87DemoCandles(frame),[frame]);
  const total=candles.length;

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
    if(!hostRef.current||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(
      entries=>setInView(entries.some(entry=>entry.isIntersecting)),
      {threshold:.06},
    );
    observer.observe(hostRef.current);
    return()=>observer.disconnect();
  },[]);

  useEffect(()=>{
    if(!playing||!inView||reducedMotion)return;
    if(visibleCount>=total){setPlaying(false);return;}
    const id=window.setTimeout(
      ()=>setVisibleCount(count=>Math.min(total,count+1)),
      visibleCount===0?260:73,
    );
    return()=>window.clearTimeout(id);
  },[playing,inView,reducedMotion,visibleCount,total]);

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
    data-v87-motion-chart="true" data-frame={frame}
    data-rendered-candles={visibleCount}
    aria-label={ru?"Интерактивная демонстрация графика VETO":"Interactive VETO chart illustration"}>
    <div className="vc87-terminal-chrome">
      <div className="vc87-terminal-name">
        <div className="vc87-terminal-mark"><ChartCandlestick size={17}/></div>
        <div><strong>VETO <em>CHARTS</em></strong><small>RESEARCH STATION / PREVIEW</small></div>
      </div>
      <div className="vc87-window-dots" aria-hidden="true"><i/><i/><i/></div>
    </div>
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
            <stop offset="0" stopColor="#f8dfbd" stopOpacity=".85"/>
            <stop offset="1" stopColor="#e59b63" stopOpacity=".85"/>
          </linearGradient>
          <linearGradient id="vc87PathFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#e9aa75" stopOpacity=".2"/>
            <stop offset="1" stopColor="#e9aa75" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id="vc87Scan" x1="0" x2="1">
            <stop offset="0" stopColor="#f4c198" stopOpacity="0"/>
            <stop offset=".5" stopColor="#f4c198" stopOpacity=".22"/>
            <stop offset="1" stopColor="#f4c198" stopOpacity="0"/>
          </linearGradient>
          <filter id="vc87Glowy" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="5"/>
          </filter>
        </defs>
        {[55,105,155,205,255].map((y,i)=><g key={y}>
          <line x1="34" x2="646" y1={y} y2={y}
            stroke="#8f8991" strokeWidth=".7" strokeOpacity=".22"/>
          <text x="655" y={y+3} textAnchor="middle"
            fill="#9f9595" fontSize="10" fontFamily="monospace">{90-i*17}</text>
        </g>)}
        {[78,158,238,318,398,478,558,638].map(x=>
          <line key={x} x1={x} x2={x} y1="34" y2="325"
            stroke="#8f8991" strokeWidth=".7" strokeOpacity=".12"/>
        )}
        <g aria-hidden="true">
          <line x1="34" x2="646" y1="284" y2="284" stroke="#6d6569" strokeOpacity=".5"/>
          <text x="40" y="345" fontSize="10" fill="#87858e" fontFamily="monospace">T-40</text>
          <text x="333" y="345" fontSize="10" fill="#87858e" fontFamily="monospace">T-20</text>
          <text x="608" y="345" fontSize="10" fill="#87858e" fontFamily="monospace">T-01</text>
        </g>
        {showLevels&&visibleCount>=17&&<g className="vc87-level-lines">
          <line x1="60" x2="640" y1={toY(58)} y2={toY(58)}
            stroke="#d7a57b" strokeWidth="1" strokeDasharray="6 5" strokeOpacity=".67"/>
          <rect x="481" y={toY(58)-27} width="148" height="20" rx="5"
            fill="#332620" stroke="#8b5d43" strokeWidth=".8"/>
          <text x="489" y={toY(58)-13} fill="#f2be96" fontSize="10">
            {ru?"УРОВЕНЬ · ДЕМО":"LEVEL · DEMO"}
          </text>
        </g>}
        {showLevels&&visibleCount>=30&&<g className="vc87-level-lines">
          <line x1="60" x2="640" y1={toY(76)} y2={toY(76)}
            stroke="#b9ccca" strokeWidth="1" strokeDasharray="4 6" strokeOpacity=".36"/>
        </g>}
        {showStructure&&played.length>1&&<g>
          <path d={graphLine} fill="none" stroke="#e79e6f" strokeWidth="10"
            strokeLinecap="round" strokeLinejoin="round" opacity=".19"
            filter="url(#vc87Glowy)"/>
          <path d={graphLine} fill="none" stroke="url(#vc87StructureGradient)"
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
            className="vc87-structure-trail"/>
        </g>}
        {played.map((c,i)=>{
          const x=toX(i),bull=c.close>=c.open,upper=toY(Math.max(c.close,c.open));
          const h=Math.max(2,Math.abs(toY(c.close)-toY(c.open)));
          const shade=bull?"#edbd91":"#7299a0";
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
            stroke="#e9b58b" strokeWidth="1" strokeOpacity=".38" strokeDasharray="3 5"/>
          <circle cx={latestX} cy={toY(candles[lastIndex]!.close)} r="7"
            fill="#e9a972" opacity=".16" filter="url(#vc87Glowy)"/>
        </g>}
        {visibleCount>0&&<g aria-hidden="true">
          <line x1={selectedX} x2={selectedX} y1="35" y2="322"
            stroke="#d5c1b3" strokeDasharray="3 5" opacity=".24"/>
          <line x1="35" x2="639" y1={selectedY} y2={selectedY}
            stroke="#d5c1b3" strokeDasharray="3 5" opacity=".24"/>
          <circle cx={selectedX} cy={selectedY} r="4.5" fill="#edc29f"
            stroke="#17191f" strokeWidth="2"/>
        </g>}
      </svg>
      {selected&&visibleCount>0&&<div className="vc87-inspector" aria-live="off">
        <span>{ru?"СВЕЧА":"CANDLE"} {String(active+1).padStart(2,"0")} / {total}</span>
        <div><b>O</b> {selected.open} <b>H</b> {selected.high}
          <b>L</b> {selected.low} <b>C</b> {selected.close}</div>
      </div>}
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
