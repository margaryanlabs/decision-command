import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, CircleHelp, Globe2, Landmark, Link2, MapPinned, RadioTower, ShieldCheck } from "lucide-react";
import type { PolicyPublication, PolicyMarketReaction } from "@/domain/world-policy-evidence";
import { getMeasuredPolicyReaction } from "@/components/world/policy-news.functions";
import type { WorldEvent, WorldFeedStatus } from "@/components/world/use-world-events";

const hubs=[
  {id:"nyc",ru:"Нью-Йорк",en:"New York"},
  {id:"ldn",ru:"Лондон",en:"London"},
  {id:"fra",ru:"Франкфурт",en:"Frankfurt"},
  {id:"sgp",ru:"Сингапур",en:"Singapore"},
  {id:"tyo",ru:"Токио",en:"Tokyo"},
  {id:"dxb",ru:"Дубай",en:"Dubai"},
] as const;
function policyTitle(title:string,source:"FED_MONETARY"|"EU_SANCTIONS_GUIDANCE",ru:boolean){
  if(!ru)return title;
  if(/federal reserve issues fomc statement/i.test(title))return "ФРС опубликовала заявление FOMC";
  if(/minutes of the federal open market committee/i.test(title))return "Протокол заседания Федерального комитета FOMC";
  if(/discount rate meetings/i.test(title))return "Протокол заседаний ФРС по дисконтной ставке";
  if(/federal reserve announces/i.test(title))return "Официальное объявление Федеральной резервной системы";
  if(/sanctions guidance/i.test(title))return "Обновление разъяснений по санкциям Еврокомиссии";
  return source==="FED_MONETARY"?"Документ Федеральной резервной системы":"Документ Европейской комиссии";
}
function worldTitle(title:string,ru:boolean){
  if(!ru)return title;
  const earthquake=title.match(/^M\s*([0-9.]+)\s*-\s*(.+)$/i);
  if(earthquake){
    const place=(earthquake[2]??"").replace(/off the coast of /i,"у побережья ")
      .replace(/\bkm (NNE|NNW|SSE|SSW|NE|NW|SE|SW|E|W|N|S) of /i,(_v,dir:string)=>
        "км "+({NNE:"к северо-северо-востоку",NNW:"к северо-северо-западу",
          SSE:"к юго-юго-востоку",SSW:"к юго-юго-западу",NE:"к северо-востоку",
          NW:"к северо-западу",SE:"к юго-востоку",SW:"к юго-западу",
          E:"к востоку",W:"к западу",N:"к северу",S:"к югу"} as Record<string,string>)[dir]+" от ");
    return "Землетрясение M"+earthquake[1]+" — "+place;
  }
  return title.replace(/Tropical Storm /i,"Тропический шторм ")
    .replace(/Wildfire/i,"Лесной пожар").replace(/Volcano/i,"Вулкан");
}
const utc=(value:number,ru:boolean)=>new Date(value).toLocaleString(ru?"ru-RU":"en-US",{
  timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"
})+" UTC";

export function VetoEyeLiteDesk({
  ru,mode,publications,events,feeds,selectedPolicy,selectedWorld,selectedHub,onPolicy,onWorld,onHub,onMode,
}:{
  ru:boolean;
  mode:"policy"|"world";
  publications:readonly PolicyPublication[];
  events:readonly WorldEvent[];
  feeds:readonly WorldFeedStatus[];
  selectedPolicy:PolicyPublication|null;
  selectedWorld:WorldEvent|null;
  selectedHub:string;
  onPolicy:(publication:PolicyPublication)=>void;
  onWorld:(event:WorldEvent)=>void;
  onHub:(hubId:string)=>void;
  onMode:(mode:"policy"|"world")=>void;
}){
  const [expanded,setExpanded]=useState(false);
  const [reaction,setReaction]=useState<PolicyMarketReaction|null>(null);
  const [measuring,setMeasuring]=useState(false);
  const pending=useRef(0);
  const sortedPolicy=[...publications].sort((a,b)=>b.publishedAt-a.publishedAt);
  const sortedWorld=[...events].sort((a,b)=>b.observedAt-a.observedAt);
  const focusPolicy=selectedPolicy??(mode==="policy"?sortedPolicy[0]??null:null);
  const focusWorld=selectedWorld??(mode==="world"?sortedWorld[0]??null:null);
  useEffect(()=>{pending.current+=1;setReaction(null);setMeasuring(false);},[focusPolicy?.id,mode]);
  const measure=async()=>{
    if(!focusPolicy||measuring)return;
    const request=++pending.current;
    setMeasuring(true);
    setReaction(null);
    try{
      const result=await getMeasuredPolicyReaction({data:{eventId:focusPolicy.id}});
      if(request===pending.current)setReaction(result);
    }catch{
      if(request===pending.current)setReaction({status:"NOT_MEASURED",reason:"Price data unavailable"});
    }finally{
      if(request===pending.current)setMeasuring(false);
    }
  };
  const count=mode==="policy"?sortedPolicy.length:sortedWorld.length;
  const itemsVisible=expanded?12:3;
  const offline=feeds.every(f=>f.state==="error");

  return <aside className="vel-desk" aria-label={ru?"Интеллектуальная карта событий":"Global source intelligence"}>
    <div className="vel-desk-heading">
      <div className="vel-desk-super"><span className="vel-pulse" aria-hidden="true"/> {ru?"VETO / ПАНЕЛЬ ИСТОЧНИКОВ":"VETO / EVIDENCE DESK"}</div>
      <h2>{ru?"Контекст, не шум." : "Context over noise."}</h2>
      <p>{ru?"Первоисточники, время и точки, за которыми действительно стоит наблюдать.":"Primary sources, dates and the developments worth investigating."}</p>
    </div>
    <div className="vel-desk-modes" role="group" aria-label={ru?"Слой событий":"Event layers"}>
      <button type="button" aria-pressed={mode==="policy"} onClick={()=>{onMode("policy");setExpanded(false);}}>
        <Landmark size={15} aria-hidden="true"/>{ru?"Финансы":"Finance"}<span>{sortedPolicy.length}</span>
      </button>
      <button type="button" aria-pressed={mode==="world"} onClick={()=>{onMode("world");setExpanded(false);}}>
        <Globe2 size={15} aria-hidden="true"/>{ru?"Мир":"World"}<span>{sortedWorld.length}</span>
      </button>
    </div>
    <div className="vel-desk-stream" aria-live="polite">
      <div className="vel-stream-title"><RadioTower size={14} aria-hidden="true"/>{mode==="policy"?(ru?"Официальные публикации":"Official releases"):(ru?"Географические наблюдения":"Georeferenced observations")}</div>
      {count===0?<div className="vel-desk-empty">
        <CircleHelp size={20} aria-hidden="true"/>
        {ru?"Подтверждённых записей сейчас нет. События не подставляются.":"No verified records available. Nothing is fabricated."}
      </div>:mode==="policy"?sortedPolicy.slice(0,itemsVisible).map(doc=>
        <button type="button" key={doc.id} className="vel-feed-entry" data-selected={focusPolicy?.id===doc.id} onClick={()=>onPolicy(doc)}>
          <span className="vel-feed-top"><span>{doc.source==="FED_MONETARY"?"FED / POLICY":"EU / GUIDANCE"}</span><time>{utc(doc.publishedAt,ru)}</time></span>
          <strong>{policyTitle(doc.title,doc.source,ru)}</strong>{ru?<small className="vel-feed-original" lang="en">{doc.title}</small>:null}<span className="vel-feed-location"><MapPinned size={12} aria-hidden="true"/>{doc.publisherCity}</span>
        </button>
      ):sortedWorld.slice(0,itemsVisible).map(evt=>
        <button type="button" key={evt.id} className="vel-feed-entry" data-selected={focusWorld?.id===evt.id} onClick={()=>onWorld(evt)}>
          <span className="vel-feed-top"><span>{evt.source}</span><time>{utc(evt.observedAt,ru)}</time></span>
          <strong>{worldTitle(evt.title,ru)}</strong><span className="vel-feed-location"><MapPinned size={12} aria-hidden="true"/>{evt.latitude.toFixed(1)}°, {evt.longitude.toFixed(1)}°</span>
        </button>
      )}
      {count>3?<button type="button" className="vel-expand" onClick={()=>setExpanded(v=>!v)}>
        {expanded?(ru?"Свернуть":"Show less"):(ru?"Остальные события":"More events")+" · "+Math.min(count-3,9)}
        <ChevronDown size={14} aria-hidden="true" className={expanded?"vel-reversed":""}/>
      </button>:null}
    </div>
    <div className="vel-desk-focus">
      <div className="vel-focus-kicker"><Link2 size={14} aria-hidden="true"/>{ru?"КАРТА ВЛИЯНИЯ / ГИПОТЕЗА":"IMPACT PATH / HYPOTHESIS"}</div>
      {mode==="policy" && focusPolicy?<div className="vel-focus-content">
        <strong>{focusPolicy.source==="FED_MONETARY"?(ru?"Денежная политика ФРС":"Federal Reserve policy"):(ru?"Документ Еврокомиссии":"European Commission release")}</strong>
        <p>{ru?"Это документ регулятора, не торговый сигнал. Сначала проверяются ожидания рынка, затем наблюдаемая реакция цен.":"This is a regulator's publication, not a trade signal. Examine expectations and observed price reactions separately."}</p>
        <div className="vel-link-path">
          <span>{focusPolicy.source==="FED_MONETARY"?"FED":"EU"}</span><i aria-hidden="true"/>
          <span>{ru?"Ожидания":"Expectations"}</span><i aria-hidden="true"/>
          <span>{ru?"USD · золото · BTC?":"USD · Gold · BTC?"}</span>
        </div>
        <small>{ru?"Возможные объекты для исследования, не доказанная причинная связь.":"Research lenses, not a proven causal relationship."}</small>
        <div className="vel-reaction">
          <div><span>BTC / 60M</span><span>{ru?"После публикации":"After publication"}</span></div>
          {reaction?.status==="OBSERVED"?<>
            <strong data-direction={reaction.changePct>=0?"up":"down"}>{reaction.changePct>=0?"+":""}{reaction.changePct.toFixed(2)}%</strong>
            <small>{ru?"Наблюдаемое изменение цены, не доказательство влияния документа.":"Observed price change, not evidence of document causality."}</small>
          </>:reaction?.status==="NOT_MEASURED"?<small role="status">{ru?"Недоступны подтверждённые минутные свечи.":"Verified minute candles unavailable."}</small>:null}
          <button type="button" onClick={()=>{void measure();}} disabled={measuring}>
            {measuring?(ru?"Проверяем данные…":"Checking prices…"):(ru?"Измерить реакцию BTC":"Measure BTC reaction")}
          </button>
        </div>
        <a href={focusPolicy.sourceUrl} rel="noopener noreferrer" target="_blank">{ru?"Открыть первоисточник":"Open original source"}<ArrowUpRight size={15} aria-hidden="true"/></a>
      </div>:mode==="world"&&focusWorld?<div className="vel-focus-content">
        <strong>{worldTitle(focusWorld.title,ru)}</strong>
        <p>{ru?"Официальное природное наблюдение с координатами. Экономическое влияние неизвестно, пока не подтверждено независимыми данными.":"A georeferenced natural observation. Financial relevance is unknown without independent evidence."}</p>
        <a href={focusWorld.sourceUrl} rel="noopener noreferrer" target="_blank">{ru?"Открыть наблюдение":"Open official observation"}<ArrowUpRight size={15} aria-hidden="true"/></a>
      </div>:<p className="vel-desk-empty">{ru?"Выберите публикацию, чтобы изучить её источник и возможные рыночные каналы.":"Choose a publication to inspect its source and possible market channels."}</p>}
    </div>
    <details className="vel-hubs">
      <summary><MapPinned size={15} aria-hidden="true"/>{ru?"Финансовые центры":"Financial centers"}<ChevronDown size={14} aria-hidden="true"/></summary>
      <div>{hubs.map(h=><button key={h.id} type="button" aria-pressed={selectedHub===h.id} onClick={()=>onHub(h.id)}>{ru?h.ru:h.en}</button>)}</div>
      <p>{ru?"Города — географические ориентиры, а не биржевые сигналы.":"Cities are geographic reference points, not trading signals."}</p>
    </details>
    <div className="vel-desk-foot"><ShieldCheck size={14} aria-hidden="true"/>
      <span>{mode==="world"&&offline?(ru?"Источники недоступны":"Feeds unavailable"):
        ru?"Показаны только полученные записи · время UTC":"Only received records shown · UTC"}</span>
    </div>
  </aside>;
}
