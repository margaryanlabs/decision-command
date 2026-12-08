import {useState} from "react";
import {ArrowUpRight,BookOpen,GitBranch,RefreshCw} from "lucide-react";
import type {EyeGlobalDesk,EyeGlobalLensId} from "@/domain/eye-global-research";
import {atlasStream} from "@/domain/veto-atlas-stream";
import {atlasConnectionFocus,type AtlasConnectionFocus} from "@/domain/veto-atlas-connection-focus";
import "./veto-atlas-stream.css";
import {VetoAtlasWatch} from "./veto-atlas-watch";

export function VetoAtlasStream({ru,desk,onInspect,onRefresh,onConnect}:{ru:boolean;desk:EyeGlobalDesk;onInspect:(id:string)=>void;onRefresh:()=>void;onConnect:(focus:AtlasConnectionFocus|null)=>void}){
 const [topic,setTopic]=useState<EyeGlobalLensId|"ALL">("ALL");
 const [selected,setSelected]=useState<string|null>(null);
 const stories=atlasStream(desk,desk.asOf,topic);
 const active=selected===null?stories[0]??null:stories.find(item=>item.url===selected)??null;
 const focus=active?atlasConnectionFocus(active):null;
 const stamp=(at:number)=>new Intl.DateTimeFormat(ru?"ru-RU":"en-GB",{timeZone:"UTC",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(at)+" UTC";
 const label=(id:EyeGlobalLensId)=>{const lens=desk.lanes.find(x=>x.id===id);return lens?(ru?lens.titleRu:lens.titleEn):id;};
 return <section className="atlas-stream" data-veto-atlas-stream aria-label={ru?"Глобальный поток наблюдений":"Global observation stream"}>
  <header className="atlas-stream-head"><div><small>ATLAS / GLOBAL OBSERVATION</small><h2>{ru?"Мир в контексте":"The world in context"}</h2><p>{ru?"Хронология публикаций и проверяемые источники. Тематическая связь не доказывает влияние на цену.":"Publication timeline and auditable sources. A topic association does not prove price impact."}</p></div><button className="vi-action" type="button" onClick={onRefresh}><RefreshCw size={15} aria-hidden="true"/>{ru?"Обновить":"Refresh"}</button></header>
  <div className="atlas-stream-grid">
   <aside className="atlas-topics" aria-label={ru?"Темы наблюдения":"Observation topics"}><h3>{ru?"Темы":"Topics"}</h3>
    <button type="button" aria-pressed={topic==="ALL"} onClick={()=>{setTopic("ALL");setSelected(null);}}>{ru?"Все":"All topics"}</button>
    {desk.lanes.map(lane=><button type="button" key={lane.id} aria-pressed={topic===lane.id} onClick={()=>{setTopic(lane.id);setSelected(null);}}>{ru?lane.titleRu:lane.titleEn}<small>{desk.sourceIsFresh&&lane.evidenceState==="CURRENT"?lane.publishedEvidence.length:"—"}</small></button>)}
   </aside>
   <div className="atlas-stories"><h3>{ru?"Публикации":"Publications"}</h3>
    <p role="status">{desk.sourceIsFresh&&desk.sourceObservedAt?stamp(desk.sourceObservedAt):(ru?"Нет актуального снимка источников":"No current source snapshot")} · {stories.length} {ru?"в выборке":"in sample"}</p>
    {stories.length?stories.map(item=><button type="button" key={item.url} aria-pressed={active?.url===item.url} onClick={()=>setSelected(item.url)}><small>{item.source} · {stamp(item.observedAt)} · {item.clock==="PUBLISHER_PUBLISHED"?(ru?"Публикация":"Published"):(ru?"Индексация":"Indexed")}</small><strong>{item.title}</strong><span>{item.lenses.map(label).join(" · ")}</span></button>):<p>{ru?"Нет доступных публикаций по выбранной теме.":"No available publications for the selected topic."}</p>}
   </div>
   <aside className="atlas-evidence" aria-label={ru?"Доказательства":"Evidence"}><h3><BookOpen size={16} aria-hidden="true"/>{ru?"Доказательства":"Evidence"}</h3>
    {active?<><strong>{active.title}</strong><p>{active.source} · {stamp(active.observedAt)}</p><p>{active.clock==="PUBLISHER_PUBLISHED"?(ru?"Время издателя":"Publisher timestamp"):(ru?"Время первого обнаружения":"First indexed time")}</p><p>{ru?"Тематическая классификация алгоритмом; факт события и причинность независимо не подтверждены.":"Algorithmic topic classification; world-event facts and causality are not independently verified."}</p><a className="vi-action" href={active.url} target="_blank" rel="noopener noreferrer">{ru?"Первоисточник":"Original source"} <ArrowUpRight size={14} aria-hidden="true"/></a><button className="vi-action" type="button" onClick={()=>onInspect(active.id)}>{ru?"Открыть публикацию в исследовании":"Inspect publication"}</button></>:<p>{ru?"Выберите доступную публикацию.":"Select an available publication."}</p>}
    {focus&&<button type="button" className="vi-action" onClick={()=>onConnect(focus)}>{ru?"Связи выбранной публикации":"Connections for selected publication"} <GitBranch size={15} aria-hidden="true"/></button>}
    <a className="vi-action" href="#atlas-watch">{ru?"Мои темы и закладки":"My topics and bookmarks"}</a>
    <button type="button" className="vi-action" onClick={()=>onConnect(null)}><GitBranch size={15} aria-hidden="true"/>{ru?"Общий граф связей":"General connections graph"}</button>
    <a className="vi-action" href="#atlas-sentinel">{ru?"SENTINEL · рыночные наблюдения":"SENTINEL · market observations"}</a>
    <a className="vi-action" href="#eye-official-macro">{ru?"Официальные макроданные":"Official macro data"}</a>
   </aside>
  </div>
  <div id="atlas-watch"><VetoAtlasWatch ru={ru} desk={desk} selected={active} onTopic={value=>{setTopic(value);setSelected(null);}}/></div>
 </section>;
}
