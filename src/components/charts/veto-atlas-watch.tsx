import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Bookmark,ArrowUpRight,ChevronDown} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import {atlasWatchKey,readAtlasWatch,mutateAtlasWatch,makeAtlasBookmark,ATLAS_TOPICS,ATLAS_BOOKMARK_LIMIT,type AtlasWatch,type AtlasWatchAction} from "@/domain/veto-atlas-watch";
import {atlasStream,type AtlasStory} from "@/domain/veto-atlas-stream";
import {atlasConnectionFocus,matchesAtlasConnection} from "@/domain/veto-atlas-connection-focus";
import type {EyeGlobalDesk,EyeGlobalLensId} from "@/domain/eye-global-research";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";
import "./veto-atlas-watch.css";

type Props={ru:boolean;expectedOwner?:string;desk?:EyeGlobalDesk;selected?:AtlasStory|null;onTopic?:(topic:EyeGlobalLensId)=>void};
export function VetoAtlasWatch(props:Props){
 const [open,setOpen]=useState(false);
 return <details className="ve-market-brief atlas-watch" open={open} onToggle={e=>setOpen(e.currentTarget.open)} data-atlas-watch>
  <summary><span><Bookmark size={16} aria-hidden="true"/>{props.ru?"ATLAS · Мои наблюдения":"ATLAS · My watch"}</span><span>{props.ru?"Локальный архив":"Local archive"} <ChevronDown size={15} aria-hidden="true"/></span></summary>
  {open&&<AtlasWatchPanel key={props.expectedOwner??"verify"} {...props}/>}
 </details>;
}
function AtlasWatchPanel({ru,expectedOwner,desk,selected,onTopic}:Props){
 const client=vetoChartsSupabase();
 const ownerRef=useRef<string|null>(null),generation=useRef(0),lock=useRef(false),mounted=useRef(false);
 const scope=JSON.stringify([expectedOwner??null,selected?.id,selected?.url,selected?.observedAt,selected?.clock,desk?.sourceObservedAt,desk?.sourceIsFresh,desk?.asOf]);
 const scopeRef=useRef(scope);
 useLayoutEffect(()=>{scopeRef.current=scope;},[scope]);
 const [view,setView]=useState<{owner:string;value:AtlasWatch}|null>(null);
 const [status,setStatus]=useState<"checking"|"ready"|"unavailable"|"saved"|"failed"|"limit">("checking");
 const [busy,setBusy]=useState(false);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  mounted.current=true;
  let active=true;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const invalidate=()=>{generation.current++;ownerRef.current=null;lock.current=false;setView(null);setBusy(false);};
  const refresh=async()=>{
   invalidate();setStatus("checking");
   const request=generation.current;
   try{
    if(!client)throw Error("UNAVAILABLE");
    const result=await withPaperReadDeadline(()=>client.auth.getUser(),8000);
    if(!active||request!==generation.current)return;
    const owner=result.data.user?.id;
    if(result.error||result.data.user?.is_anonymous===true||!owner||!atlasWatchKey(owner)||(expectedOwner&&owner!==expectedOwner))throw Error("OWNER_UNAVAILABLE");
    const stored=readAtlasWatch(window.localStorage,owner,Date.now());
    if(!stored.ok)throw Error(stored.reason);
    ownerRef.current=owner;setView({owner,value:stored.value});setStatus("ready");
   }catch{if(active&&request===generation.current){setView(null);setStatus("unavailable");}}
  };
  const sub=client?.auth.onAuthStateChange((_event,session)=>{
   if(ownerRef.current&&session?.user.id===ownerRef.current)return;
   invalidate();setStatus("checking");
   clearTimeout(timer);timer=setTimeout(()=>{if(active)void refresh();},0);
  });
  const storage=(event:StorageEvent)=>{if(event.key===null||event.key===atlasWatchKey(ownerRef.current))void refresh();};
  const focus=()=>void refresh();
  void refresh();
  window.addEventListener("focus",focus);window.addEventListener("storage",storage);
  return()=>{active=false;mounted.current=false;generation.current++;ownerRef.current=null;lock.current=false;clearTimeout(timer);sub?.data.subscription.unsubscribe();window.removeEventListener("focus",focus);window.removeEventListener("storage",storage);};
 },[client,expectedOwner,revision]);
 async function change(action:AtlasWatchAction|"save"){
  const owner=ownerRef.current;
  if(!client||!owner||view?.owner!==owner||lock.current)return;
  const request=++generation.current,initialScope=scopeRef.current;
  lock.current=true;setBusy(true);
  try{
   const result=await withPaperReadDeadline(()=>client.auth.getUser(),8000);
   if(!mounted.current||request!==generation.current||ownerRef.current!==owner)return;
   if(result.error||result.data.user?.is_anonymous===true||result.data.user?.id!==owner){ownerRef.current=null;setView(null);setStatus("unavailable");return;}
   const now=Date.now();
   let mutation:AtlasWatchAction;
   if(action==="save"){
    if(initialScope!==scopeRef.current||!desk||!selected){setStatus("failed");return;}
    const focus=atlasConnectionFocus(selected);
    const current=focus?selected.lenses.flatMap(topic=>atlasStream(desk,now,topic)).find(item=>matchesAtlasConnection(focus,item)):undefined;
    const admitted=current?atlasConnectionFocus(current):null;
    const bookmark=current&&admitted?makeAtlasBookmark({...admitted,title:current.title,source:current.source},now):null;
    if(!bookmark){setStatus("failed");return;}
    mutation={kind:"save",bookmark};
   }else mutation=action;
   const next=mutateAtlasWatch(window.localStorage,owner,mutation,now);
   if(next.ok){setView({owner,value:next.value});setStatus("saved");}
   else{setStatus(next.reason==="LIMIT"?"limit":"failed");if(next.reason!=="LIMIT"){ownerRef.current=null;setView(null);}}
  }catch{if(mounted.current&&request===generation.current){ownerRef.current=null;setView(null);setStatus("unavailable");}}
  finally{if(mounted.current&&request===generation.current){lock.current=false;setBusy(false);}}
 }
 const archive=view?.owner===ownerRef.current?view?.value:null;
 const date=(at:number)=>new Date(at).toISOString().slice(0,16).replace("T"," ")+" UTC";
 const labels:Record<EyeGlobalLensId,string>=ru?{MACRO:"Макроэкономика",EQUITIES:"Акции",RATES:"Ставки",FX:"Валюты",COMMODITIES:"Сырьё",GEOPOLITICS:"Геополитика",DIGITAL_ASSETS:"Цифровые активы"}:{MACRO:"Macro",EQUITIES:"Equities",RATES:"Rates",FX:"FX",COMMODITIES:"Commodities",GEOPOLITICS:"Geopolitics",DIGITAL_ASSETS:"Digital assets"};
 const saved=!!selected&&!!archive?.bookmarks.some(b=>b.url===selected.url);
 return <div className="ve-market-brief-body atlas-watch-body">
  <p>{ru?"Темы и закладки этого аккаунта только в данном браузере. Не серверная подписка, не фоновый мониторинг.":"Account-scoped topics and bookmarks in this browser only. No server subscription or background monitoring."}</p>
  {status==="checking"&&<p role="status">{ru?"Проверяем аккаунт…":"Verifying account…"}</p>}
  {!archive&&status!=="checking"&&<><p role="status">{ru?"Архив недоступен: требуется проверенный аккаунт и доступное хранилище.":"Archive unavailable: verified account and readable storage required."}</p><button className="vi-action" type="button" onClick={()=>setRevision(v=>v+1)}>{ru?"Повторить":"Retry"}</button><a className="vi-action" href={localizedPublicHref("/account",ru?"ru":"en")}>{ru?"Личный кабинет":"Account"}</a></>}
  {archive&&<>
   <h4>{ru?"Темы интереса":"Topics of interest"}</h4>
   <div className="atlas-watch-topics" role="group" aria-label={ru?"Темы":"Topics"}>{ATLAS_TOPICS.map(topic=><button className="vi-action" type="button" key={topic} disabled={busy} aria-pressed={archive.topics.includes(topic)} onClick={()=>void change({kind:"topic",topic,enabled:!archive.topics.includes(topic)})}>{labels[topic]}</button>)}</div>
   {desk&&onTopic&&archive.topics.length>0&&<div className="atlas-watch-topics">{archive.topics.map(topic=><button type="button" key={topic} className="vi-action" onClick={()=>onTopic(topic)}>{labels[topic]} <ArrowUpRight size={13} aria-hidden="true"/></button>)}</div>}
   {selected&&<button type="button" className="vi-action" disabled={busy||saved} onClick={()=>void change("save")}>{saved?(ru?"Публикация сохранена":"Publication saved"):(ru?"Сохранить выбранную публикацию":"Save selected publication")}</button>}
   <h4>{ru?"Закладки":"Bookmarks"} · {archive.bookmarks.length}/{ATLAS_BOOKMARK_LIMIT}</h4>
   {archive.bookmarks.length?<ul className="atlas-bookmarks">{archive.bookmarks.map(b=><li key={b.url}><a href={b.url} target="_blank" rel="noopener noreferrer">{b.title} <ArrowUpRight size={13} aria-hidden="true"/></a><small>{b.source} · {date(b.observedAt)} · {b.clock==="PUBLISHER_PUBLISHED"?(ru?"Публикация":"Published"):(ru?"Индексация":"Indexed")}</small><small>{ru?"Сохранено":"Saved"}: {date(b.savedAt)} · {ru?"Историческая закладка":"Historical bookmark"}</small><button className="vi-action" type="button" disabled={busy} onClick={()=>void change({kind:"remove",url:b.url})}>{ru?"Удалить":"Remove"}</button></li>)}</ul>:<p>{ru?"Нет сохранённых публикаций.":"No saved publications."}</p>}
  </>}
  {status==="saved"&&<p role="status">{ru?"Изменение сохранено в браузере.":"Change saved in this browser."}</p>}
  {status==="limit"&&<p role="status">{ru?"Лимит закладок. Удалите ненужную запись.":"Bookmark limit. Remove an unwanted entry."}</p>}
  {status==="failed"&&<p role="status">{ru?"Изменение не подтверждено.":"Change not confirmed."}</p>}
  <a className="vi-action" href={localizedPublicHref("/eye-lite",ru?"ru":"en")+"#eye-global"}>{ru?"Открыть поток ATLAS":"Open ATLAS stream"} <ArrowUpRight size={13} aria-hidden="true"/></a>
  <a className="vi-action" href={localizedPublicHref("/account?view=watchlist",ru?"ru":"en")}>{ru?"Сохранённые рынки · Watchlist":"Saved markets · Watchlist"} <ArrowUpRight size={13} aria-hidden="true"/></a>
  <a className="vi-action" href={localizedPublicHref("/account?view=watch",ru?"ru":"en")}>{ru?"Ценовые алерты · Watch Center":"Price alerts · Watch Center"} <ArrowUpRight size={13} aria-hidden="true"/></a>
 </div>;
}
