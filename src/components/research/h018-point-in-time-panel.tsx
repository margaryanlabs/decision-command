import {Link} from "@tanstack/react-router";
import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowRight,ArrowUpRight,BarChart3,Clock3,Database,Download,FlaskConical,History,Lock,ShieldAlert,Target,TrendingDown,TrendingUp} from "lucide-react";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {fetchBinanceAcademyHistory} from "@/data/market/academy-binance-history";
import type {VenueResearchSeries} from "@/domain/education/market-history-normalization";
import {useH018Research,type H018Asset} from "@/data/research/use-h018-point-in-time";
import {serializeH018,type H018Horizon,type H018Observation} from "@/domain/research-h018-point-in-time";
import {H019CostedVetoPanel} from "@/components/research/h019-costed-veto-panel";
import "./h018-point-in-time.css";

type PriceSource="Hyperliquid"|"Binance USDⓈ-M";
const STATES=["WAIT","VETO","ENTER_LONG","ENTER_SHORT"] as const;
const formatTime=(value:number)=>new Date(value).toISOString().slice(0,16).replace("T"," ")+" UTC";
const label=(s:string)=>s.replaceAll("_"," ");
function Ticks({records,ru}:{records:H018Observation[];ru:boolean}){
  const shown=records.slice(-88),w=940,h=210;
  if(!shown.length)return <div className="h018-empty"><ShieldAlert size={20}/>{ru?"Нет допустимых наблюдений для временной диаграммы.":"No eligible records for a market-time chart."}</div>;
  const limit=Math.max(5,...shown.map(x=>Math.abs(x.realizedMarketReturnBps)));
  return <div className="h018-trace" role="img" aria-label={ru?"Реальное последующее часовое движение цены после записанного решения, bps":"Observed forward close-price change after each recorded decision in basis points"}>
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      {[.25,.5,.75].map(r=><line key={r} x1="0" x2={w} y1={h*r} y2={h*r} stroke="#ffffff16" strokeDasharray="3 7"/>)}
      <line x1="0" x2={w} y1={h/2} y2={h/2} stroke="#ffffff6a" strokeWidth="1.5"/>
      {shown.map((o,i)=>{
        const x=i*(w/shown.length),mw=Math.max(2,w/shown.length-4),v=o.realizedMarketReturnBps;
        const bar=Math.min(h/2-8,Math.abs(v)/limit*(h/2-8));
        return <rect key={o.slug+"-"+o.at} x={x+2} width={mw} y={v>=0?h/2-bar:h/2}
          height={Math.max(bar,1)} rx={2}
          fill={o.decision==="VETO"?"#fb8777":o.decision==="WAIT"?"#a8bfd1":"#a6d2b7"} opacity={.91}>
          <title>{formatTime(o.at)} · {o.decision} · {v.toFixed(2)} bps · {o.reason}</title>
        </rect>;
      })}
    </svg>
    <div className="h018-axis"><span>+{limit.toFixed(0)} bps</span><span>0</span><span>−{limit.toFixed(0)} bps</span></div>
    <div className="h018-chart-caption"><span>{formatTime(shown[0]!.at)}</span><span>{formatTime(shown.at(-1)!.at)}</span></div>
  </div>;
}
export function H018PointInTimePanel({ru}:{ru:boolean}){
  const [asset,setAsset]=useState<H018Asset>("BTC");
  const [source,setSource]=useState<PriceSource>("Hyperliquid");
  const [horizon,setHorizon]=useState<H018Horizon>(1);
  const [series,setSeries]=useState<VenueResearchSeries|null>(null);
  const [marketStatus,setMarketStatus]=useState<"IDLE"|"LOADING"|"LOADED"|"ERROR">("IDLE");
  const [marketError,setMarketError]=useState<string|null>(null);
  const currentRequest=useRef(0);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{currentRequest.current++;controller.current?.abort();},[]);
  const changeAsset=(a:H018Asset)=>{
    if(asset===a)return;currentRequest.current++;controller.current?.abort();
    setAsset(a);setSeries(null);setMarketStatus("IDLE");setMarketError(null);
  };
  const changeSource=(s:PriceSource)=>{
    if(source===s)return;currentRequest.current++;controller.current?.abort();
    setSource(s);setSeries(null);setMarketStatus("IDLE");setMarketError(null);
  };
  const load=async()=>{
    currentRequest.current++;const request=currentRequest.current;
    controller.current?.abort();const abort=new AbortController();controller.current=abort;
    setSeries(null);setMarketError(null);setMarketStatus("LOADING");
    try{
      const data=source==="Hyperliquid"?await fetchAcademyPublicHistory(asset):await fetchBinanceAcademyHistory(asset,abort.signal);
      if(abort.signal.aborted||request!==currentRequest.current)return;
      if(data.venue!==source||data.instrument!==asset||data.kind!=="venue")throw new Error("MARKET_PROVENANCE_MISMATCH");
      setSeries(data);setMarketStatus("LOADED");
    }catch(err){
      if(abort.signal.aborted||request!==currentRequest.current)return;
      setMarketStatus("ERROR");setMarketError(err instanceof Error?err.message:String(err));
    }
  };
  const {report,journalTransport,journalError}=useH018Research(asset,series,horizon);
  const ready=journalTransport==="LIVE"&&marketStatus==="LOADED"&&report!==null&&report.status!=="INVALID_SOURCE";
  const summaries=useMemo(()=>report?.summaries.filter(x=>x.count>0)??[],[report]);
  const fmt=(x:number)=>x.toLocaleString(ru?"ru-RU":"en-US");
  const exportReport=()=>{
    if(!ready||!report||typeof window==="undefined")return;
    const payload=serializeH018(report);
    const blob=new Blob([JSON.stringify(payload,null,2)+"\n"],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download=`veto-h018-${asset.toLowerCase()}-${horizon}h-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const range=report?.candleWindow;
  return <section className="veto-h018" id="h018" aria-labelledby="h018-title">
    <header className="h018-head">
      <div>
        <div className="veto-h016-kicker"><FlaskConical size={16}/> FINANCIAL FRONTIER / H018 · FIRST MARKET-TIME JOIN</div>
        <h2 id="h018-title">{ru?"А ЧТО ДЕЛАЛА":"WHAT DID THE"}<br/><em>{ru?"ЦЕНА ПОСЛЕ РЕШЕНИЯ?":"MARKET DO NEXT?"}</em></h2>
        <p>{ru?"Впервые связываем сохранённое решение VETO с фактическими публичными часовыми ценами. Выбираем строго фиксированный момент UTC и используем только информацию, опубликованную ДО него. Затем отдельно смотрим, что произошло с ценой позднее.":"For the first time, connect archived VETO decisions to observed hourly public prices. We choose a fixed UTC hour boundary, use only evidence published BEFORE that boundary, and separately measure what happened afterward."}</p>
      </div>
      <div className="h018-protocol-card"><Target size={23}/><b>NO FUTURE LEAKAGE</b><span>{ru?"Только уже опубликованные решения, завершённые свечи и фиксированные непересекающиеся UTC-интервалы.":"Previously published decisions, completed hourly bars and fixed non-overlapping UTC intervals only."}</span></div>
    </header>
    <div className="h018-experiment">
      <div className="h018-topline"><span>01 / SELECT PUBLIC MARKET</span><span><Lock size={12}/> NO API KEY · NO TRADE PERMISSIONS</span></div>
      <div className="h018-controls">
        <div><small>{ru?"АКТИВ":"INSTRUMENT"}</small><div className="h018-pill-list" role="group" aria-label="Research symbol">
          {(["BTC","ETH","SOL"] as H018Asset[]).map(a=><button type="button" key={a} aria-pressed={asset===a} className={asset===a?"chosen":""} onClick={()=>changeAsset(a)}>{a}</button>)}</div></div>
        <div><small>{ru?"БИРЖЕВОЙ ИСТОЧНИК":"VENUE / SOURCE"}</small><div className="h018-pill-list" role="group" aria-label="Public venue">
          {(["Hyperliquid","Binance USDⓈ-M"] as PriceSource[]).map(s=><button type="button" aria-pressed={source===s} key={s} className={source===s?"chosen":""} onClick={()=>changeSource(s)}>{s}</button>)}</div></div>
        <div><small>{ru?"ПЕРИОД ПОСЛЕ РЕШЕНИЯ":"FIXED FORWARD HORIZON"}</small><div className="h018-pill-list" role="group" aria-label="Forward observation horizon">
          {([1,4] as H018Horizon[]).map(h=><button type="button" aria-pressed={horizon===h} key={h} className={horizon===h?"chosen":""} onClick={()=>setHorizon(h)}>{h} H</button>)}</div></div>
      </div>
      <div className="h018-source-action">
        <div><strong>{ru?"Загрузить настоящие свечи биржи":"Load actual exchange trade candles"}</strong>
          <p>{ru?"По нажатию. Hyperliquid: до ~500 последних часовых свечей; Binance USDⓈ-M: 4320 часов. Если источник недоступен, подмена синтетикой запрещена.":"On demand. Hyperliquid: ~500 latest 1h bars; Binance USDⓈ-M: 4,320 hours. No silent synthetic data substitution when public APIs are unavailable."}</p></div>
        <button type="button" disabled={marketStatus==="LOADING"} onClick={load}><Database size={17}/>{marketStatus==="LOADING"?(ru?"Получение свечей...":"Loading candles..."):(ru?"Получить данные рынка":"Fetch market evidence")}<ArrowRight size={16}/></button>
      </div>
      <div className="h018-transport">
        <span><i className={journalTransport==="LIVE"?"good":""}/>{ru?"Журнал":"Decision journal"}: {journalTransport}</span>
        <span><i className={marketStatus==="LOADED"?"good":""}/>{ru?"Цены":"Market candles"}: {marketStatus}</span>
        <span>PUBLIC ONLY · 1H · PERPETUAL</span>
      </div>
      {marketError&&<div className="h018-alert"><ShieldAlert size={16}/>{marketError}</div>}
      {journalTransport==="DEGRADED"&&<div className="h018-alert"><ShieldAlert size={16}/>{journalError??"PUBLIC_DECISION_HISTORY_UNAVAILABLE"}</div>}
    </div>
    {ready&&report?<div className="h018-findings">
      <div className="h018-section-label"><BarChart3 size={15}/> 02 / OBSERVED FORWARD MARKET MOVEMENTS</div>
      <div className="h018-metrics">
        <Metric label={ru?"ЧАСОВЫЕ МОМЕНТЫ":"FIXED UTC ANCHORS"} number={fmt(report.totalAnchors)} note={ru?"Не число сделок":"Not a trade count"}/>
        <Metric label={ru?"СОВПАВШИЕ МОМЕНТЫ":"ELIGIBLE ANCHORS"} number={fmt(report.eligibleAnchors)} note={ru?"Есть свежее решение и будущая цена":"Fresh prior decision, later price"}/>
        <Metric label={ru?"УСТАРЕВШИЕ РЕШЕНИЯ":"STALE PUBLICATIONS"} number={fmt(report.excludedStale)} note={ru?"Старше 30 минут — исключены":"More than 30 minutes old, excluded"}/>
        <Metric label={ru?"КАЧЕСТВО ИССЛЕДОВАНИЯ":"EVIDENCE STATE"} number={report.status} note={ru?"Даже OBSERVED не означает доказанный alpha":"Even OBSERVED never means verified alpha"}/>
      </div>
      <div className="h018-provenance"><div><b>DATA / MARKET</b><span>{report.venue} · {asset} PERPETUAL · 1H CLOSE</span></div><div><b>MARKET WINDOW</b><span>{range?.start?.slice(0,16).replace("T"," ")} → {range?.end?.slice(0,16).replace("T"," ")} UTC</span></div><div><b>JOURNAL</b><span>{fmt(report.sampledEvents)} / 900 · {report.eventCapReached?"CAPPED":"BOUNDED"} · {fmt(report.invalidEvents)} REJECTED</span></div></div>
      <article className="h018-visual">
        <div className="h018-visual-top"><div><b>{ru?"Наблюдаемое движение после решения":"Observed price movement after decision"}</b><p>{ru?"Столбцы показывают движение рыночной цены от завершённого часового закрытия до следующего фиксированного горизонта. Цвет — состояние VETO на момент начала интервала.":"Each bar is the actual future close-to-close market move, colored by the prior published VETO state. This is NOT a strategy equity curve."}</p></div><span>{horizon}H · {ru?"РЫНОЧНЫЕ BPS":"MARKET BPS"}</span></div>
        <Ticks records={report.observations} ru={ru}/>
        <div className="h018-legend"><span><i className="is-veto"/>VETO</span><span><i className="is-wait"/>WAIT</span><span><i className="is-enter"/>ENTER</span></div>
      </article>
      <div className="h018-section-label"><TrendingUp size={15}/> 03 / DESCRIPTIVE CONDITIONAL COHORTS</div>
      {summaries.length?<div className="h018-cohorts">{STATES.filter(s=>summaries.some(r=>r.decision===s)).map(s=>{
        const row=summaries.find(r=>r.decision===s)!;
        return <article className="h018-cohort" key={s}>
          <div><small>{label(s)}</small><strong>{fmt(row.count)} <span>{ru?"интервалов":"intervals"}</span></strong></div>
          <div><small>{ru?"СРЕДНЕЕ СМЕЩЕНИЕ ЦЕНЫ":"MEAN MARKET MOVE"}</small><strong className={(row.meanBps??0)>=0?"positive":"negative"}>{row.meanBps===null?"—":`${row.meanBps>0?"+":""}${row.meanBps.toFixed(2)} bps`}</strong></div>
          <div><small>{ru?"МЕДИАННОЕ СМЕЩЕНИЕ":"MEDIAN MARKET MOVE"}</small><strong>{row.medianBps===null?"—":`${row.medianBps>0?"+":""}${row.medianBps.toFixed(2)} bps`}</strong></div>
          <div><small>{ru?"ПОЛОЖИТЕЛЬНЫЕ СВЕЧИ":"POSITIVE INTERVALS"}</small><strong>{row.positivePct===null?"—":row.positivePct.toFixed(1)+"%"}</strong></div>
        </article>;
      })}</div>:<div className="h018-empty">{ru?"В текущем временном окне нет допустимых наблюдений.":"No eligible forward observations in this bounded window."}</div>}
      <div className="h018-failgate"><ShieldAlert size={19}/><div><b>{ru?"Это ещё не проверка доходности VETO":"This does not measure VETO trading profit"}</b>
        <p>{ru?"Для корректного результата нужна заранее зафиксированная политика входа/выхода, реальные комиссии, спред, funding и независимая проверка. Положительный процент относится к изменению цены при условном Always Long — не к прибыли VETO. При менее чем 30 часовых наблюдениях и двух состояниях результат считается INSUFFICIENT.":"A tradable result requires a precommitted execution policy, spread, fees, funding and independent validation. Positive share is the market's hypothetical always-long direction, NOT a VETO win rate. Fewer than 30 observations and two observed states is INSUFFICIENT."}</p></div></div>
      <H019CostedVetoPanel report={report} ru={ru}/>
      <div className="h018-footer"><Link to="/academy/discovery"><FlaskConical size={16}/>{ru?"Методы научной проверки":"Discovery protocol"} <ArrowUpRight size={14}/></Link>
        <button type="button" onClick={exportReport}><Download size={16}/>{ru?"Экспортировать H018 JSON":"Export H018 research JSON"}</button></div>
    </div>:<div className="h018-preflight"><Clock3 size={28}/><strong>{ru?"Нужны два независимых источника фактов":"Two real evidence sources required"}</strong>
      <p>{ru?"Для этого эксперимента требуется доступный журнал VETO и отдельно загруженные настоящие свечи биржи. Пока оба источника не получены, мы не рисуем придуманные кривые доходности.":"We need a verified VETO decision journal and on-demand real venue candles. Until both are available, no invented returns or illustrative profit curves are drawn."}</p>
    </div>}
  </section>;
}
function Metric({label,number,note}:{label:string;number:string;note:string}){
  return <article className="h018-metric"><span>{label}</span><strong>{number}</strong><p>{note}</p></article>;
}
