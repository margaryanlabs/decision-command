/**
 * VETO Charts V87 — actual interactive, cinematic landing chart.
 *
 * The homepage uses archived or recently closed Hyperliquid candles.
 * The streaming terminal remains at /veto-charts.
 * React + SVG, no Three.js/WebGL requirement (Android/legacy friendly).
 */
import {useEffect,useId,useMemo,useRef,useState,type CSSProperties} from "react";
import {Link} from "@tanstack/react-router";
import {
  ArrowRight,ArrowUpRight,ChartCandlestick,Layers3,Maximize2,Minimize2,Pause,Play,RotateCcw,ScanLine,
} from "lucide-react";
import "./veto-charts-v87-motion-chart.css";

import {buildV87DemoCandles,EXAMPLE_PATHS,type Frame,type DemoCandle} from "@/domain/veto-charts-v87-demo-candles";
import {
  v89ClampVisibleCandles,v89ConfirmedDemoPivots,
  type V89ReplaySpeed,
} from "@/domain/veto-charts-v89-hero-scene";
import "./veto-charts-v89-hero-scene.css";
import {v106VerifiedDemoZones} from "@/domain/veto-charts-v106-preview-zones";
import {buildV107ProofReadout} from "@/domain/veto-charts-v107-proof-sequence";
import {buildV109Chapters, v109AtCount, v109ReplayDelay, type V109ChapterId} from "@/domain/veto-charts-v109-storyboard";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {LANDING_BTC_WAIT_CASE} from "@/domain/veto-landing-btc-archive";
import {projectLandingSnapshot,type LandingChartMode,type LandingSnapshot} from "@/domain/veto-landing-market";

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

/** Historical closed-bar EMA trace for the visible part of a verified snapshot.
 * No projected prices, synthetic bars or look-ahead values. */
function landingEmaPath(candles:readonly DemoCandle[],visible:number,period:number):string {
  if(visible<period)return "";
  const alpha=2/(period+1);
  let ema=candles[0]!.close;
  const result:string[]=[];
  for(let i=1;i<visible;i++){
    ema=alpha*candles[i]!.close+(1-alpha)*ema;
    if(i>=period-1)result.push((i===period-1?"M":"L")+rounded(toX(i))+" "+rounded(toY(ema)));
  }
  return result.join(" ");
}

export function VetoV87MotionChart({ru,compact=false,snapshot,mode:requestedMode="smart",terminalHref,landingFilm=false}:{
  ru:boolean;
  compact?:boolean;
  snapshot?:LandingSnapshot;
  mode?:LandingChartMode;
  terminalHref?:string;
  /** Presentation mode: historical replay only, no trading controls or false live claims. */
  landingFilm?:boolean;
}){
  const svgId=useId();
  const archiveCase = snapshot?.kind === "archive" ? LANDING_BTC_WAIT_CASE : null;
  const initialArchiveCount = 16;
  const [frame,setFrame]=useState<Frame>("4H");
  const [replayCount,setVisibleCount]=useState(archiveCase ? initialArchiveCount : compact?40:11);
  const [playing,setPlaying]=useState(!compact&&(!snapshot||!!archiveCase));
  const [filmRewinding,setFilmRewinding]=useState(false);
  // Manual pointer exploration is restricted to the verified historical landing film.
  const [filmHolding,setFilmHolding]=useState(false);
  const [filmInteracted,setFilmInteracted]=useState(false);
  const [inView,setInView]=useState(false);
  const [pageVisible,setPageVisible]=useState(true);
  const [playbackSpeed,setPlaybackSpeed]=useState<V89ReplaySpeed>(1);
  const [reducedMotion,setReducedMotion]=useState(false);
  const [hovered,setHovered]=useState<number|null>(null);
  const [pinned,setPinned]=useState<number|null>(null);
  const [fullscreen,setFullscreen]=useState(false);
  const [fullscreenUnavailable,setFullscreenUnavailable]=useState(false);
  const [showLevels,setShowLevels]=useState(true);
  const [showStructure,setShowStructure]=useState(true);
  const [researchTab,setResearchTab]=useState<"OBSERVE"|"EVIDENCE"|"RULE">("EVIDENCE");
  const hostRef=useRef<HTMLDivElement|null>(null);
  const plotRef=useRef<SVGSVGElement|null>(null);
  const candleRefs=useRef(new Map<number,SVGRectElement>());
  const projection=useMemo(()=>snapshot?projectLandingSnapshot(snapshot):null,[snapshot]);
  const candles=useMemo(()=>projection?.candles??buildV87DemoCandles(frame),[frame,projection]);
  const total=candles.length;
  const visibleCount=snapshot&&!archiveCase?total:Math.min(replayCount,total);
  // Presentation layers depend on time-ordered closed bars, never future prices.
  const mode:LandingChartMode=landingFilm
    ? visibleCount<27?"clean":visibleCount<34?"smart":"pro"
    : requestedMode;
  const filmStage=visibleCount>=total?3:visibleCount>=34?2:visibleCount>=27?1:0;
  const filmTitle=[
    ru?"Наблюдай движение":"Observe the movement",
    ru?"Раскрой структуру":"Reveal the structure",
    ru?"Проверь гипотезу":"Challenge the thesis",
    ru?"Нет подтверждения для входа":"Evidence over impulse",
  ][filmStage];
  const filmDetail=[
    ru?"Цена становится контекстом.":"Price becomes context, one close at a time.",
    ru?"Только подтверждённые экстремумы.":"Only verified market swings emerge.",
    ru?"Касание уровня ещё не подтверждает вход.":"A level touch is not a trade confirmation.",
    ru?"Пробой не получил устойчивого подтверждения.":"The recorded break failed to sustain confirmation.",
  ][filmStage];
  const activeBar=snapshot?.rows[visibleCount-1];
  const caseClose = archiveCase && activeBar ? archiveCase.closes.findIndex(row => row.closeTime === activeBar.closeTime) : -1;
  const numberLabel=(number:number)=>snapshot?formatVetoPrice(number):number.toFixed(1);
  const dateFormat=useMemo(()=>new Intl.DateTimeFormat(ru?"ru-RU":"en-GB",{
    timeZone:"UTC",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
  }),[ru]);
  const dateLabel=(time:number)=>dateFormat.format(time);
  const enableMarketOverlays=!!snapshot&&mode!=="clean";
  const chapters=useMemo(()=>buildV109Chapters(candles),[candles]);
  const storyboard=v109AtCount(candles,visibleCount);
  const pivots=useMemo(
    ()=>v89ConfirmedDemoPivots(candles,visibleCount),
    [candles,visibleCount],
  );
  const latestPivot=pivots.at(-1)??null;
  const visibleZones=useMemo(()=>v106VerifiedDemoZones(pivots,visibleCount),[pivots,visibleCount]);
  // Clean = price only; Smart = confirmed swing evidence; Pro = studies + volume.
  const fastEma=mode==="pro"&&snapshot?landingEmaPath(candles,visibleCount,8):"";
  const slowEma=mode==="pro"&&snapshot?landingEmaPath(candles,visibleCount,21):"";
  const lastConfirmedPivots=snapshot&&mode!=="clean"?pivots.slice(landingFilm?-2:-5):[];
  // Prior to the historical WAIT event, reveal only previously confirmed
  // price pivots: never expose the archive's future support/resistance.
  const filmKnownZones=landingFilm&&filmStage>=1
    ? (["low","high"] as const).flatMap(kind=>{
        const pivot=[...pivots].reverse().find(p=>p.kind===kind&&p.confirmedAt<visibleCount);
        return pivot&&projection?[{kind:kind==="low"?"support" as const:"resistance" as const,price:projection.toPrice(pivot.value)}]:[];
      })
    : [];
  const highTrend=mode==="pro"?pivots.filter(p=>p.kind==="high").slice(-2):[];
  const lowTrend=mode==="pro"?pivots.filter(p=>p.kind==="low").slice(-2):[];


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
    const target=plotRef.current;
    if(!target)return;
    if(typeof IntersectionObserver==="undefined"){
      // Old browsers have no visibility observer. Keep the demo usable.
      setInView(true);
      return;
    }
    const observer=new IntersectionObserver(
      entries=>setInView(entries.some(entry=>
        entry.isIntersecting&&entry.intersectionRatio>=.24)),
      {threshold:[0,.24]},
    );
    observer.observe(target);
    return()=>observer.disconnect();
  },[]);

  useEffect(()=>{
    if(!playing||!inView||!pageVisible||reducedMotion)return;
    if(visibleCount>=total){setPlaying(false);return;}
    const id=window.setTimeout(
      ()=>setVisibleCount(count=>Math.min(total,count+1)),
      landingFilm ? (caseClose >= 0 ? 1250 : 480)
        : archiveCase ? (caseClose >= 0 ? 1450 : 78)
        : visibleCount===0?260:v109ReplayDelay(visibleCount,chapters,playbackSpeed),
    );
    return()=>window.clearTimeout(id);
  },[playing,inView,pageVisible,reducedMotion,visibleCount,total,playbackSpeed,chapters,archiveCase,caseClose,landingFilm]);

  useEffect(()=>{
    if(!landingFilm||reducedMotion||!inView||!pageVisible||visibleCount<total)return;
    if(filmInteracted)return;
    // Visually dissolve the final frame before rewinding the historical data.
    const fade=window.setTimeout(()=>setFilmRewinding(true),4400);
    const rewind=window.setTimeout(()=>{
      setHovered(null);
      setPinned(null);
      setVisibleCount(initialArchiveCount);
      setPlaying(true);
    },5050);
    return()=>{window.clearTimeout(fade);window.clearTimeout(rewind);};
  },[landingFilm,filmInteracted,reducedMotion,inView,pageVisible,visibleCount,total]);
  useEffect(()=>{
    if(!inView||!pageVisible)setFilmRewinding(false);
  },[inView,pageVisible]);
  useEffect(()=>{
    if(!filmRewinding||visibleCount!==initialArchiveCount||!inView||!pageVisible)return;
    const reveal=window.setTimeout(()=>setFilmRewinding(false),160);
    return()=>window.clearTimeout(reveal);
  },[filmRewinding,visibleCount,inView,pageVisible]);

  useEffect(()=>{
    if(!landingFilm||!filmHolding||reducedMotion||!inView||!pageVisible)return;
    if(visibleCount>=total){setFilmHolding(false);return;}
    const id=window.setInterval(()=>setVisibleCount(count=>Math.min(total,count+1)),180);
    const stop=()=>setFilmHolding(false);
    window.addEventListener("pointerup",stop);
    window.addEventListener("pointercancel",stop);
    window.addEventListener("blur",stop);
    return()=>{
      window.clearInterval(id);
      window.removeEventListener("pointerup",stop);
      window.removeEventListener("pointercancel",stop);
      window.removeEventListener("blur",stop);
    };
  },[landingFilm,filmHolding,reducedMotion,inView,pageVisible,visibleCount,total]);

  const beginFilmTouch=()=>{
    if(!landingFilm||reducedMotion)return;
    setFilmInteracted(true);
    setPlaying(false);
    setFilmHolding(true);
    setVisibleCount(count=>Math.min(total,(count>=total?initialArchiveCount:count)+1));
  };
  const endFilmTouch=()=>setFilmHolding(false);
  const advanceFilmOnce=()=>{
    if(!landingFilm||reducedMotion)return;
    setFilmInteracted(true);
    setPlaying(false);
    setFilmHolding(false);
    setVisibleCount(count=>Math.min(total,(count>=total?initialArchiveCount:count)+1));
  };

  const chooseFrame=(next:Frame)=>{
    if(next===frame)return;
    setFrame(next);
    setHovered(null);setPinned(null);
    setVisibleCount(reducedMotion||compact?EXAMPLE_PATHS[next].length:0);
    setPlaying(!reducedMotion&&!compact);
  };
  const jumpChapter=(id:V109ChapterId)=>{
    const target=chapters.find(chapter=>chapter.id===id);
    if(!target)return;
    setVisibleCount(target.visibleCount);
    setPlaying(false);
    setHovered(null);setPinned(null);
    setResearchTab(id==="OBSERVE"?"OBSERVE":id==="TEST"?"RULE":"EVIDENCE");
  };
  const restart=()=>{
    setFilmHolding(false);
    setFilmInteracted(false);
    setHovered(null);setPinned(null);
    setVisibleCount(reducedMotion?total:archiveCase?initialArchiveCount:0);
    setPlaying(!reducedMotion);
  };
  const scrubTo=(count:number)=>{
    setVisibleCount(v89ClampVisibleCandles(count,total));
    setPlaying(false);
    setHovered(null);setPinned(null);
  };
  const lastIndex=Math.max(0,visibleCount-1);
  const marketZones=enableMarketOverlays&&projection&&snapshot
    ? (archiveCase
      ? caseClose>=0 ? [archiveCase.support,archiveCase.resistance] : filmKnownZones
      : [snapshot.analysis.supports[0],snapshot.analysis.resistances[0]])
      .filter(zone=>zone!==undefined).filter(zone=>zone.price>projection.floor&&zone.price<projection.ceiling)
    : [];
  const replayLabel = caseClose < 0 ? (ru ? "Читаем закрытия" : "Reading closes")
    : caseClose === 0 ? (ru ? "Уровень найден" : "Support identified")
    : caseClose === 1 ? (ru ? "Пробой · 1 из 2 закрытий" : "Break · 1 of 2 closes")
    : (ru ? "WAIT · возврат над уровнем" : "WAIT · back above support");
  const pointerIndex=hovered??pinned;
  const active=pointerIndex!==null&&pointerIndex<visibleCount
    ?pointerIndex:lastIndex;
  const selected=candles[active];
  const played=candles.slice(0,visibleCount);
  const marketCandle=snapshot?.rows[active];
  const reading=marketCandle??selected;
  const graphLine=averageLine(candles,visibleCount);
  const selectedX=toX(active);
  const selectedY=selected?toY(selected.close):PLOT.bottom;
  const latestX=toX(lastIndex);
  const research=buildV107ProofReadout(candles,visibleCount,pivots,visibleZones,pointerIndex);
  const focusPivot=storyboard?.current.id==="OBSERVE"?null:(storyboard?.currentPivot??null);
  const chapterId=storyboard?.current.id??"OBSERVE";
  const chapterText=chapterId==="OBSERVE"
    ?(ru?"Сначала наблюдаем закрытия и диапазон. Уровень появляется только после подтверждения."
      :"First observe closed candles and range. No level is promoted before confirmation.")
    :chapterId==="VERIFY"
      ?(ru?"Опорная свеча получила подтверждение от двух следующих закрытий. Источник можно проверить."
        :"Two subsequent closed candles confirm the observed pivot. Its evidence can be inspected.")
      :chapterId==="TEST"
        ?(ru?"Теперь сравниваем новые закрытия с уже известным уровнем — не угадываем будущую цену."
          :"Compare later closed candles to an already-known level, without predicting the next move.")
        :(ru?"Исторический эпизод завершён. Открой настоящий терминал и исследуй рыночный срез самостоятельно."
          :"Historical example complete. Open the actual terminal to inspect market evidence yourself.");
  const chapterTitle=chapterId==="OBSERVE"?(ru?"Наблюдение":"Observation"):
    chapterId==="VERIFY"?(ru?"Подтверждение структуры":"Structure confirmed"):
      chapterId==="TEST"?(ru?"Проверка уровня":"Level review"):
        (ru?"Вывод и доказательство":"Evidence summary");

  return <div ref={hostRef} className="vc87-terminal"
    onPointerMove={event=>{
      // Move visual-only spotlight without triggering React renders or touching price data.
      if(landingFilm||event.pointerType!=="mouse")return;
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
    data-v87-motion-chart="true" data-frame={snapshot?.frame??frame} data-landing-mode={snapshot?mode:undefined} data-landing-compact={compact||undefined}
    data-landing-film={landingFilm||undefined} data-film-stage={landingFilm?filmStage:undefined}
    data-film-rewinding={landingFilm?filmRewinding:undefined}
    data-archive-playing={archiveCase ? playing : undefined} data-archive-stage={archiveCase ? caseClose : undefined}
    data-rendered-candles={visibleCount} data-v89-evidence-count={pivots.length}
    data-v106-research-chart="confirmed-zones"
    data-v107-proof-stage={research.stage}
    data-v108-chart="intelligence-clean-motion"
    data-v109-scene={chapterId}
    aria-label={snapshot?(ru?"Закрытые свечи рынка":"Closed market candles"):
      ru?"Интерактивная демонстрация графика VETO":"Interactive VETO chart illustration"}>
    <div className="vc87-terminal-chrome">
      <div className="vc87-terminal-name">
        <div className="vc87-terminal-mark">{landingFilm
          ? <img src="/veto-mark.svg" alt="" width={33} height={33} loading="eager"/>
          : <ChartCandlestick size={17}/>}</div>
        <div>{landingFilm
          ? <><strong>VETO <em>CHARTS</em></strong><small>{ru?"ИНТЕЛЛЕКТ РЫНОЧНЫХ РЕШЕНИЙ":"DECISION INTELLIGENCE"}</small></>
          : <><strong>VETO <em>CHARTS</em></strong><small>{snapshot?"HYPERLIQUID / PERPETUAL":ru?"ИССЛЕДОВАНИЕ / ДЕМО":"RESEARCH STATION / PREVIEW"}</small></>}</div>
      </div>
      {landingFilm&&<span className="vl-film-header-proof"><i aria-hidden="true"/>{ru?"АРХИВНЫЙ ЭПИЗОД":"RECORDED CASE"}</span>}
      {!landingFilm&&<button type="button" className="vc93-expand" onClick={()=>void toggleFullscreen()}
        aria-label={fullscreen?(ru?"Свернуть демонстрацию графика":"Exit full-screen chart")
          :(ru?"Развернуть график на весь экран":"Expand chart to full screen")}
        aria-pressed={fullscreen} title={ru?"Полный экран":"Full screen"}>
        {fullscreen?<Minimize2 size={16}/>:<Maximize2 size={16}/>}
        <span>{fullscreen?(ru?"Свернуть":"Close"):(ru?"Развернуть":"Expand")}</span>
      </button>}
    </div>
    {fullscreenUnavailable&&<div className="vc93-fullscreen-note" role="status">
      {ru?"Полный экран недоступен в этом браузере. График продолжает работать.":"Full screen is not supported here. The chart remains interactive."}
    </div>}
    {landingFilm?<div className="vl-film-compact-market" aria-label={ru?"Исторический рынок Bitcoin":"Historical Bitcoin market"}>
      <strong>{snapshot?.market??"BTC"}<span> / USD</span></strong>
      <span>{ru?"ИСТОРИЧЕСКИЙ РЫНОК":"HISTORICAL MARKET"}</span>
    </div>:<div className="vc87-terminal-toolbar">
      <div className="vc87-market-meta">
        <div className="vc87-demo-name">{snapshot?"HYPERLIQUID":ru?"АНАЛИЗ РЫНКА":"MARKET INTELLIGENCE"}</div>
        <strong>{snapshot?`${snapshot.market} · ${snapshot.frame}`:ru?"Структура рынка":"Market structure"}</strong>
        <small>{snapshot?.kind==="archive"?(ru?"ИСТОРИЯ · USD":"HISTORICAL · USD"):
          snapshot?(ru?"ЗАКРЫТЫЕ СВЕЧИ · USD":"CLOSED CANDLES · USD"):
          ru?"ДЕМО · НОРМАЛИЗОВАННЫЕ ДАННЫЕ":"DEMO · NORMALIZED DATA"}</small>
      </div>
      {!snapshot&&<div className="vc87-periods" role="group" aria-label={ru?"Масштаб демонстрации":"Demo chart scale"}>
        {(["1H","4H","1D"] as const).map(next=>
          <button key={next} type="button" aria-pressed={frame===next}
            onClick={()=>chooseFrame(next)}>{next}</button>
        )}
      </div>}
      {activeBar&&!landingFilm&&<time className="vl-chart-clock" dateTime={new Date(activeBar.closeTime+1).toISOString()}>
        {dateLabel(activeBar.closeTime+1)} UTC
      </time>}
    </div>}
    <div className="vc87-chart-stage">
      <div className="vc87-stage-halo" aria-hidden="true"/>
      <div className="vc89-chart-atmosphere" aria-hidden="true">
        <i/><i/><i/>
      </div>
      {!snapshot&&<div className="vc87-chart-top-label">
        <span><i/>{ru?"НАБЛЮДАЕМАЯ СТРУКТУРА":"OBSERVED STRUCTURE"}</span>
        <div className="vc108-replay-indicator">
          <span>{rounded(visibleCount/total*100)}%</span>
          <i aria-hidden="true"><b style={{width:(visibleCount/total*100)+"%"}}/></i>
        </div>
      </div>}
      <svg ref={plotRef} viewBox="0 0 680 355" preserveAspectRatio="xMidYMid meet"
        className="vc87-chart-svg" role="group"
        onPointerDown={event=>{if(landingFilm&&(event.button===0||event.pointerType==="touch"))beginFilmTouch();}}
        onPointerUp={endFilmTouch}
        onPointerCancel={endFilmTouch}
        onPointerLeave={()=>{setHovered(null);endFilmTouch();}}
        aria-label={snapshot?`${snapshot.market} · ${snapshot.frame} · Hyperliquid`:
          ru?"Демонстрационные свечи":"Animated demonstration candles, not actual market quotes"}>
        <defs>
          <linearGradient id={svgId+"-vc87StructureGradient"} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#e9e9ec" stopOpacity=".85"/>
            <stop offset="1" stopColor="#9aa9ba" stopOpacity=".85"/>
          </linearGradient>
          <linearGradient id={svgId+"-vc87PathFill"} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#dee2e5" stopOpacity=".06"/>
            <stop offset="1" stopColor="#dee2e5" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id={svgId+"-vc87Scan"} x1="0" x2="1">
            <stop offset="0" stopColor="#e9e9ec" stopOpacity="0"/>
            <stop offset=".5" stopColor="#e9e9ec" stopOpacity=".22"/>
            <stop offset="1" stopColor="#e9e9ec" stopOpacity="0"/>
          </linearGradient>
          <filter id={svgId+"-vc87Glowy"} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="5"/>
          </filter>
        </defs>
        {[55,105,155,205,255].map(y=><g key={y}>
          <line x1="34" x2="646" y1={y} y2={y}
            stroke="#9aa9ba" strokeWidth=".7" strokeOpacity=".22"/>
          <text x={snapshot?"676":"655"} y={y+3} textAnchor={snapshot?"end":"middle"}
            fill="#959ba5" fontSize="10" fontFamily="monospace">{projection?formatVetoPrice(projection.toPrice((PLOT.bottom-y)/2.35)):Math.round((PLOT.bottom-y)/2.35)}</text>
        </g>)}
        {[78,158,238,318,398,478,558,638].map(x=>
          <line key={x} x1={x} x2={x} y1="34" y2="325"
            stroke="#9aa9ba" strokeWidth=".7" strokeOpacity=".12"/>
        )}
        <g aria-hidden="true">
          <line x1="34" x2="646" y1="284" y2="284" stroke="#34373e" strokeOpacity=".5"/>
          {[0,Math.floor(total/2)-1,total-1].map((index,column)=>{
            const row=snapshot?.rows[index];
            return <text key={index} x={[40,333,638][column]} y="345"
              textAnchor={column===2?"end":"start"} fontSize="10" fill="#959ba5" fontFamily="monospace">
              {row?dateLabel(row.openTime):["T-40","T-20","T-01"][column]}
            </text>;
          })}
        </g>
        {!snapshot&&showLevels&&visibleZones.map(zone=>{
          const x=toX(zone.fromIndex);
          const yc=toY(zone.price);
          const resist=zone.kind==="RESISTANCE";
          const color=resist?"#8e6268":"#588c7d";
          return <g key={zone.id} className="vc87-level-lines vc106-zone vc108-quiet-zone"
            data-v106-zone={zone.kind}
            data-confirmed-at={zone.confirmedAt}
            aria-label={ru
              ?(resist?"Подтверждённое сопротивление · демо":"Подтверждённая поддержка · демо")
              :(resist?"Confirmed resistance · demo":"Confirmed support · demo")}>
            <title>{(resist?(ru?"Сопротивление":"Resistance"):(ru?"Поддержка":"Support"))
              +" "+zone.price.toFixed(1)+" · "+(ru?"учебные данные":"demo")}</title>
            <rect x={x} y={toY(zone.upper)}
              width={Math.max(0,PLOT.right-x)}
              height={Math.max(2,toY(zone.lower)-toY(zone.upper))}
              fill={color} fillOpacity=".065" stroke={color} strokeOpacity=".15"/>
            <line x1={x} x2={PLOT.right} y1={yc} y2={yc}
              stroke={color} strokeWidth="1.1" strokeDasharray="5 7" strokeOpacity=".67"/>
            <circle cx={x} cy={yc} r="3" fill="#08090a"
              stroke={color} strokeWidth="1.2"/>
          </g>;
        })}
        {!snapshot&&showStructure&&played.length>1&&<g className="vc106-structure-path">
          <path d={graphLine} fill="none" stroke="#c4c8d0" strokeWidth="5"
            strokeLinecap="round" strokeLinejoin="round" opacity=".075"
            filter={`url(#${svgId}-vc87Glowy)`}/>
          <path d={graphLine} fill="none" stroke={`url(#${svgId}-vc87StructureGradient)`}
            strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round"
            className="vc87-structure-trail"/>
        </g>}
        {!snapshot&&showStructure&&pivots.slice(-3).map((pivot,i)=>{
          const x=toX(pivot.index),y=toY(pivot.value);
          const isHigh=pivot.kind==="high";
          const label=ru?(isHigh?"Подтверждённый максимум":"Подтверждённый минимум"):
            (isHigh?"Confirmed swing high":"Confirmed swing low");
          return <g key={pivot.index+"-"+pivot.kind}
            className="vc89-pivot vc108-pivot" data-v89-confirmed-at={pivot.confirmedAt}
            aria-label={label+" "+pivot.value.toFixed(1)}>
            <title>{label+" "+pivot.value.toFixed(1)}</title>
            <circle cx={x} cy={y} r={i===2?"8":"6"}
              fill="none" stroke="#b4b7bc" strokeWidth=".7"
              opacity={i===2?".53":".24"}/>
            <circle cx={x} cy={y} r="3.1" fill="#090a0c"
              stroke="#bcc1c5" strokeWidth="1.15"/>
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
            {(!snapshot||mode==="pro")&&<rect x={x-3.3} y={322-c.volume*.55} width="6.6"
              height={c.volume*.55} fill={shade} opacity=".32"/>}
            <rect x={x-7} y={PLOT.top} width="14" height={PLOT.volumeBottom-PLOT.top}
              fill="transparent" role={landingFilm?undefined:"button"} tabIndex={landingFilm?-1:i===active?0:-1}
              pointerEvents={landingFilm?"none":undefined} aria-hidden={landingFilm||undefined}
              ref={node=>{if(node)candleRefs.current.set(i,node);else candleRefs.current.delete(i);}}
              aria-pressed={pinned===i}
              aria-label={snapshot?dateLabel(snapshot.rows[i]!.openTime)+" UTC":
                ru?`Демо-свеча ${i+1}`:`Demo candle ${i+1}`}
              onPointerEnter={event=>{if(event.pointerType==="mouse")setHovered(i);}}
              onFocus={()=>setHovered(i)}
              onBlur={()=>setHovered(null)}
              onClick={()=>{setHovered(null);setPinned(current=>current===i?null:i);}}
              onKeyDown={event=>{
                const next=event.key==="ArrowLeft"?i-1:event.key==="ArrowRight"?i+1:
                  event.key==="Home"?0:event.key==="End"?lastIndex:null;
                if(next!==null){
                  event.preventDefault();
                  candleRefs.current.get(Math.max(0,Math.min(lastIndex,next)))?.focus();
                }else if(event.key==="Enter"||event.key===" "){
                  event.preventDefault();
                  setPinned(current=>current===i?null:i);
                }else if(event.key==="Escape"){
                  setPinned(null);
                }
              }}/>
          </g>;
        })}
        {projection&&marketZones.map(zone=>{
          const y=toY(projection.toPlot(zone.price));
          const label=zone.kind==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance");
          return <g key={zone.kind} className="vl-market-zone" data-market-zone={zone.kind}>
            <title>{label} {formatVetoPrice(zone.price)}</title>
            <rect x={PLOT.left} y={y-5} width={PLOT.right-PLOT.left} height="10" className="vl-level-band"/>
            <line x1={PLOT.left} x2={PLOT.right} y1={y} y2={y} pathLength="1"/>
            <text x={PLOT.left+5} y={y-9} className="vl-level-label">{label} {formatVetoPrice(zone.price)}</text>
          </g>;
        })}
        {snapshot&&mode!=="clean"&&<g key={"confirmed-"+mode} className="vl-market-confirmed-overlays" aria-hidden="true">
          {lastConfirmedPivots.map(pivot=><g className="vl-overlay-pivot"
            key={pivot.index+"-"+pivot.kind} data-confirmed-at={pivot.confirmedAt}>
            <circle cx={toX(pivot.index)} cy={toY(pivot.value)} r="5.1"/>
            <text x={toX(pivot.index)+8} y={toY(pivot.value)+(pivot.kind==="high"?-8:12)}>
              {pivot.kind==="high"?"SH":"SL"}
            </text>
          </g>)}
        </g>}
        {snapshot&&mode==="pro"&&<g key={"studies-"+mode} className="vl-overlay-ema" aria-label={ru?"EMA 8 и EMA 21 по закрытым свечам":"EMA 8 and EMA 21 from closed candles"}>
          {fastEma&&<path className="vl-ema-fast" d={fastEma}/>}
          {slowEma&&<path className="vl-ema-slow" d={slowEma}/>}
          {highTrend.length===2&&<line x1={toX(highTrend[0]!.index)} y1={toY(highTrend[0]!.value)}
            x2={toX(highTrend[1]!.index)} y2={toY(highTrend[1]!.value)}
            stroke="#c19ba7" strokeWidth="1.5" strokeDasharray="3 5"/>}
          {lowTrend.length===2&&<line x1={toX(lowTrend[0]!.index)} y1={toY(lowTrend[0]!.value)}
            x2={toX(lowTrend[1]!.index)} y2={toY(lowTrend[1]!.value)}
            stroke="#a6bbb5" strokeWidth="1.5" strokeDasharray="3 5"/>}
        </g>}
        {archiveCase&&!landingFilm&&playing&&activeBar&&<g className="vl-archive-scan" aria-hidden="true"
          style={{transform:`translateX(${latestX}px)`}}>
          <rect x="-21" y={PLOT.top} width="42" height={PLOT.volumeBottom-PLOT.top}
            fill={`url(#${svgId}-vc87Scan)`}/>
          <line y1={PLOT.top} y2={PLOT.volumeBottom}/>
        </g>}
        {archiveCase&&caseClose>=0&&mode!=="clean"&&!landingFilm&&<circle key={caseClose}
          className="vl-close-pulse" cx={latestX} cy={toY(candles[lastIndex]!.close)}
          r="11" fill="none" aria-hidden="true"/>}
        {landingFilm&&archiveCase&&caseClose>=0&&<g className="vl-film-precision-focus" aria-hidden="true">
          <circle cx={latestX} cy={toY(candles[lastIndex]!.close)} r="7" fill="none"
            stroke="#DED9DD" strokeWidth=".8" strokeOpacity=".55"/>
          <circle cx={latestX} cy={toY(candles[lastIndex]!.close)} r="2.3" fill="#F5F5F6"/>
        </g>}
        {!snapshot&&visibleCount>0&&<g className="vc87-scan-head" aria-hidden="true">
          <rect x={latestX-11} y="35" width="22" height="288" fill={`url(#${svgId}-vc87Scan)`} opacity=".32"/>
          <line x1={latestX} x2={latestX} y1="35" y2="323"
            stroke="#A36A7B" strokeWidth="1" strokeOpacity=".16" strokeDasharray="3 5"/>
          <circle cx={latestX} cy={toY(candles[lastIndex]!.close)} r="5"
            fill="#A36A7B" opacity=".08" filter={`url(#${svgId}-vc87Glowy)`}/>
        </g>}
        {visibleCount>0&&!landingFilm&&<g aria-hidden="true">
          <line x1={selectedX} x2={selectedX} y1="35" y2="322"
            stroke="#9aa9ba" strokeDasharray="3 5" opacity=".24"/>
          <line x1="35" x2="639" y1={selectedY} y2={selectedY}
            stroke="#9aa9ba" strokeDasharray="3 5" opacity=".24"/>
          <circle cx={selectedX} cy={selectedY} r="4.5" fill="#e9e9ec"
            stroke="#07080b" strokeWidth="2"/>
        </g>}
        {!snapshot&&showLevels&&research.zone&&<g className="vc107-proof-arc"
          data-v107-proof-at={research.zone.confirmedAt} aria-hidden="true">
          <path d={"M "+toX(research.zone.fromIndex)+" "+(toY(research.zone.price)-7)
            +" Q "+((toX(research.zone.fromIndex)+toX(research.zone.confirmedAt))/2)
            +" "+Math.max(24,toY(research.zone.price)-37)
            +" "+toX(research.zone.confirmedAt)+" "+(toY(research.zone.price)-7)}
            fill="none" stroke="#946976" strokeWidth="1"
            strokeDasharray="3 5" opacity=".48"/>
          <circle cx={toX(research.zone.confirmedAt)}
            cy={toY(research.zone.price)-7} r="4"
            fill="#171219" stroke="#aa8593" strokeWidth="1.2"/>
        </g>}
        {!snapshot&&showStructure&&focusPivot&&<g key={focusPivot.index+"-"+focusPivot.confirmedAt}
          className="vc109-proof-highlight" data-v109-confirmed-at={focusPivot.confirmedAt}
          pointerEvents="none" aria-hidden="true">
          <rect x={toX(focusPivot.confirmedAt)-11} y={PLOT.top}
            width="22" height={PLOT.bottom-PLOT.top}
            fill="#c1c9cf" fillOpacity=".025" stroke="none"/>
          <line x1={toX(focusPivot.confirmedAt)} x2={toX(focusPivot.confirmedAt)}
            y1={PLOT.top} y2={PLOT.bottom}
            stroke="#bec4ca" strokeWidth=".9" strokeDasharray="3 8" opacity=".3"/>
          <circle cx={toX(focusPivot.index)} cy={toY(focusPivot.value)}
            r="12" fill="none" stroke="#c9d0d4" strokeWidth="1.2"
            className="vc109-proof-pulse"/>
          <circle cx={toX(focusPivot.index)} cy={toY(focusPivot.value)}
            r="3.3" fill="#f2f3f4" stroke="#121315" strokeWidth="1.3"/>
        </g>}
      </svg>
      {!snapshot&&showStructure&&latestPivot&&<div className="vc89-evidence" aria-live="off">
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
      {reading&&visibleCount>0&&!landingFilm&&<div className="vc87-inspector" aria-live="off">
        <span>{marketCandle?dateLabel(marketCandle.openTime)+" UTC":
          `${ru?"СВЕЧА":"CANDLE"} ${String(active+1).padStart(2,"0")} / ${total}`}</span>
        <div><b>O</b> {numberLabel(reading.open)} <b>H</b> {numberLabel(reading.high)}
          <b>L</b> {numberLabel(reading.low)} <b>C</b> {numberLabel(reading.close)}</div>
      </div>}
    </div>
    {snapshot&&!landingFilm&&<div className="vl-market-mode-markers" data-study-mode={mode} aria-live="polite">
      {mode==="clean"?<span>{ru?"Только цена · без индикаторов":"Price action · no overlays"}</span>
        :mode==="smart"?<><span>{ru?"Подтверждённые экстремумы (SH/SL)":"Confirmed swings (SH/SL)"}</span><span>AutoCharts S/R</span></>
        :<><span>EMA 8 / 21</span><span>{ru?"Объём · линии экстремумов":"Volume · swing trendlines"}</span></>}
    </div>}
    {landingFilm&&<div className="vl-hero-touch-guide">
      <span>{ru?"УДЕРЖИВАЙТЕ ГРАФИК — РАСКРЫВАЙТЕ РЫНОК":"HOLD THE CHART — REVEAL THE MARKET"}</span>
      <button type="button" disabled={reducedMotion} onClick={advanceFilmOnce}
        aria-label={ru?"Следующая закрытая свеча":"Reveal next closed candle"}>
        {ru?"Следующая свеча":"Next candle"} <ArrowRight size={14} aria-hidden="true"/>
      </button>
    </div>}
    {landingFilm?<div className="vl-film-summary" data-film-chapter={filmStage} role="group"
       aria-label={ru?"История рыночного решения на исторических данных":"Historical market decision story"}>
       <div className="vl-film-track" aria-hidden="true">
         {(ru?["НАБЛЮДЕНИЕ","СТРУКТУРА","ПРОВЕРКА","РЕШЕНИЕ"]:
           ["OBSERVE","STRUCTURE","CHALLENGE","DECISION"]).map((step,index)=>
           <span key={step} data-active={filmStage===index} data-completed={filmStage>index}>
             <i/>{step}
           </span>)}
       </div>
       <div className="vl-film-main">
         <div className="vl-film-story" key={filmStage}>
           <span className="vl-film-overline">0{filmStage+1} / 04 <span aria-hidden="true">·</span> VETO INTELLIGENCE</span>
           <strong>{filmTitle}</strong>
           <p>{filmDetail}</p>
         </div>
         <div className="vl-film-verdict" data-verdict={filmStage===3?"wait":"review"}>
           <span>{ru?"РЕШЕНИЕ":"DECISION"}</span>
           <strong>{filmStage===3?"WAIT":ru?"АНАЛИЗ":"ANALYZING"}</strong>
           <small>{filmStage===3?(ru?"Вход не подтверждён":"No confirmed entry")
             :ru?"Проверяем данные":"Reviewing evidence"}</small>
         </div>
       </div>
       <div className="vl-film-bottom">
         <div className="vl-film-source">
           <span><i aria-hidden="true"/>{ru?"Историческое воспроизведение · не live":"Historical playback · not live"}</span>
           <details className="vl-film-method">
             <summary>{ru?"Источник и метод":"Source & method"}</summary>
             <div>{ru
               ?"Hyperliquid · BTC perpetual · 4Ч · 28 октября 2026. Реальные закрытые свечи. Историческая иллюстрация без прогноза и торгового сигнала."
               :"Hyperliquid · BTC perpetual · 4H · 28 Oct 2026. Recorded closed candles. Historical illustration, not a forecast or trading signal."}</div>
           </details>
         </div>
         <a href={terminalHref??"/veto-charts"}>
           {ru?"Исследовать VETO Charts":"Explore VETO Charts"}<ArrowUpRight size={16} aria-hidden="true"/>
         </a>
       </div>
     </div>:snapshot?<div className="vl-snapshot-footer">
      <div className="vl-snapshot-close">
        <span>{ru?"Закрытие":"Close"}</span>
        <strong>{formatVetoPrice(activeBar?.close)}</strong>
        <a className="vl-text-link" href={terminalHref??"/veto-charts"}>{ru?"В терминал":"Open terminal"}<ArrowUpRight size={16}/></a>
      </div>
      {archiveCase&&<div className="vl-replay-controls">
        <div className="vl-replay-state" data-decision={caseClose===2?"wait":caseClose===1?"break":"observe"}>
          <span aria-hidden="true"/>
          <strong>{replayLabel}</strong>
        </div>
        <button className="vl-outline" type="button" disabled={reducedMotion}
          onClick={()=>{if(visibleCount===total)restart();else setPlaying(value=>!value);}}>
          {playing?<Pause size={15} aria-hidden="true"/>:visibleCount===total?
            <RotateCcw size={15} aria-hidden="true"/>:<Play size={15} aria-hidden="true"/>}
          {playing?(ru?"Пауза":"Pause"):visibleCount===total?(ru?"Повторить":"Replay"):(ru?"Продолжить":"Resume")}
        </button>
      </div>}
    </div>:<>
    <div className="vc108-chart-summary"
      aria-label={ru?"Текущие значения учебного графика":"Current normalized demo chart values"}>
      <div className="vc108-summary-last">
        <span>{ru?"ПОСЛЕДНЕЕ ЗАКРЫТИЕ":"LAST CLOSED"}</span>
        <strong>{visibleCount>0?candles[lastIndex]!.close.toFixed(1):"—"} <small>NORM</small></strong>
      </div>
      <div className="vc108-summary-levels">
        {(["RESISTANCE","SUPPORT"] as const).map(kind=>{
          const zone=visibleZones.find(item=>item.kind===kind);
          return <div key={kind} data-v108-zone={kind}>
            <span>{kind==="RESISTANCE"
              ?(ru?"СОПРОТИВЛЕНИЕ":"RESISTANCE")
              :(ru?"ПОДДЕРЖКА":"SUPPORT")}</span>
            <strong>{showLevels&&zone?zone.price.toFixed(1):"—"}</strong>
          </div>;
        })}
      </div>
      <span className="vc108-demo-flag">{ru?"ДЕМО · НЕ КОТИРОВКИ":"DEMO · NOT QUOTES"}</span>
    </div>
    {!compact&&<>
    <section className="vc107-research-panel"
      aria-label={ru?"Сведения о демонстрационном исследовании":"Demonstration research evidence"}
      data-v107-chart-research="live-readout">
      <div className="vc107-research-heading">
        <div><span>VETO / RESEARCH CONSOLE</span>
          <strong>{ru?"От наблюдения к доказательству":"From observation to evidence"}</strong></div>
        <span className="vc107-research-count">
          {String(research.closedCount).padStart(2,"0")} / {research.totalCount}
          <small>{ru?"СВЕЧЕЙ":"CANDLES"}</small>
        </span>
      </div>
      <div className="vc109-chapter-nav" role="group"
        aria-label={ru?"Этапы воспроизведения исследования":"Evidence replay chapters"}>
        {chapters.map((chapter,i)=>
          <button key={chapter.id} type="button" className="vc109-chapter-button"
            aria-pressed={chapterId===chapter.id}
            onClick={()=>jumpChapter(chapter.id)}
            data-v109-chapter={chapter.id}>
            <small>0{i+1}</small>
            <span>{chapter.id==="OBSERVE"?(ru?"Контекст":"Context"):
              chapter.id==="VERIFY"?(ru?"Структура":"Structure"):
                chapter.id==="TEST"?(ru?"Проверка":"Review"):
                  (ru?"Итог":"Summary")}</span>
          </button>
        )}
      </div>
      <div className="vc109-chapter-narration" key={chapterId}
        data-v109-narration={chapterId}>
        <div className="vc109-narration-text">
          <span>{ru?"ЭТАП ИССЛЕДОВАНИЯ":"RESEARCH CHAPTER"} / {chapterId}</span>
          <strong>{chapterTitle}</strong>
          <p>{chapterText}</p>
        </div>
        <div className="vc109-narration-proof">
          {focusPivot?
            <div>
              <small>{ru?"ПОДТВЕРЖДЕНО ПОСЛЕ СВЕЧИ №":"VERIFIED AFTER CANDLE #"} {focusPivot.confirmedAt+1}</small>
              <strong>{focusPivot.value.toFixed(1)} <i>NORM</i></strong>
              <span>{focusPivot.kind==="high"?(ru?"Локальный максимум":"Swing high"):
                (ru?"Локальный минимум":"Swing low")}</span>
            </div>:
            <div>
              <small>{ru?"ПОДТВЕРЖДЕНИЕ":"CONFIRMATION"}</small>
              <strong>—</strong>
              <span>{ru?"Ожидаем закрытий":"Awaiting closed candles"}</span>
            </div>}
          {storyboard?.next?
            <button type="button" className="vc109-scene-next"
              onClick={()=>jumpChapter(storyboard.next!.id)}>
              {ru?"Следующий этап":"Next chapter"}<ArrowUpRight size={15}/>
            </button>:
            <Link to="/veto-charts" className="vc109-scene-next">
              {ru?"Открыть реальный график":"Open real market chart"}<ArrowUpRight size={15}/>
            </Link>}
        </div>
      </div>
      <details className="vc109-deep-dive">
        <summary>{ru?"Доказательства и метод проверки":"Evidence and verification details"}</summary>
        <div className="vc109-deep-dive-body">
      <div className="vc107-research-tabs" role="group"
        aria-label={ru?"Разделы анализа графика":"Chart research views"}>
        {(["OBSERVE","EVIDENCE","RULE"] as const).map(tab=>
          <button type="button" key={tab} aria-pressed={researchTab===tab}
            onClick={()=>setResearchTab(tab)}>
            {tab==="OBSERVE"?(ru?"Свеча":"Candle"):
              tab==="EVIDENCE"?(ru?"Уровень":"Evidence"):
                (ru?"Проверка":"Rules")}
          </button>
        )}
      </div>
      <div className="vc107-research-body" key={researchTab} aria-live="off">
        {researchTab==="OBSERVE"&&<>
          <div><small>{ru?"ЗАКРЫТАЯ СВЕЧА":"CLOSED CANDLE"}</small>
            <strong>{research.candle?research.candle.close.toFixed(1):"—"} <i>NORM</i></strong></div>
          <p>{research.candle
            ?(ru
              ?("Свеча №"+((research.candleIndex??0)+1)+": O "+research.candle.open+
                ", H "+research.candle.high+", L "+research.candle.low+
                ", C "+research.candle.close+". Только учебные значения.")
              :("Candle #"+((research.candleIndex??0)+1)+": O "+research.candle.open+
                ", H "+research.candle.high+", L "+research.candle.low+
                ", C "+research.candle.close+". Illustration only."))
            :(ru?"Закрытых свечей пока нет.":"No closed candles yet.")}</p>
        </>}
        {researchTab==="EVIDENCE"&&<>
          <div><small>{ru?"ПОДТВЕРЖДЁННАЯ ОПОРА":"VERIFIED ANCHOR"}</small>
            <strong>{research.zone?research.zone.price.toFixed(1):"—"} <i>NORM</i></strong></div>
          <p>{research.zone
            ?(ru
              ?((research.zone.kind==="RESISTANCE"?"Сопротивление":"Поддержка")+
                " образовано свечой №"+(research.zone.fromIndex+1)+
                ". Подтверждение только после закрытия свечи №"+research.confirmedOnCandle+
                ". Проверенных пивотов: "+research.confirmedPivots+".")
              :((research.zone.kind==="RESISTANCE"?"Resistance":"Support")+
                " anchored at candle #"+(research.zone.fromIndex+1)+
                ". Confirmed only after candle #"+research.confirmedOnCandle+
                " closed. Verified pivots: "+research.confirmedPivots+"." ))
            :(ru?"Подтверждённого уровня пока нет. Будущие свечи не используются."
              :"No verified level yet. Future candles are not used.")}</p>
        </>}
        {researchTab==="RULE"&&<>
          <div><small>{ru?"ПРАВИЛО ПОДТВЕРЖДЕНИЯ":"EVIDENCE RULE"}</small>
            <strong>{research.stage==="STRUCTURE_VERIFIED"?"2 CLOSES":"WAIT"} <i>{ru?"ПОСЛЕ":"AFTER"}</i></strong></div>
          <p>{ru
            ?"Пивот признаётся только после двух следующих закрытых свечей. Учебные уровни — не сигнал BUY/SELL, не прогноз и не настоящие котировки."
            :"A pivot is verified only after two later candle closes. These normalized example levels are not live quotes, trade signals or forecasts."}</p>
        </>}
      </div>
      <div className="vc107-research-foot">
        <span><i aria-hidden="true"/>{ru?"ИСТОЧНИК: УЧЕБНАЯ ПОСЛЕДОВАТЕЛЬНОСТЬ":"SOURCE: DETERMINISTIC DEMO"}</span>
        <span>{ru?"Не рыночный прогноз":"Not a market forecast"}</span>
      </div>
        </div>
      </details>
    </section>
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
    </>}
    <div className="vc87-bottom-row">
      <p>{ru
        ?"Интерактивная визуализация · нормализованные условные данные. Не котировки и не торговый сигнал."
        :"Interactive illustration · normalized example data. Not quotes or trade signals."}</p>
      <Link to="/veto-charts">{ru?"Реальный терминал":"Real terminal"}<ArrowUpRight size={14}/></Link>
    </div>
    </>}
  </div>;
}
