import {useEffect,useState} from "react";
import {ShieldCheck,ShieldAlert,Clock3,BookOpen} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {decodeV122OwnerEvidence,type V122OwnerEvidence}
 from "@/domain/veto-charts-v122-evidence-passport";
import "./veto-charts-v122-evidence-passport.css";

type Status="LOADING"|"READY"|"AUTH_REQUIRED"|"NOT_FOUND"|"NOT_READY"|"UNAVAILABLE";
const stamp=(value:string,ru:boolean)=>new Date(value).toLocaleString(
 ru?"ru-RU":"en-US",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
const translations:Record<string,[string,string]>={
 bullish:["Рост","Bullish"],bearish:["Снижение","Bearish"],neutral:["Диапазон","Range"],
 TRIGGERED:["Условие подтверждалось","Trigger observed"],
 TRIGGERED_THEN_INVALIDATED:["Подтверждено и отменено","Triggered then invalidated"],
 INVALIDATED_BEFORE_TRIGGER:["Отменено до пробоя","Invalidated before trigger"],
 NOT_TRIGGERED:["Пробой не наступил","Not triggered"],
 RANGE_HELD:["Диапазон сохранился","Range held"],
 RANGE_BROKEN:["Диапазон нарушился","Range broken"],
 CENSORED:["Недостаточно данных","Insufficient evidence"],
};
const label=(s:string,ru:boolean)=>translations[s]?.[ru?0:1]??s;

export function VetoChartsV122EvidencePassport({receiptId,ru}:{
 receiptId:string;ru:boolean;
}){
 const [status,setStatus]=useState<Status>("LOADING");
 const [passport,setPassport]=useState<V122OwnerEvidence|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  async function inspect(){
   setPassport(null);setStatus("LOADING");
   try{
    const auth=await vetoChartsSupabase()?.auth.getSession();
    if(controller.signal.aborted)return;
    const token=auth?.data.session?.access_token;
    if(!token){setStatus("AUTH_REQUIRED");return;}
    const response=await fetch("/api/charts-decision-evidence?receiptId="+encodeURIComponent(receiptId),{
      method:"GET",
      cache:"no-store",
      signal:controller.signal,
      headers:{Authorization:"Bearer "+token,Accept:"application/json"},
    });
    if(controller.signal.aborted)return;
    if(response.status===401){setStatus("AUTH_REQUIRED");return;}
    if(response.status===404){setStatus("NOT_FOUND");return;}
    if(response.status===503){
      try{
        const failure:unknown=await response.json();
        if(controller.signal.aborted)return;
        if(failure&&typeof failure==="object"&&!Array.isArray(failure)&&
           (failure as Record<string,unknown>)["code"]==="MEMORY_NOT_READY"){
          setStatus("NOT_READY");return;
        }
      }catch{/* treat as unavailable */}
      if(!controller.signal.aborted)setStatus("UNAVAILABLE");
      return;
    }
    if(!response.ok){setStatus("UNAVAILABLE");return;}
    const raw:unknown=await response.json();
    if(controller.signal.aborted)return;
    if(!raw||typeof raw!=="object"||Array.isArray(raw)||
      (raw as Record<string,unknown>)["ok"]!==true){
      setStatus("UNAVAILABLE");return;
    }
    const parsed=decodeV122OwnerEvidence((raw as Record<string,unknown>)["evidence"],receiptId);
    if(!parsed){setStatus("UNAVAILABLE");return;}
    setPassport(parsed);setStatus("READY");
   }catch{
    if(!controller.signal.aborted){setPassport(null);setStatus("UNAVAILABLE");}
   }
  }
  // Subscribe before awaiting session validation to prevent a logout race.
  const subscription=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
    // INITIAL_SESSION may arrive during the very first authenticated fetch;
    // only a real identity/session transition invalidates the current view.
    if(event==="INITIAL_SESSION")return;
    controller.abort();setPassport(null);setStatus("AUTH_REQUIRED");
  });
  void inspect();
  return()=>{controller.abort();subscription?.data.subscription.unsubscribe();};
 },[receiptId]);
 return <section className="vc122-passport" data-v122-owner-passport
  data-v122-status={status} aria-label="VETO owner evidence passport">
   <header><div><span>VETO / EVIDENCE PASSPORT</span>
     <h5>{ru?"Паспорт серверной гипотезы":"Server hypothesis passport"}</h5></div>
     <ShieldCheck size={18} aria-hidden="true"/></header>
   {status==="LOADING"&&<p role="status"><Clock3 size={15}/>{ru?"Читаем серверную запись…":"Checking server receipt…"}</p>}
   {status!=="LOADING"&&status!=="READY"&&<p role="alert" className="vc122-passport-error">
     <ShieldAlert size={15}/>{status==="AUTH_REQUIRED"?
       ru?"Для просмотра требуется активный вход.":"An active sign-in is required.":
       status==="NOT_FOUND"?
       ru?"Запись не найдена или недоступна этому аккаунту.":"Receipt not found or not accessible to this account.":
       status==="NOT_READY"?
       ru?"Серверная память ещё не подключена. Паспорт не может быть загружен.":"Server memory has not been provisioned; passport cannot be loaded.":
       ru?"Доказательства не удалось подтвердить. Данные скрыты.":"Evidence could not be verified; no data is shown."}</p>}
   {status==="READY"&&passport&&<>
     <div className="vc122-passport-grid">
       <div><small>{ru?"Инструмент / период":"Symbol / interval"}</small>
          <strong>{passport.symbol} · {passport.interval}</strong></div>
       <div><small>{ru?"Дата фиксации":"Recorded"}</small>
          <strong>{stamp(passport.recordedAt,ru)}</strong></div>
       <div><small>{ru?"Последнее закрытие":"Anchor close"}</small>
          <strong>{passport.observedPrice.toLocaleString(ru?"ru-RU":"en-US")}</strong></div>
       <div><small>{ru?"Состояние исходов":"Outcome state"}</small>
          <strong>{passport.outcomeState==="OBSERVED"?
           ru?"Проверено по будущим свечам":"Later bars checked":
           ru?"Ожидают проверки":"Pending"}</strong></div>
     </div>
     <div className="vc122-passport-chain">
      <span>{ru?"Внутренняя проверка SHA-256":"Internal SHA-256 check"}</span>
      <code title={passport.receiptSha256}>Receipt: {passport.receiptSha256.slice(0,20)}…</code>
      <code title={passport.sourceSha256}>Source: {passport.sourceSha256.slice(0,20)}…</code>
      <small>{ru?"Целостность проверена сервером. Это не независимое заверение.":
        "Integrity checked on server; this is not independent attestation."}</small>
     </div>
     <div className="vc122-passport-hypotheses"><strong><BookOpen size={15}/>
       {ru?"Условия, зафиксированные до исхода":"Conditions frozen before outcome"}</strong>
       {passport.hypotheses.map(h=><article key={h.direction}>
         <div><b>{label(h.direction,ru)}</b>
          <span>{h.outcome?label(h.outcome.result,ru):(ru?"Не оценено":"Pending")}</span></div>
         <p>{ru?"Порог":"Trigger"}: {h.trigger??"—"} ·
          {ru?"Отмена":"Invalidation"}: {h.invalidation??"—"}</p>
         <small>{ru?"Идентификаторы исходных доказательств":"Source evidence IDs"}: {h.evidenceIds.join(" · ")}</small>
         {h.outcome&&<small>{ru?"Проверено до":"Evaluated through"}: {stamp(h.outcome.at,ru)}</small>}
       </article>)}
     </div>
     <p className="vc122-passport-boundary">
       {ru?"Доступ только к записи текущего владельца Charts. Приватный institutional Intelligence НЕ подключён. Это условия движения цены, не торговая доходность, рекомендация или допуск к реальным ордерам.":
        "Owner-scoped Charts receipt only. Private institutional Intelligence is NOT connected. These are price conditions, not trading performance, advice or order authority."}
     </p>
   </>}
  </section>;
}
