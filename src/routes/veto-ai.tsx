import {createFileRoute,notFound} from "@tanstack/react-router";
import {useEffect,useRef,useState} from "react";
import {SynapsePanel,synapseContext,synapseUiEnabled} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";
import {chartsProductSite} from "@/lib/veto-charts-public-seo";

type PublicSymbol = "BTC"|"ETH"|"SOL";
const symbols = ["BTC","ETH","SOL"] as const;
const stateLabels:Record<string,readonly [string,string]> = {
  WAIT:["Waiting for evidence","Ожидание доказательств"],
  OBSERVE:["Observation","Наблюдение"],
  READY:["Model evidence available","Доступны данные модели"],
  VETO:["Risk restriction","Ограничение риска"],
};
const riskLabels:Record<string,readonly [string,string]> = {
  CLEAN:["Clear","Без выявленных ограничений"],
  CAUTION:["Caution","Осторожность"],
  HIGH_RISK:["High risk","Высокий риск"],
  VETO:["Restricted","Ограничено"],
};
type Receipt = {symbol:PublicSymbol;status:"verified"|"insufficient"|"unavailable";checkedAt:string|null;observedAt:string|null;state:string|null;risk:string|null;quality:number|null};
const asRecord=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const asTime=(v:unknown):string|null=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
function decodeReceipt(raw:unknown,symbol:PublicSymbol):Receipt{
  const r=asRecord(raw),state=asRecord(r["marketState"]),risk=asRecord(r["marketSafety"]);
  const checkedAt=asTime(r["checkedAt"]);
  const base={symbol,checkedAt,observedAt:null,state:null,risk:null,quality:null};
  if(r["kind"]!=="VETO_PUBLIC_READOUT_V1"||r["requestedSymbol"]!==symbol||r["authorizesTrade"]!==false||!checkedAt)return {...base,status:"unavailable"};
  if(r["sourceVerified"]!==true||state["verified"]!==true||risk["verified"]!==true)return {...base,status:r["status"]==="UNAVAILABLE"?"unavailable":"insufficient"};
  const observedAt=asTime(state["asOf"]), riskAt=asTime(risk["asOf"]);
  const label=typeof state["label"]==="string"&&Object.hasOwn(stateLabels,state["label"])?state["label"]:null;
  const verdict=typeof risk["verdict"]==="string"&&Object.hasOwn(riskLabels,risk["verdict"])?risk["verdict"]:null;
  const quality=typeof state["qualityScore"]==="number"&&Number.isFinite(state["qualityScore"])&&state["qualityScore"]>=0&&state["qualityScore"]<=100?state["qualityScore"]:null;
  if(!observedAt||!riskAt||!label||!verdict||quality===null)return {...base,status:"insufficient"};
  return {...base,status:"verified",observedAt,state:label,risk:verdict,quality};
}

export const Route = createFileRoute("/veto-ai")({
  beforeLoad:() => { if (!chartsProductSite && !synapseUiEnabled) throw notFound(); },
  validateSearch:search=>({
    symbol:search["symbol"]==="SOL"? "SOL":search["symbol"]==="ETHUSDT"||search["symbol"]==="ETH"?"ETH":search["symbol"]==="BTCUSDT"||search["symbol"]==="BTC"?"BTC":undefined,
    interval:search["interval"]==="15m"||search["interval"]==="1h"||search["interval"]==="4h"?search["interval"]:undefined,
    mode:search["mode"]==="paper"||search["mode"]==="live"?search["mode"]:undefined,
  } as const),
  head:()=>({meta:[{title:"VETO AI · Financial Intelligence"},{name:"robots",content:"noindex, nofollow"}]}),
  component:ResearchWorkspace,
});

function PublicIntelligence({initialSymbol,ru}:{initialSymbol:PublicSymbol;ru:boolean}){
  const [symbol,setSymbol]=useState<PublicSymbol>(initialSymbol);
  const [receipt,setReceipt]=useState<Receipt|null>(null);
  const [busy,setBusy]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{const controller=active.current;active.current=null;controller?.abort();},[]);
  const tr=(en:string,rus:string)=>ru?rus:en;
  const href=(path:string)=>path+(ru?"?lang=ru":"");
  function select(next:PublicSymbol){
    active.current?.abort();
    active.current=null;
    setSymbol(next);setReceipt(null);setBusy(false);
  }
  async function observe(){
    active.current?.abort();
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);setReceipt(null);
    const timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch("/api/veto-public-readout?symbol="+encodeURIComponent(symbol),{method:"GET",cache:"no-store",signal:controller.signal,headers:{Accept:"application/json"}});
      if(!response.ok)throw Error("UNAVAILABLE");
      const payload:unknown=await response.json();
      if(active.current===controller&&!controller.signal.aborted)setReceipt(decodeReceipt(payload,symbol));
    }catch{
      if(active.current===controller)setReceipt({symbol,status:"unavailable",checkedAt:null,observedAt:null,state:null,risk:null,quality:null});
    }finally{
      clearTimeout(timeout);
      if(active.current===controller){active.current=null;setBusy(false);}
    }
  }
  return <section data-veto-ai-public="true" aria-labelledby="veto-ai-title">
    <div className="vi-panel">
      <p>VETO INTELLIGENCE · {tr("RESEARCH ACCESS","ИССЛЕДОВАТЕЛЬСКИЙ ДОСТУП")}</p>
      <h1 id="veto-ai-title">VETO AI</h1>
      <h2>{tr("Understand the market","Понимай рынок")}</h2>
      <p>{tr("Explore public market observations and evidence. The new conversational financial intelligence is not yet available in this release.","Изучай открытые рыночные наблюдения и доказательства. Новый разговорный финансовый интеллект пока не доступен в этой версии.")}</p>
      <div className="vi-actions"><a className="vi-action" href={href("/veto-charts")}>{tr("Open Chart","Открыть терминал")}</a><a className="vi-action" href={href("/eye-lite")}>VETO Eye</a><a className="vi-action" href={href("/invest")}>VETO Invest</a></div>
    </div>
    <section className="vi-panel" aria-labelledby="veto-ai-observation">
      <h2 id="veto-ai-observation">{tr("Market observation","Наблюдение за рынком")}</h2>
      <p>{tr("Read the existing public VETO model evidence. This is not a generated AI answer or an exchange quote.","Получить существующие открытые данные модели VETO. Это не сгенерированный ответ AI и не биржевая котировка.")}</p>
      <div className="vi-actions" role="group" aria-label={tr("Asset","Актив")}>
        {symbols.map(item=><button key={item} type="button" className={"vi-action"+(item===symbol?" vi-action--primary":"")} aria-pressed={item===symbol} onClick={()=>select(item)}>{item}</button>)}
        <button type="button" className="vi-action vi-action--primary" disabled={busy} onClick={()=>void observe()}>{busy?tr("Checking…","Проверяем…"):tr("Read market status","Получить состояние рынка")}</button>
      </div>
      <div role="status" aria-live="polite" aria-busy={busy}>
        {receipt&&<div className="vi-panel" data-veto-ai-receipt={receipt.status}>
          <h3>{receipt.symbol} · {receipt.status==="verified"?tr("Verified public evidence","Проверенные открытые данные"):receipt.status==="insufficient"?tr("Insufficient verified evidence","Недостаточно подтверждённых данных"):tr("Source unavailable","Источник недоступен")}</h3>
          {receipt.status==="verified"&&receipt.state&&receipt.risk&&<dl>
            <dt>{tr("Model state","Состояние модели")}</dt><dd>{stateLabels[receipt.state]?.[ru?1:0]}</dd>
            <dt>{tr("Risk assessment","Оценка риска")}</dt><dd>{riskLabels[receipt.risk]?.[ru?1:0]}</dd>
            <dt>{tr("Data quality score","Оценка качества данных")}</dt><dd>{receipt.quality}/100</dd>
            <dt>{tr("Observation time (UTC)","Время наблюдения (UTC)")}</dt><dd>{receipt.observedAt}</dd>
          </dl>}
          {receipt.status!=="verified"&&<p>{tr("No reliable conclusion is available. Retry or open the chart to inspect the market directly.","Надёжного вывода пока нет. Повтори проверку или открой график, чтобы изучить рынок напрямую.")}</p>}
          {receipt.checkedAt&&<p>{tr("Checked (UTC)","Проверено (UTC)")}: {receipt.checkedAt}</p>}
          <p>{tr("Source: VETO public read models. No trade authorization.","Источник: открытые данные моделей VETO. Без допуска к торговле.")}</p>
        </div>}
      </div>
    </section>
    <section className="vi-panel">
      <h2>{tr("Ask VETO","Спроси VETO")}</h2>
      <p>{tr("Conversational analysis, hypothesis checking and financial memory are under development. No simulated answers are provided.","Диалоговый анализ, проверка гипотез и финансовая память находятся в разработке. Имитация ответов отключена.")}</p>
    </section>
  </section>;
}

function ResearchWorkspace() {
  const {locale}=useI18n();
  const ru=locale==="ru";
  const {symbol,interval,mode}=Route.useSearch();
  return <main className="vi-workspace">
    {chartsProductSite?<PublicIntelligence key={symbol??"BTC"} initialSymbol={symbol??"BTC"} ru={ru}/>:<h1>VETO AI</h1>}
    {synapseUiEnabled&&<section className="synapse-panel" aria-label={ru?"Закрытая исследовательская среда":"Restricted research workspace"}>
      {chartsProductSite?<details><summary>{ru?"Закрытая исследовательская среда":"Restricted research workspace"}</summary><SynapsePanel context={synapseContext(ru,symbol==="ETH"?"ETH":"BTC",interval,mode)} workspace/></details>:<SynapsePanel context={synapseContext(ru,symbol==="ETH"?"ETH":"BTC",interval,mode)} workspace/>}
    </section>}
  </main>;
}
