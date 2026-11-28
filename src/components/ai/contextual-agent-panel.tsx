import {useEffect,useRef,useState,type FormEvent} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";

type SymbolId="BTCUSDT"|"ETHUSDT"|"SOLUSDT";
type Reply={answer:string;mode:"RULE_BASED"|"LLM_ROUTED"|"RULE_BASED_FALLBACK";evidence:{tool:string;payload:unknown}[]};
function parse(input:unknown):Reply|null{
  if(!input||typeof input!=="object")return null;
  const r=input as Record<string,unknown>;
  if(r["version"]!=="contextual-agent-v1"||r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||
    !["RULE_BASED","LLM_ROUTED","RULE_BASED_FALLBACK"].includes(String(r["mode"]))||
    typeof r["answer"]!=="string"||r["answer"].length>16000||!Array.isArray(r["evidence"])||
    r["evidence"].length>6||r["evidence"].some(x=>!x||typeof x!=="object"||
      !["market","challenge","macro","memory","sentinel","microstructure"].includes(x.tool)))return null;
  return input as Reply;
}
export function ContextualAgentPanel({ru,initialSymbol}:{ru:boolean;initialSymbol:SymbolId}){
  const [symbol,setSymbol]=useState<SymbolId>(initialSymbol);
  const [question,setQuestion]=useState("");
  const [reply,setReply]=useState<Reply|null>(null);
  const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  const [external,setExternal]=useState(false);
  const pending=useRef<AbortController|null>(null);
  function reset(){pending.current?.abort();setReply(null);setFailed(false);setBusy(false);}
  useEffect(()=>{reset();setSymbol(initialSymbol);},[initialSymbol]);
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN"){reset();setQuestion("");setExternal(false);}
    });
    return()=>{pending.current?.abort();sub?.data.subscription.unsubscribe();};
  },[]);
  async function ask(event:FormEvent){
    event.preventDefault();
    if(busy||question.trim().length<3)return;
    reset();const controller=new AbortController();pending.current=controller;setBusy(true);
    try{
      const {data}=await vetoChartsSupabase()?.auth.getSession()??{data:null};
      if(!data?.session?.access_token)throw Error("AUTH");
      const response=await fetch("/api/veto-synapse",{method:"POST",signal:controller.signal,
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},
        body:JSON.stringify({action:"contextual_ask",payload:{symbol,locale:ru?"ru":"en",question:question.trim(),external_planner:external}})});
      if(!response.ok)throw Error("UNAVAILABLE");
      const value=parse(await response.json());
      if(!value)throw Error("INVALID");
      if(!controller.signal.aborted)setReply(value);
    }catch{if(!controller.signal.aborted)setFailed(true);}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  return <section className="synapse-market-brief" aria-label={ru?"Финансовый агент":"Financial agent"}>
    <header><h2>{ru?"Финансовый агент":"Financial Agent"}</h2><span>1h · Research</span></header>
    <p className="synapse-scope">{ru?"Рынок, гипотезы, макроэкономика, микроструктура, память и Sentinel. Только проверенные снимки.":"Market, hypotheses, macro, microstructure, memory and Sentinel. Verified snapshots only."}</p>
    <form onSubmit={event=>void ask(event)}>
      <label>{ru?"Актив":"Asset"}<select value={symbol} onChange={e=>{reset();setSymbol(e.target.value as SymbolId);}}>
        {["BTCUSDT","ETHUSDT","SOLUSDT"].map(s=><option key={s}>{s}</option>)}</select></label>
      <label>{ru?"Вопрос":"Question"}<textarea value={question} maxLength={1600} disabled={busy} onChange={e=>{reset();setQuestion(e.target.value);}}
        placeholder={ru?"Что изменилось на рынке?":"What changed in the market?"}/></label>
      <label><input type="checkbox" checked={external} disabled={busy} onChange={e=>{reset();setExternal(e.target.checked);}}/>
        {ru?"Разрешить отправку текста вопроса внешней модели только для выбора разделов. Не вводите личные данные.":"Allow sending question text to an external model for section selection only. Do not enter personal data."}</label>
      <button type="submit" disabled={busy||question.trim().length<3}>{busy?(ru?"Проверяем…":"Checking…"):(ru?"Спросить VETO":"Ask VETO")}</button>
    </form>
    {failed&&<p role="status">{ru?"Финансовый агент пока недоступен.":"Financial agent is currently unavailable."}</p>}
    {reply&&<div aria-live="polite"><p className="synapse-scope">{reply.mode==="LLM_ROUTED"?(ru?"Маршрутизация AI · расчётные факты":"AI routing · computed facts"):(ru?"Расчётный режим":"Rule-based")}</p>
      {reply.evidence.some(item=>item.tool==="microstructure")&&<p className="synapse-scope">{ru?"Ответ о микроструктуре относится к моменту указанного снимка; не является текущими котировками.":"Microstructure answer refers to the stated snapshot time; not current quotes."}</p>}
      {reply.answer.split("\n\n").map((part,i)=><p key={i}>{part}</p>)}
      <details><summary>{ru?"Доказательства":"Evidence"}</summary>{reply.evidence.map(item=><div key={item.tool}><strong>{item.tool}</strong><pre>{JSON.stringify(item.payload,null,2)}</pre></div>)}</details>
    </div>}
  </section>;
}
