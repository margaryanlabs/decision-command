import {useEffect,useRef,useState} from "react";
import {ChevronDown,Star} from "lucide-react";
import {WORKSPACE_INTERVALS,type WorkspaceInterval} from "@/domain/chart-workspace";
import {isTerminalTimeframe} from "@/domain/chart-timeframe-preferences";
import type {AutoChartInterval} from "@/domain/auto-chart-analysis";
import {DEFAULT_TIMEFRAME_FAVORITES,TIMEFRAME_FAVORITES_KEY,TERMINAL_TIMEFRAME_GROUPS,normalizeTimeframeFavorites,quickWorkspaceTimeframes,toggleTimeframeFavorite,timeframeLabel} from "@/domain/chart-timeframe-preferences";

export function VetoProfessionalTimeframes({ru,interval,onChange,onResearch,controlledOpen,onOpenChange}:{ru:boolean;interval:WorkspaceInterval;onChange:(value:AutoChartInterval)=>void;onResearch?:(tf:WorkspaceInterval)=>void;controlledOpen?:boolean;onOpenChange?:(open:boolean)=>void}){
  const [favorites,setFavorites]=useState<AutoChartInterval[]>(()=>[...DEFAULT_TIMEFRAME_FAVORITES]);
  const [ready,setReady]=useState(false);
  const [editingFavorites,setEditingFavorites]=useState(false);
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
  const close=()=>{if(controlledOpen!==undefined)onOpenChange?.(false);else if(root.current)root.current.open=false;setEditingFavorites(false);};
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(root.current?.open&&!root.current.contains(event.target as Node))close();};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!event.defaultPrevented&&root.current?.open){event.preventDefault();event.stopPropagation();close();trigger.current?.focus({preventScroll:true});}};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape,true);
    return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape,true);};
  },[controlledOpen,onOpenChange]);
  const choose=(value:WorkspaceInterval)=>{
    const fromMenu=root.current?.open===true;
    close();
    // Clicking the active interval must not restart research or reset Replay.
    if(value!==interval){if(isTerminalTimeframe(value))onChange(value);else onResearch?.(value);}
    if(fromMenu)trigger.current?.focus({preventScroll:true});
  };
  // Keep the active extended interval visible in the same compact toolbar.
  const quick=quickWorkspaceTimeframes(favorites,interval,3);
  const names={minutes:ru?"Минуты":"Minutes",hours:ru?"Часы":"Hours",days:ru?"Дни":"Days"};
  const intervalHint=(tf:WorkspaceInterval)=>`${parseInt(tf,10)} ${tf.endsWith("m")?(ru?"мин.":"min"):tf.endsWith("h")?(ru?"ч.":"hours"):(ru?"дн.":"days")}${!isTerminalTimeframe(tf)?(ru?" · исследование без исполнения":" · research only, no execution"):""}`;
  return <div className="vcp-timeframe-bar" data-vcp-timeframes role="group" aria-label={ru?"Таймфрейм":"Timeframe"}>
    {quick.map(tf=><button type="button" key={tf} data-vcp-timeframe={tf} title={intervalHint(tf)} aria-pressed={interval===tf} onClick={()=>choose(tf)}>{tf.toUpperCase()}</button>)}
    <details ref={root} className="vcp-timeframe-menu" {...(controlledOpen===undefined?{}:{open:controlledOpen})} onToggle={event=>{if(!event.currentTarget.open)setEditingFavorites(false);}}>
      <summary ref={trigger} aria-expanded={controlledOpen} onClick={event=>{if(controlledOpen!==undefined){event.preventDefault();onOpenChange?.(!controlledOpen);}}} aria-label={ru?"Все доступные таймфреймы":"All supported timeframes"}><ChevronDown size={16}/></summary>
      <div className="vcp-timeframe-popover">
        <header className="vcp-timeframe-heading">
          <strong>{ru?"Таймфреймы":"Timeframes"}</strong>
          <button type="button" data-vcp-edit-timeframe-favorites aria-pressed={editingFavorites} onClick={()=>setEditingFavorites(x=>!x)}>
            {editingFavorites?(ru?"Готово":"Done"):(ru?"Избранное":"Favorites")}
          </button>
        </header>
        {editingFavorites?<section aria-label={ru?"Настроить быстрые интервалы":"Edit quick intervals"}>
          <small>{ru?"Интервалы быстрой панели":"Quick toolbar intervals"}</small>
          <div className="vcp-timeframe-grid">
            {TERMINAL_TIMEFRAME_GROUPS.flatMap(group=>[...group.intervals]).map(tf=>
              <button key={tf} type="button" data-vcp-timeframe-favorite={tf} aria-label={(ru?"Избранный интервал ":"Favorite interval ")+timeframeLabel(tf)} aria-pressed={favorites.includes(tf)} onClick={()=>setFavorites(previous=>toggleTimeframeFavorite(previous,tf))}><Star size={14} fill={favorites.includes(tf)?"currentColor":"none"}/>{timeframeLabel(tf)}</button>)}
          </div>
          <small>{ru?"До трёх быстрых кнопок, включая текущий интервал.":"Up to three quick buttons, including the active interval."}</small>
        </section>:<>
          {TERMINAL_TIMEFRAME_GROUPS.map(group=><section key={group.id} aria-label={names[group.id]}>
            <small>{names[group.id]}</small>
            <div className="vcp-timeframe-grid">
              {WORKSPACE_INTERVALS.filter(tf=>tf.endsWith(group.id==="minutes"?"m":group.id==="hours"?"h":"d")&&(isTerminalTimeframe(tf)||!!onResearch)).map(tf=>
                isTerminalTimeframe(tf)?<button key={tf} type="button" data-vcp-timeframe-option={tf} title={intervalHint(tf)} aria-pressed={tf===interval} onClick={()=>choose(tf)}>{timeframeLabel(tf)}</button>:
                <button key={tf} type="button" data-vcp-research-timeframe={tf} title={intervalHint(tf)} aria-pressed={tf===interval} aria-label={tf.toUpperCase()+(ru?" · исследование без исполнения":" · research only, no execution")} onClick={()=>choose(tf)}>{tf.toUpperCase()}<small>{ru?"Иссл.":"Res."}</small></button>)}
            </div>
          </section>)}
          <small>{ru?"Иссл. — исследовательские интервалы, без исполнения. Доступность данных и анализа зависит от инструмента.":"Res. — research intervals, no execution. Source and analysis availability depend on the instrument."}</small>
        </>}
      </div>
    </details>
  </div>;
}
