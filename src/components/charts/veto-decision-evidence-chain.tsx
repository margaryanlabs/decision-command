import { lazy, Suspense, useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import type { ObservedCvd } from "@/domain/veto-observed-cvd";
import type { VetoNowSnapshot } from "@/domain/veto-charts-now";
import type { VetoLivePulse } from "@/domain/veto-live-pulse";
import {
  DECISION_CHAIN_MAX_AGE_MS,deriveVetoDecisionChain,parseVetoPublicChainEvidence,
  type VetoPublicChainEvidence,
} from "@/domain/veto-decision-evidence-chain";
import "./veto-decision-evidence-chain.css";
// The journal reads Supabase; never load its transport or vendor SDK until
// the user opens the contextual panel. Chart bootstrap stays independent.
const VetoSentinelJournal = lazy(() => import("./veto-sentinel-journal").then(
  module => ({default:module.VetoSentinelJournal})
));

function usePublicPipelineReceipt(symbol:string,eligible:boolean){
  const [receipt,setReceipt]=useState<VetoPublicChainEvidence|null>(null);
  const [loading,setLoading]=useState(false);
  const [clock,setClock]=useState(Date.now());
  const [retried,setRetried]=useState(0);
  useEffect(()=>{
    setReceipt(null);
    setLoading(false);
    if(!eligible)return;
    let closed=false,busy=false;
    let controller:AbortController|null=null;
    const attempt=async()=>{
      if(closed||busy||document.visibilityState==="hidden"||!navigator.onLine)return;
      busy=true;
      const signal=new AbortController();controller=signal;
      const timeout=window.setTimeout(()=>signal.abort(),12_500);
      setLoading(true);
      try{
        // Same-origin, public GET only. The static Render preview has no API
        // handler; it must show unavailable, never hallucinate engine status.
        const response=await fetch("/api/veto-public-pipeline-health?symbol="+encodeURIComponent(symbol),{
          method:"GET",signal:signal.signal,cache:"no-store",credentials:"omit",
          headers:{Accept:"application/json"},
        });
        const contentType=response.headers.get("content-type")??"";
        if(!response.ok||!contentType.toLowerCase().includes("application/json"))
          throw Error("PUBLIC_READ_MODEL_NOT_AVAILABLE");
        const raw=await response.text();
        if(raw.length>30_000)throw Error("PUBLIC_READ_MODEL_TOO_LARGE");
        const next=parseVetoPublicChainEvidence(JSON.parse(raw) as unknown,symbol,Date.now());
        if(!closed)setReceipt(next);
      }catch{if(!closed)setReceipt(null);}
      finally{
        window.clearTimeout(timeout);busy=false;
        if(controller===signal)controller=null;
        if(!closed)setLoading(false);
      }
    };
    void attempt();
    const poll=window.setInterval(()=>void attempt(),12_000);
    const tick=window.setInterval(()=>setClock(Date.now()),1_000);
    const resume=()=>{if(document.visibilityState!=="hidden")void attempt();};
    document.addEventListener("visibilitychange",resume);
    window.addEventListener("online",resume);
    return()=>{
      closed=true;controller?.abort();
      window.clearInterval(poll);window.clearInterval(tick);
      document.removeEventListener("visibilitychange",resume);
      window.removeEventListener("online",resume);
    };
  },[symbol,eligible,retried]);
  return {
    evidence:receipt&&receipt.checkedAt!==null &&
      clock-receipt.checkedAt<=DECISION_CHAIN_MAX_AGE_MS?receipt:null,
    loading,
    refresh:()=>setRetried(v=>v+1),
  };
}
const stateRu={
  WITHHELD:"ОЖИДАНИЕ ИСТОЧНИКОВ",CONFLICT:"РАСХОЖДЕНИЕ ДАННЫХ",
  OBSERVED:"НАБЛЮДЕНИЯ СОБРАНЫ",
} as const;
const stateEn={
  WITHHELD:"WAITING FOR EVIDENCE",CONFLICT:"SOURCES DIVERGE",
  OBSERVED:"OBSERVATIONS AVAILABLE",
} as const;
const fmt=(p:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:p<10?4:2}).format(p);

/**
 * Context-only Decision Chain. This is NOT the VETO Decision Engine verdict:
 * a pipeline receipt proves operational freshness, not a BUY/SELL or order.
 */
export function VetoDecisionEvidenceChain({symbol,market,chart,pulse,cvd,ru,enabled,onAsk}:{
  symbol:string;market:VetoMarket|null;chart:VetoNowSnapshot|null;
  pulse:VetoLivePulse;cvd?:ObservedCvd;ru:boolean;enabled:boolean;onAsk:()=>void;
}){
  const [sentinelOpen,setSentinelOpen]=useState(false);
  const eligible=enabled&&!!market&&market.kind==="perp"&&market.coin===symbol&&
    ["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"].includes(symbol);
  const {evidence,loading,refresh}=usePublicPipelineReceipt(symbol,eligible);
  const chain=deriveVetoDecisionChain({market,chart,pulse,pipeline:evidence,replaying:!enabled});
  const flow=pulse.kind==="UNAVAILABLE"?(ru?"Недостаточно сделок или L2":"Insufficient trades or L2"):
    pulse.kind==="DIVERGENT"?(ru?"Сделки и заявки расходятся":"Trades and orders diverge"):
    pulse.kind==="MIXED"?(ru?"Однозначного согласия нет":"No clear agreement"):
    (ru?"Поток и ликвидность согласованы":"Flow and depth aligned");
  return <section className="v56-chain" data-v56-decision-chain data-v56-chain-state={chain.state}
    data-v56-pipeline={evidence?.status??"UNAVAILABLE"}>
    <div className="v56-chain-header">
      <div><ShieldCheck size={15} aria-hidden="true"/>
        <strong>VETO / DECISION CHAIN</strong></div>
      <span>{(ru?stateRu:stateEn)[chain.state]}</span>
    </div>
    <p className="v56-chain-desc">{ru?
      "Сверка независимых свидетельств. Не команда Decision Engine, не прогноз и не разрешение на сделку.":
      "Independent evidence reconciliation, not a Decision Engine verdict, forecast or trade authorization."}</p>
    {!eligible&&<p className="v56-chain-limit">
      <AlertTriangle size={14}/>{ru?
        "Контекст доступен только для подтверждённых perpetual-рынков поддерживаемых активов.":
        "Decision context is limited to verified supported perpetual instruments."}</p>}
    <div className="v56-chain-rows">
      <div data-v56-chart={chain.chartVerified?"VERIFIED":"WITHHELD"}>
        {chain.chartVerified?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}
        <div><strong>{ru?"Закрытые свечи":"Closed candle evidence"}</strong>
          <small>{chain.chartVerified&&chart?.lastCloseTime?
            new Date(chart.lastCloseTime).toISOString().slice(0,16).replace("T"," ")+" UTC":
            (ru?"Текущий срез не подтверждён":"Current chart not verified")}</small></div>
        <span>{chain.chartVerified?"VERIFIED":"—"}</span>
      </div>
      <div data-v56-flow={chain.flowVerified?"VERIFIED":"WITHHELD"}>
        {chain.flowVerified?<Activity size={15}/>:<Clock3 size={15}/>}
        <div><strong>{ru?"Сделки + L2 (Hyperliquid)":"Trades + L2 (Hyperliquid)"}</strong>
          <small>{flow}</small></div>
        <span>{chain.flowVerified?"OBSERVED":"—"}</span>
      </div>
      <div data-v56-pipeline-row={chain.pipelineVerified?"VERIFIED":"WITHHELD"}>
        {chain.pipelineVerified?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}
        <div><strong>{ru?"Здоровье конвейера VETO":"VETO pipeline processing health"}</strong>
          <small>{!eligible?(ru?"Не относится к этому рынку":"Not applicable to this market"):
            evidence?.status==="CURRENT"?(ru?"4/4 этапа актуальны; не подтверждение котировки":"4/4 processing stages current; not a price receipt"):
            evidence?.reason==="HYPERLIQUID_MARKET_FALLBACK"?
              (ru?"Рынок наблюдается через Hyperliquid · этапы VETO недоступны":"Market observation via Hyperliquid · VETO stages unavailable"):
            evidence?.status==="PARTIAL"?(ru?"Частично подтверждён · проверь источники":"Partially verified; inspect sources"):
            loading?(ru?"Читаю публичный источник…":"Checking public source…"):
            (ru?"Публичный источник недоступен · решение не подтверждено":"Public source unavailable; decision unverified")}</small></div>
        <span>{chain.pipelineVerified?"CURRENT":"—"}</span>
      </div>
    </div>
    {cvd && <div className="v68-cvd-chain" data-v68-cvd-chain={cvd.status}
      aria-label={ru?"Дельта наблюдаемых исполнений":"Observed trade delta evidence"}>
      <strong>OBSERVED CVD · {ru?"ТЕКУЩАЯ СЕССИЯ":"CURRENT SESSION"}</strong>
      <small>{cvd.status==="OBSERVED" && cvd.deltaQuote!==null
        ? (ru?"Подтверждённых сделок: ":"Verified observed trades: ")+cvd.tradeCount+
          " · Δ "+(cvd.deltaQuote>0?"+":"")+
          new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(cvd.deltaQuote)+
          " "+(market?.quote??"")+
          (ru?" · Только наблюдение, не решение движка":" · Observational, not an engine verdict")
        : (ru?"Непрерывный поток сделок не подтверждён; показатель скрыт."
             :"Continuous trade stream not verified; value withheld.")}</small>
    </div>}
    {chain.boundary&&<div className="v56-chain-boundary">
      <span>{ru?"Ближайшее условие по закрытым свечам":"Nearest closed-bar condition"}</span>
      <strong>{chain.boundary.direction==="ABOVE"?(ru?"Выше ":"Above "):(ru?"Ниже ":"Below ")}
        {fmt(chain.boundary.price)}</strong>
      <small>{ru?"Требует будущего подтверждения; не вход":"Requires future confirmation; not an entry"}</small>
    </div>}
    <button type="button" className="v56-sentinel-trigger" aria-expanded={sentinelOpen}
      onClick={()=>setSentinelOpen(value=>!value)}>
      {ru?(sentinelOpen?"Скрыть серверный журнал":"Проверить серверный Sentinel"):
        (sentinelOpen?"Hide server journal":"Inspect autonomous Sentinel")}
    </button>
    {sentinelOpen&&<Suspense fallback={<p className="v56-chain-desc">{ru?"Загружаю журнал Sentinel…":"Loading Sentinel journal…"}</p>}>
      <VetoSentinelJournal symbol={symbol} ru={ru} enabled={eligible}/>
    </Suspense>}
    <div className="v56-chain-footer">
      <span>{chain.sourceCount}/3 {ru?"независимых наблюдения":"independent receipts"}</span>
      {eligible && ["BTC", "ETH", "SOL"].includes(symbol) &&
        <a href={ru ? "/market-research?lang=ru" : "/market-research?lang=en"}>
          {ru ? "Журнал Paper" : "Paper journal"}
        </a>}
      <button type="button" onClick={refresh} disabled={!eligible||loading}
        aria-label={ru?"Обновить проверку конвейера VETO":"Refresh VETO pipeline verification"}>
        {ru?"Перепроверить":"Recheck"}
      </button>
      <button type="button" onClick={onAsk}>{ru?"Объяснить график":"Explain chart"}</button>
    </div>
  </section>;
}
