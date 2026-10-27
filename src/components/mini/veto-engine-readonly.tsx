import { useEffect,useState } from "react";
import { Activity, Clock3, RefreshCw, ShieldAlert, ShieldCheck, ServerOff } from "lucide-react";
import { getVetoEngineReadOnly } from "./veto-engine-readonly.functions";
import type { EngineReadOnlyPacket } from "@/domain/veto-engine-readonly";
import "./veto-engine-readonly.css";
import { usePublicEvidenceClock } from "./use-public-evidence-clock";

type Load={symbol:string;packet:EngineReadOnlyPacket|null;loading:boolean};
const msg=(ru:boolean,r:string,e:string)=>ru?r:e;
function utc(at:number|null,ru:boolean){
 if(at===null||!Number.isFinite(at))return "—";
 return new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",
 })+" UTC";
}
/** The bridge displays published engine evidence; it never labels admission as a trade signal. */
export function VetoEngineReadOnly({ru,symbol,active=true}:{
 ru:boolean;symbol:string;active?:boolean;
}){
 const [version,setVersion]=useState(0);
 const [load,setLoad]=useState<Load>({symbol:"",packet:null,loading:true});
 const sourceNow=usePublicEvidenceClock(active);
 useEffect(()=>{
  if(!active)return;
  let cancelled=false,inFlight=false;
  const refresh=async()=>{
   if(cancelled||inFlight||document.visibilityState==="hidden")return;
   inFlight=true;
   setLoad(prev=>({symbol,packet:prev.symbol===symbol?prev.packet:null,loading:true}));
   try{
    const packet=await getVetoEngineReadOnly({data:{symbol}});
    if(!cancelled)setLoad({symbol,packet,loading:false});
   }catch{
    if(!cancelled)setLoad({symbol,packet:null,loading:false});
   }finally{inFlight=false;}
  };
  void refresh();
  const timer=window.setInterval(()=>void refresh(),20_000);
  const focus=()=>{if(document.visibilityState==="visible")void refresh();};
  document.addEventListener("visibilitychange",focus);
  window.addEventListener("focus",focus);
  return ()=>{
   cancelled=true;window.clearInterval(timer);
   document.removeEventListener("visibilitychange",focus);
   window.removeEventListener("focus",focus);
  };
 },[active,symbol,version]);
 // An old response is never a current engine observation.
 const packet=load.symbol===symbol&&load.packet&&
  load.packet.checkedAt<=sourceNow+1000&&sourceNow-load.packet.checkedAt<=25_000?
  load.packet:null;
 const state=packet?.state??"OFFLINE";
 const operational=state==="OBSERVED";
 const pending=load.loading&&!packet;
 const unavailable=!pending&&state==="OFFLINE";
 const diagnostics=packet?.reason==="READ_MODEL_UNREACHABLE"?
  msg(ru,"Публичная база сейчас недоступна. Анализ свечей остаётся отдельной функцией.",
    "The public database is unavailable. Candle research remains a separate feature."):
  packet?.reason==="WORKER_HEARTBEAT_MISSING_OR_STALE"?
  msg(ru,"Нет свежего heartbeat. Подключение к базе само по себе не означает, что рабочий движок запущен.",
    "No fresh heartbeat. A database connection alone does not prove the engine worker is running."):
  msg(ru,"Нет подтверждённых свежих публикаций движка. Статус и решения не подменяются примерными данными.",
    "No confirmed fresh engine publication. Status and decisions are not replaced with sample data.");
 return <section className="vc-engine" aria-label={msg(ru,"Двигатель VETO — проверка","VETO engine verification")}>
  <header className="vc-engine__header">
   <span className="vc-engine__icon">{operational?<ShieldCheck size={20}/>:<ServerOff size={20}/>}</span>
   <span><strong>VETO / CORE STATUS</strong><small>{msg(ru,"Публикации оригинального движка · только чтение","Original engine publications · read-only")}</small></span>
   <button type="button" aria-label={msg(ru,"Проверить движок снова","Recheck engine")}
    disabled={load.loading} onClick={()=>setVersion(x=>x+1)}><RefreshCw size={17}/></button>
  </header>
  <div className="vc-engine__status" data-state={state} role="status" aria-live="polite">
   <Activity size={15}/>
   <strong>{pending?msg(ru,"ПРОВЕРКА","CHECKING"):
    state==="OBSERVED"?msg(ru,"СВЕЖИЕ ПУБЛИКАЦИИ","FRESH PUBLICATIONS"):
    state==="DEGRADED"?msg(ru,"ДАННЫЕ НЕ ПОДТВЕРЖДЕНЫ","DATA UNVERIFIED"):
    msg(ru,"ДВИЖОК НЕ ПОДТВЕРЖДЁН","ENGINE NOT VERIFIED")}</strong>
  </div>
  {unavailable?<div className="vc-engine__standby">
    <span className="vc-engine__standby-mark"><ServerOff size={24}/></span>
    <div><strong>{msg(ru,"Режим ожидания подключения","Waiting for verified connection")}</strong>
      <p>{diagnostics}</p><small>{msg(ru,"Можно пользоваться Chart, публичными событиями и интерфейсом без Supabase.",
        "Chart, public world observations and navigation can be used without Supabase.")}</small></div>
  </div>:null}
  {packet&&state!=="OFFLINE"?<div className="vc-engine__grid">
    <div><span>{msg(ru,"Рабочий процесс","Worker")}</span>
      <b>{packet.workerStatus??"—"}</b><small>{utc(packet.workerHeartbeatAt,ru)}</small></div>
    <div><span>MARKET STATE</span>
      <b>{packet.marketState??"—"}</b><small>{utc(packet.marketStateAt,ru)}</small></div>
    <div><span>MARKET SAFETY</span>
      <b>{packet.safetyVerdict??"—"}</b>
      <small>{packet.safetyScore===null?"—":packet.safetyScore+"/100"} · {utc(packet.safetyAt,ru)}</small></div>
    <div><span>MULTIMODEL</span>
      <b>{packet.consensus.state}</b>
      <small>{packet.consensus.activeProviders.join(" + ")||utc(packet.consensus.at,ru)}</small></div>
   </div>:null}
  {packet?.admission.status==="FRESH_PUBLICATION"?<p className="vc-engine__publication">
    <ShieldAlert size={16}/>{msg(ru,"Опубликованное наблюдение Trade Admission: ","Published Trade Admission observation: ")}
    <b>{packet.admission.observedAction}</b> · {utc(packet.admission.at,ru)}
    . {msg(ru,"Это не проверенный LIVE-вход: независимое подтверждение текущей цены и разрешение исполнения отсутствуют.",
     "Not an executable LIVE entry: current independent quote verification and trading authorization are absent.")}
  </p>:null}
  <div className="vc-engine__foot">
   <Clock3 size={14}/>
   <span>{packet?msg(ru,"Проверено: ","Checked: ")+utc(packet.checkedAt,ru)+" · "+packet.reason:
    load.loading?msg(ru,"Читаем опубликованные данные VETO…","Reading published VETO evidence…"):
    msg(ru,"Публичные данные движка недоступны. Это не означает, что рынок остановлен.","Engine read model unavailable. This does not mean the market is stopped.")}</span>
  </div>
  <p className="vc-engine__disclaimer">{msg(ru,
   "Свечи Hyperliquid и оригинальный VETO — независимые источники. При недоступности базы решения, точка входа, SL/TP и доходность не генерируются.",
   "Hyperliquid candles and original VETO are independent sources. Missing database evidence never becomes a decision, entry, SL/TP or performance claim.")}</p>
 </section>;
}
