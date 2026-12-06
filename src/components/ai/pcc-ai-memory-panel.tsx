import {useEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import type {Asset} from "@/domain/veto-ai-dialogue";

type Summary={symbol:string;asOf:string;state:"EMPTY"|"PENDING"|"DESCRIPTIVE";receipts:number;pending:number;assessed:number;censored:number;invalidated:number};
function decode(input:unknown,symbol:string):Summary|null{
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const r=input as Record<string,unknown>;
 if(r["code"]!=="READY"||r["symbol"]!==symbol||typeof r["asOf"]!=="string"||
   !Number.isFinite(Date.parse(r["asOf"]))||Date.parse(r["asOf"])>Date.now()+60_000||
   (r["state"]!=="EMPTY"&&r["state"]!=="PENDING"&&r["state"]!=="DESCRIPTIVE")||
   r["fullHistory"]!==false||r["executionAuthority"]!==false)return null;
 const n=(k:string,max:number)=>typeof r[k]==="number"&&Number.isSafeInteger(r[k])&&Number(r[k])>=0&&Number(r[k])<=max;
 if(!n("receipts",20)||!["pending","assessed","censored","invalidated"].every(k=>n(k,60)))return null;
 const receipts=Number(r["receipts"]),pending=Number(r["pending"]),assessed=Number(r["assessed"]),censored=Number(r["censored"]),invalidated=Number(r["invalidated"]);
 if(pending+assessed+censored>3*receipts||invalidated>assessed||
    (r["state"]==="EMPTY")!==(receipts===0))return null;
 return {symbol,asOf:r["asOf"],state:r["state"],receipts,pending,assessed,censored,invalidated};
}
/** Explicit separate memory read. Never inserts private data into chat prompts,
 * saved conversations or the remote AI worker. State is ephemeral. */
export function PccAiMemoryPanel({asset,accessToken,ru}:{asset:Asset;accessToken:string;ru:boolean}){
 const [summary,setSummary]=useState<Summary|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const active=useRef<AbortController|null>(null);
 const scopeKey=asset+":"+accessToken;
 const renderedScope=useRef(scopeKey);renderedScope.current=scopeKey;
 const [summaryScope,setSummaryScope]=useState<string|null>(null);
 const symbol=asset==="BTCUSDT"?"BTC":asset==="ETHUSDT"?"ETH":"SOL";
 const tr=(en:string,rus:string)=>ru?rus:en;
 function clear(){active.current?.abort();active.current=null;setSummary(null);setSummaryScope(null);setBusy(false);setError(false);}
 useEffect(()=>{
  clear();
  const client=vetoChartsSupabase();
  const sub=client?.auth.onAuthStateChange(()=>clear());
  return()=>{active.current?.abort();active.current=null;sub?.data.subscription.unsubscribe();};
 },[asset,accessToken]);
 async function readOnce(){
  if(active.current)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setError(false);setSummary(null);
  const current=()=>active.current===controller&&!controller.signal.aborted&&renderedScope.current===scopeKey;
  const timer=setTimeout(()=>{controller.abort();if(active.current===controller){active.current=null;setBusy(false);setError(true);}},20000);
  try{
   const client=vetoChartsSupabase();
   const before=await client?.auth.getUser();
   const session=await client?.auth.getSession();
   const owner=before?.data.user?.id;
   if(!current()||!owner||before?.error||session?.error||
      session?.data.session?.user.id!==owner||session.data.session.access_token!==accessToken)throw Error("AUTH");
   const response=await fetch("/api/veto-synapse",{method:"POST",cache:"no-store",signal:controller.signal,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},
    body:JSON.stringify({action:"pcc_decision_context",payload:{scope:"DECISION_MEMORY",consent:"READ_ONCE",symbol}})});
   if(!response.ok)throw Error("UNAVAILABLE");
   const result=decode(await response.json(),symbol);
   const after=await client?.auth.getUser();
   const afterSession=await client?.auth.getSession();
   if(!current()||!result||after?.error||after?.data.user?.id!==owner||afterSession?.error||
      afterSession?.data.session?.user.id!==owner||afterSession.data.session.access_token!==accessToken)throw Error("UNVERIFIED");
   setSummaryScope(scopeKey);setSummary(result);
  }catch{if(current())setError(true);}
  finally{clearTimeout(timer);if(active.current===controller){active.current=null;setBusy(false);}}
 }
 return <section className="vai-history-tools" data-pcc-ai-memory-panel>
  <strong>{tr("Personal decision memory","Личная память решений")} · {symbol}</strong>
  <small>{tr("Read your verified history for this asset once. Not added to questions, saved chats or external models.","Разовое чтение вашей проверенной истории по активу. Не добавляется в вопросы, сохранённые диалоги или внешние модели.")}</small>
  <button type="button" disabled={busy} onClick={()=>void readOnce()}>{busy?tr("Checking…","Проверяем…"):tr("Read my history once","Прочитать мою историю один раз")}</button>
  {(summary||busy)&&<button type="button" onClick={clear}>{tr("Clear","Очистить")}</button>}
  {error&&<p role="status">{tr("Personal memory unavailable or access not confirmed.","Личная память недоступна или доступ не подтверждён.")}</p>}
  {summary&&summaryScope===scopeKey&&<div role="status">
   <p>{tr("Records","Записей")}: {summary.receipts} · {tr("Pending","Ожидают")}: {summary.pending} · {tr("Assessed","Оценены")}: {summary.assessed} · {tr("Insufficient evidence","Недостаточно данных")}: {summary.censored} · {tr("Invalidated","Отменены")}: {summary.invalidated}</p>
   <small>{summary.asOf} · {tr("Selected asset within latest 20 records. Not a forecast, return or trading recommendation.","Выбранный актив в последних 20 записях. Не прогноз, доходность или торговая рекомендация.")}</small>
  </div>}
 </section>;
}
