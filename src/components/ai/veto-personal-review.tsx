import {useEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {decodePersonalReview} from "@/domain/veto-pcc-personal-review";
import {withPccReadDeadline} from "@/domain/veto-pcc-read-deadline";
import type {Asset} from "@/domain/veto-ai-dialogue";
export function VetoPersonalReview({ownerId,asset,ru}:{ownerId:string;asset:Asset;ru:boolean}){
 const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [result,setResult]=useState<ReturnType<typeof decodePersonalReview>>(null);
 const request=useRef<AbortController|null>(null);
 const client=vetoChartsSupabase();
 const clear=()=>{request.current?.abort();request.current=null;setConsent(false);setResult(null);setBusy(false);setError(false);};
 useEffect(()=>{
  const sub=client?.auth.onAuthStateChange((event,session)=>{
   if(event==="INITIAL_SESSION"||(event!=="SIGNED_OUT"&&session?.user.id===ownerId))return;
   clear();
  });
  return()=>{request.current?.abort();request.current=null;sub?.data.subscription.unsubscribe();};
 },[client,ownerId]);
 async function review(){
  if(!consent||busy||request.current||!client)return;
  const controller=new AbortController();request.current=controller;setConsent(false);setBusy(true);setError(false);setResult(null);
  const current=()=>request.current===controller&&!controller.signal.aborted;
  try{
   const before=await client.auth.getUser(),session=await client.auth.getSession();
   if(!current()||before.error||before.data.user?.id!==ownerId||session.error||session.data.session?.user.id!==ownerId)throw Error("OWNER");
   const token=session.data.session.access_token;
   const raw=await withPccReadDeadline(async signal=>{
    const response=await fetch("/api/veto-synapse",{method:"POST",cache:"no-store",signal,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"personal_memory_review",payload:{symbol:asset,locale:ru?"ru":"en",consent:true}})});
    if(!response.ok)throw Error("UNAVAILABLE");
    return await response.json() as unknown;
   },30000,controller.signal);
   const data=decodePersonalReview(raw,asset),after=await client.auth.getUser();
   if(!current()||!data||after.error||after.data.user?.id!==ownerId)throw Error("UNVERIFIED");
   setResult(data);
  }catch{if(current()){setResult(null);setError(true);}}
  finally{if(current()){request.current=null;setBusy(false);}}
 }
 return <details className="vai-history-tools" data-pcc-personal-review onToggle={e=>{if(!e.currentTarget.open)clear();}}>
  <summary>{ru?"Личный обзор решений · пилот":"Personal decision review · pilot"}</summary>
  <p>{ru?"Разовый обзор выбранного актива по последним 20 записям аккаунта. Архив не передаётся в AI-движок или внешнему провайдеру; обзор не сохраняется в диалоге. Требуется разрешённый серверный пилот и Pro.":"One-off review of this asset within your latest 20 account receipts. The archive is not sent to the AI engine or external provider; the review is not saved in chat. Requires an enabled server pilot and Pro."}</p>
  <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{ru?"Разрешаю прочитать мои записи для этого обзора":"I authorize reading my records for this review"}</label>
  <button type="button" disabled={!consent||busy} onClick={()=>void review()}>{busy?(ru?"Проверяем…":"Checking…"):(ru?"Сформировать обзор":"Generate review")}</button>
  {error&&<p role="status">{ru?"Обзор недоступен: проверьте доступ или источники.":"Review unavailable: check access or sources."}</p>}
  {result&&<section aria-live="polite">
   <h3>{ru?"Личная история ·":"Personal archive ·"} {asset}</h3>
   <p>{ru?"Записей / гипотез / оценено / ожидают / цензурировано / отменено":"Receipts / hypotheses / assessed / pending / censored / invalidated"}: {result.memory.receipts} / {result.memory.hypotheses} / {result.memory.assessed} / {result.memory.pending} / {result.memory.censored} / {result.memory.invalidated}</p>
   <p>{new Date(result.memory.asOf).toISOString()} · {ru?"Не полная история и не доходность.":"Not lifetime history or returns."}</p>
   <h3>{ru?"Независимый рыночный обзор AI":"Independent AI market review"}</h3><p style={{whiteSpace:"pre-wrap"}}>{result.market.answer}</p>
   <p>{ru?"Исторические исходы и текущий рынок — разные источники; причинная связь и торговое преимущество не доказаны. WAIT.":"Historical outcomes and current market are separate sources; causation and trading edge are not established. WAIT."}</p>
  </section>}
 </details>;
}
