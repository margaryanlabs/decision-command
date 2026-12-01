import {useEffect,useState} from "react";
import {DEFAULT_HIGHLIGHT_MODE,HIGHLIGHT_STORAGE_KEY,readHighlightPreference,parseHighlightMode,type HighlightMode} from "@/domain/chart-smart-highlight";

// One preference per browser, shared by every chart pane and settings surface.
// Failed storage writes keep the explicit selection for the current session.
let sessionPreference:HighlightMode|undefined;
export function useChartHighlightPreference(){
 const [mode,setMode]=useState<HighlightMode>(DEFAULT_HIGHLIGHT_MODE);
 const [persistent,setPersistent]=useState(true);
 useEffect(()=>{
  const sync=()=>{
   try{const value=readHighlightPreference(window.localStorage.getItem(HIGHLIGHT_STORAGE_KEY));setMode(sessionPreference??value);setPersistent(sessionPreference===undefined);}
   catch{setMode(sessionPreference??DEFAULT_HIGHLIGHT_MODE);setPersistent(false);}
  };
  const storage=(event:StorageEvent)=>{if(event.key===HIGHLIGHT_STORAGE_KEY||event.key===null){sessionPreference=undefined;sync();}};
  const local=(event:Event)=>{const detail=(event as CustomEvent<{mode:HighlightMode;persistent:boolean}>).detail;if(detail&&typeof detail==="object"){setMode(parseHighlightMode(detail.mode));setPersistent(detail.persistent===true);}};
  sync();
  window.addEventListener("storage",storage);window.addEventListener(HIGHLIGHT_STORAGE_KEY,local);
  return()=>{window.removeEventListener("storage",storage);window.removeEventListener(HIGHLIGHT_STORAGE_KEY,local);};
 },[]);
 const choose=(value:HighlightMode)=>{
  const next=parseHighlightMode(value);let saved=false;
  try{window.localStorage.setItem(HIGHLIGHT_STORAGE_KEY,next);saved=window.localStorage.getItem(HIGHLIGHT_STORAGE_KEY)===next;}catch{/* keep session choice */}
  sessionPreference=saved?undefined:next;setMode(next);setPersistent(saved);
  window.dispatchEvent(new CustomEvent(HIGHLIGHT_STORAGE_KEY,{detail:{mode:next,persistent:saved}}));
 };
 return {mode,choose,persistent};
}
const choices=[["off","Выкл.","Off"],["subtle","Мягкая","Subtle"],["smart","Smart","Smart"],["pro","Pro","Pro"]] as const;
export function VetoSmartHighlightSettings({ru}:{ru:boolean}){
 const {mode,choose,persistent}=useChartHighlightPreference();
 return <section className="vcd-highlight-settings" data-vcd-highlight-settings>
   <strong>Smart Highlight</strong>
   <small>{ru?"Интенсивность подсветки уже отображённых объектов. Не меняет режим графика, слои или анализ.":"Intensity of highlighting existing visible objects. Does not change chart mode, layers or analysis."}</small>
   <div className="vcd-highlight-choices" role="group" aria-label={ru?"Интенсивность подсветки":"Highlight intensity"}>
    {choices.map(([id,labelRu,labelEn])=><button type="button" key={id} data-vcd-highlight-choice={id} aria-pressed={mode===id} onClick={()=>choose(id)}>{ru?labelRu:labelEn}</button>)}
   </div>
   {!persistent&&<small role="status">{ru?"Выбор действует в этом сеансе. Хранилище недоступно.":"Selection applies to this session. Storage is unavailable."}</small>}
 </section>;
}
