import {useEffect,useRef,useState} from "react";
import {runEyeResearch,type EyeResearchRun,type EyeWorkerId} from "@/domain/eye-research-run";
import "./veto-eye-research-run.css";
const names:Record<EyeWorkerId,[string,string]>={MACRO:["Экономика","Economics"],RATES:["Ставки","Rates"],FX:["Валюты","FX"],ISSUER:["Эмитент","Issuer"]};
export function VetoEyeResearchRun({ru}:{ru:boolean}){
  const [country,setCountry]=useState("USA"),[pair,setPair]=useState("EURUSD"),[ticker,setTicker]=useState("");
  const [run,setRun]=useState<EyeResearchRun|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  const start=async()=>{
    if(active.current)return;
    const controller=new AbortController();active.current=controller;setRun(null);setError(false);setBusy(true);
    try{
      const result=await runEyeResearch({country,pair,ticker:ticker.trim().toUpperCase(),year:new Date().getUTCFullYear()},controller.signal);
      if(active.current===controller)setRun(result);
    }catch{if(active.current===controller&&!controller.signal.aborted)setError(true);}
    finally{if(active.current===controller){active.current=null;setBusy(false);}}
  };
  const cancel=()=>{active.current?.abort();active.current=null;setBusy(false);};
  return <section className="vel-run" aria-label={ru?"Исполняемое исследование":"Executable research"}>
    <header><div><small>VETO EYE / RESEARCH RUN</small><h3>{ru?"Исследовательская сессия":"Research session"}</h3></div><span>{ru?"Параллельные источники · без LLM":"Parallel source workers · no LLM"}</span></header>
    <form onSubmit={e=>{e.preventDefault();void start();}}>
      <label>{ru?"Страна (ISO3)":"Country (ISO3)"}<input value={country} onChange={e=>setCountry(e.target.value.toUpperCase())} maxLength={3} pattern="[A-Z]{3}" required disabled={busy}/></label>
      <label>{ru?"Валютная пара":"FX pair"}<select value={pair} onChange={e=>setPair(e.target.value)} disabled={busy}>{["EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD","EURGBP","EURJPY"].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{ru?"Тикер SEC (необязательно)":"SEC ticker (optional)"}<input value={ticker} onChange={e=>setTicker(e.target.value.toUpperCase())} maxLength={12} pattern="[A-Z0-9][A-Z0-9.\\-]{0,11}" disabled={busy}/></label>
      <button type="submit" disabled={busy}>{busy?(ru?"Получение данных…":"Retrieving data…"):(ru?"Запустить исследование":"Run research")}</button>
      {busy&&<button type="button" onClick={cancel}>{ru?"Отмена":"Cancel"}</button>}
    </form>
    <div role="status" aria-live="polite">{error&&(ru?"Исследование не завершилось. Проверьте параметры.":"Research did not complete. Check inputs.")}{run&&(ru?"Получено источников: ":"Sources observed: ")+run.observed+"/"+run.requested}</div>
    {run&&<><div className="vel-run-receipts">{run.receipts.map(x=><article key={x.id}><small>{names[x.id][ru?0:1]} · {x.source}</small><strong>{x.status==="OBSERVED"?(x.value===null?x.detail:x.value.toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:6})+" "+x.unit):x.status==="NOT_REQUESTED"?(ru?"Не запрошено":"Not requested"):(ru?"Недоступно":"Unavailable")}</strong>{x.period&&<span>{x.period} · {x.detail}</span>}{x.sourceUrl&&<a href={x.sourceUrl} target="_blank" rel="noopener noreferrer">{ru?"Первоисточник":"Primary source"}</a>}</article>)}</div><p><b>WAIT</b> · {ru?"Периоды наблюдений различаются. Эти данные не доказывают причинность и не являются торговой рекомендацией.":"Observation periods differ. These data do not establish causality or a trade recommendation."}</p></>}
  </section>;
}
