import {useEffect,useRef,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";

const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const count=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?String(v):"—";
const metric=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v.toFixed(1)+" ms":"—";
const stamp=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<4102444800000?new Date(v).toISOString():"—";
export function ObservatoryPanel({ru}:{ru:boolean}){
  const [data,setData]=useState<Record<string,unknown>|null>(null);
  const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_IN"||event==="SIGNED_OUT"){pending.current?.abort();setData(null);setFailed(false);setBusy(false);}
    });
    return()=>{pending.current?.abort();sub?.data.subscription.unsubscribe();};
  },[]);
  async function refresh(){
    pending.current?.abort();const c=new AbortController();pending.current=c;
    setBusy(true);setFailed(false);setData(null);
    try{
      const {data:auth}=await vetoChartsSupabase()?.auth.getSession()??{data:null};
      if(!auth?.session?.access_token)throw Error("AUTH");
      const r=await fetch("/api/veto-synapse?view=observatory",{signal:c.signal,headers:{Authorization:"Bearer "+auth.session.access_token}});
      if(!r.ok)throw Error("UNAVAILABLE");
      const v=record(await r.json());
      if(!v||v["version"]!=="intelligence-observatory-v1"||v["grants_execution_authority"]!==false||!record(v["sections"]))throw Error("INVALID");
      if(!c.signal.aborted)setData(v);
    }catch{if(!c.signal.aborted)setFailed(true);}
    finally{if(!c.signal.aborted)setBusy(false);}
  }
  const sections=record(data?.["sections"]),w=record(sections?.["worker"]),o=record(sections?.["observations"]),
    r=record(sections?.["research"]),u=record(sections?.["usage"]);
  const symbols=o?.["status"]==="OBSERVED"&&Array.isArray(o["symbols"])?o["symbols"].slice(0,3):[];
  const items=[
    [ru?"Наборы данных":"Datasets",count(r?.["registered_datasets"])],
    [ru?"Зарегистрированные кандидаты":"Registered candidates",count(r?.["registered_candidates"])],
    [ru?"Завершённые исследования challenger":"Completed challenger jobs",count(r?.["completed_challenger_jobs"])],
    [ru?"Ответы агента сегодня":"Agent responses today",count(u?.["responses"])],
    [ru?"Попытки вызова LLM":"LLM planner attempts",count(u?.["planner_attempts"])],
    [ru?"Расходы на AI / инфраструктуру":"AI / infrastructure cost","—"],
  ];
  return <section className="synapse-market-brief" aria-label={ru?"Обсерватория":"Observatory"}>
    <header><h2>Intelligence Observatory</h2><span>{ru?"Измеримые данные":"Measured data"}</span></header>
    <button type="button" disabled={busy} onClick={()=>void refresh()}>{busy?(ru?"Получаем…":"Reading…"):(ru?"Обновить":"Refresh")}</button>
    {failed&&<p role="status">{ru?"Телеметрия пока недоступна.":"Telemetry is currently unavailable."}</p>}
    {data&&<div aria-live="polite">
      <p className="synapse-scope">{ru?"Срез на":"Snapshot at"} {stamp(data["as_of_ms"])}</p>
      <p>{ru?"Последний heartbeat":"Latest heartbeat"}: {w?.["status"]==="RECENT_HEARTBEAT"?(ru?"Недавний":"Recent"):w?.["status"]==="STALE_HEARTBEAT"?(ru?"Устарел":"Stale"):(ru?"Не подтверждён":"Unverified")}</p>
      <p className="synapse-scope">{ru?"Heartbeat не доказывает обучение или рыночный анализ.":"Heartbeat does not prove training or market analysis."}</p>
      <dl className="synapse-brief-metrics">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <h3>{ru?"Наблюдения за 24 часа":"Observations · 24h"}</h3>
      {symbols.length===0?<p>{ru?"Нет доступной телеметрии наблюдений.":"Observation telemetry unavailable."}</p>:symbols.map((item:unknown)=>{
        const row=record(item);if(!row||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(String(row["symbol"])))return null;
        return <div key={String(row["symbol"])}><strong>{String(row["symbol"])}</strong>
          <p>{ru?"Завершено / ошибки / резерв":"Completed / failed / reserved"}: {count(row["completed"])} / {count(row["failed"])} / {count(row["reserved"])}</p>
          <p>p95: {metric(row["p95_elapsed_ms"])} · {stamp(row["latest_observed_ms"])}</p></div>;
      })}
      <p className="synapse-scope">{ru?"Качество модели, текущее обучение, фактический счёт и системные ресурсы не подтверждены этим API.":"Model quality, active training, actual billing and system resources are not verified by this API."}</p>
    </div>}
  </section>;
}
