import {useEffect,useRef,useState} from "react";
import {ChevronDown,Star} from "lucide-react";
import {WORKSPACE_INTERVALS,type WorkspaceInterval} from "@/domain/chart-workspace";
import {isTerminalTimeframe} from "@/domain/chart-timeframe-preferences";
import type {AutoChartInterval} from "@/domain/auto-chart-analysis";
import {DEFAULT_TIMEFRAME_FAVORITES,TIMEFRAME_FAVORITES_KEY,TERMINAL_TIMEFRAME_GROUPS,normalizeTimeframeFavorites,quickTimeframes,toggleTimeframeFavorite,timeframeLabel} from "@/domain/chart-timeframe-preferences";

export function VetoProfessionalTimeframes({ru,interval,onChange,onResearch}:{ru:boolean;interval:WorkspaceInterval;onChange:(value:AutoChartInterval)=>void;onResearch?:(tf:WorkspaceInterval)=>void}){
  const [favorites,setFavorites]=useState<AutoChartInterval[]>(()=>[...DEFAULT_TIMEFRAME_FAVORITES]);
  const [ready,setReady]=useState(false);
  const root=useRef<HTMLDetailsElement>(null);
  const trigger=useRef<HTMLElement>(null);
  useEffect(()=>{
    try{setFavorites(normalizeTimeframeFavorites(JSON.parse(localStorage.getItem(TIMEFRAME_FAVORITES_KEY)??"null")));}catch{}
    setReady(true);
  },[]);
  useEffect(()=>{
    if(!ready)return;
    try{localStorage.setItem(TIMEFRAME_FAVORITES_KEY,JSON.stringify(favorites));}catch{}
  },[ready,favorites]);
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(root.current?.open&&!root.current.contains(event.target as Node))root.current.open=false;};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"&&root.current?.open){event.preventDefault();event.stopPropagation();root.current.open=false;trigger.current?.focus({preventScroll:true});}};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  },[]);
  const choose=(value:WorkspaceInterval)=>{if(root.current)root.current.open=false;if(isTerminalTimeframe(value))onChange(value);else onResearch?.(value);trigger.current?.focus({preventScroll:true});};
  // Keep the active extended interval visible in the same compact toolbar.
  const quick:WorkspaceInterval[]=isTerminalTimeframe(interval)?quickTimeframes(favorites,interval,3):[...favorites.slice(0,2),interval];
  const names={minutes:ru?"Минуты":"Minutes",hours:ru?"Часы":"Hours",days:ru?"Дни":"Days"};
  return <div className="vcp-timeframe-bar" data-vcp-timeframes role="group" aria-label={ru?"Таймфрейм":"Timeframe"}>
    {quick.map(tf=><button type="button" key={tf} data-vcp-timeframe={tf} aria-pressed={interval===tf} onClick={()=>choose(tf)}>{tf.toUpperCase()}</button>)}
    <details ref={root} className="vcp-timeframe-menu">
      <summary ref={trigger} aria-label={ru?"Все доступные таймфреймы":"All supported timeframes"}><ChevronDown size={16}/></summary>
      <div className="vcp-timeframe-popover">
        <strong>{ru?"Таймфреймы":"Timeframes"}</strong>
        {TERMINAL_TIMEFRAME_GROUPS.map(group=><section key={group.id} aria-label={names[group.id]}>
          <small>{names[group.id]}</small>
          {group.intervals.map(tf=><div key={tf} className="vcp-timeframe-row">
            <button type="button" data-vcp-timeframe-option={tf} aria-pressed={tf===interval} onClick={()=>choose(tf)}>{timeframeLabel(tf)}</button>
            <button type="button" data-vcp-timeframe-favorite={tf} aria-label={(ru?"Избранный интервал ":"Favorite interval ")+timeframeLabel(tf)} aria-pressed={favorites.includes(tf)} onClick={()=>setFavorites(previous=>toggleTimeframeFavorite(previous,tf))}><Star size={15} fill={favorites.includes(tf)?"currentColor":"none"}/></button>
          </div>)}
        </section>)}
        {onResearch&&<section aria-label={ru?"Расширенное исследование":"Extended research"}><small>{ru?"Исследование · без торговли":"Research · no trading"}</small>{WORKSPACE_INTERVALS.filter(tf=>!isTerminalTimeframe(tf)).map(tf=><button key={tf} type="button" data-vcp-research-timeframe={tf} aria-pressed={tf===interval} onClick={()=>choose(tf)}>{tf.toUpperCase()}</button>)}</section>}
        <small>{ru?"Только интервалы с поддерживаемым источником и аналитикой.":"Only intervals supported by the current data and analysis pipeline."}</small>
      </div>
    </details>
  </div>;
}
