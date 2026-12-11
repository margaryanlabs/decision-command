import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {eyePrice,type EyeMarketReport,type EyeMarketLoadState} from "@/domain/eye-lite-market";
import {captureTodayObservation,readTodayObservation,saveTodayObservation,clearTodayObservation,compareTodayObservations,todayObservationKey,type TodayObservation} from "@/domain/veto-today-observation";

export function VetoTodayObservation({owner,report,state,symbols,now,ru}:{owner:string;report:EyeMarketReport;state:EyeMarketLoadState;symbols:readonly string[];now:number;ru:boolean}){
 const candidate=captureTodayObservation(report,state,symbols,now);
 const scope=JSON.stringify([owner,candidate]);
 const current=useRef<string|null>(null),generation=useRef(0);
 const [stored,setStored]=useState<{owner:string;value:TodayObservation|null}|null>(null);
 const [status,setStatus]=useState<"idle"|"busy"|"saved"|"cleared"|"failed">("idle");
 useLayoutEffect(()=>{
  current.current=scope;generation.current++;setStatus("idle");
  return()=>{current.current=null;generation.current++;};
 },[scope]);
 useEffect(()=>{
  const refresh=()=>{try{setStored({owner,value:readTodayObservation(window.localStorage,owner,Date.now())});}catch{setStored({owner,value:null});}};
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===todayObservationKey(owner))refresh();};
  refresh();window.addEventListener("storage",changed);window.addEventListener("focus",refresh);
  const sub=vetoChartsSupabase()?.auth.onAuthStateChange((_event,session)=>{
   generation.current++;setStatus("idle");
   if(session?.user.id===owner)refresh();else setStored(null);
  });
  return()=>{window.removeEventListener("storage",changed);window.removeEventListener("focus",refresh);sub?.data.subscription.unsubscribe();};
 },[owner]);
 const baseline=stored?.owner===owner?stored.value:null;
 const changes=compareTodayObservations(baseline,candidate,now);
 async function change(action:"save"|"clear"){
  if(status==="busy"||current.current!==scope)return;
  const request=++generation.current;setStatus("busy");
  try{
   const user=await vetoChartsSupabase()?.auth.getUser();
   if(current.current!==scope||generation.current!==request)return;
   if(!user||user.error||user.data.user?.id!==owner){setStatus("failed");return;}
   const time=Date.now();
   const value=captureTodayObservation(report,state,symbols,time);
   const ok=action==="save"?!!value&&saveTodayObservation(window.localStorage,owner,value,time):clearTodayObservation(window.localStorage,owner);
   setStored({owner,value:readTodayObservation(window.localStorage,owner,time)});
   setStatus(ok?(action==="save"?"saved":"cleared"):"failed");
  }catch{if(current.current===scope&&generation.current===request)setStatus("failed");}
 }
 const format=(value:number)=>new Date(value).toISOString().replace("T"," ").slice(0,19)+" UTC";
 return <section className="pcc-brief-risk" data-today-observation aria-label={ru?"Изменения с сохранённого наблюдения":"Changes since saved observation"}>
  <div>
   <h3>{ru?"С последнего сохранённого наблюдения":"Since your saved observation"}</h3>
   <p>{ru?"Сравнение маркировочных цен Hyperliquid Perpetual. До 5 рынков, только в этом браузере, до 7 дней. Это не доходность и не изменение с последнего визита.":"Hyperliquid perpetual mark-price comparison. Up to 5 markets, in this browser, for 7 days. Not investment returns or change since last visit."}</p>
   {baseline?<p>{ru?"Исходный снимок":"Baseline"}: <time dateTime={new Date(baseline.observedAt).toISOString()}>{format(baseline.observedAt)}</time></p>:<p>{ru?"Нет сохранённого наблюдения.":"No saved observation."}</p>}
   {changes.length>0&&candidate?<><p>{ru?"Текущий снимок":"Current snapshot"}: <time dateTime={new Date(candidate.observedAt).toISOString()}>{format(candidate.observedAt)}</time></p><ul>{changes.map(m=><li key={m.symbol}><strong>{m.symbol}</strong> · {eyePrice(m.previous,ru)} → {eyePrice(m.current,ru)} USD · {m.changePct>0?"+":""}{m.changePct.toFixed(2)}%</li>)}</ul></>:baseline?<p role="status">{ru?"Нет более нового сопоставимого актуального снимка.":"No newer comparable current snapshot."}</p>:null}
  </div>
  <div>
   <button className="vi-action" type="button" disabled={status==="busy"||!candidate||!!baseline&&candidate.observedAt<=baseline.observedAt} onClick={()=>void change("save")}>{baseline?(ru?"Заменить исходный снимок":"Replace baseline"):(ru?"Сохранить наблюдение":"Save observation")}</button>
   {baseline&&<button className="vi-action" type="button" disabled={status==="busy"} onClick={()=>void change("clear")}>{ru?"Удалить снимок":"Clear baseline"}</button>}
   <small role="status">{status==="saved"?(ru?"Снимок сохранён":"Observation saved"):status==="cleared"?(ru?"Снимок удалён":"Observation cleared"):status==="failed"?(ru?"Изменение не подтверждено":"Change not confirmed"):""}</small>
  </div>
 </section>;
}
