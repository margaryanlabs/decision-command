import {useEffect,useState} from "react";
import {ArrowUpRight,RefreshCw} from "lucide-react";
import {Link} from "@tanstack/react-router";
import {chartsProductSite} from "@/lib/veto-charts-public-seo";
import {runEyeResearch,type EyeResearchRun} from "@/domain/eye-research-run";
import {buildEyeObservatoryBrief,type EyeGlobalDesk} from "@/domain/eye-global-research";
import type {EyeMarketReport} from "@/domain/eye-lite-market";
import "./veto-eye-world-brief.css";
import {VetoEyeMarketOverview} from "./veto-eye-market-overview";
import {VetoEyeDailyRelationship} from "./veto-eye-daily-relationship";
import {VetoEyeWorldEconomy} from "./veto-eye-world-economy";

const format=(value:number,ru:boolean,digits:number)=>value.toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:digits});
const date=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
export function VetoEyeWorldBrief({ru,desk,market,selectedMarket,onInspect,onRefresh}:{ru:boolean;desk:EyeGlobalDesk;market:EyeMarketReport;selectedMarket:string;onInspect:(id:string)=>void;onRefresh:()=>void}){
  const [data,setData]=useState<EyeResearchRun|null>(null);
  const [revision,setRevision]=useState(0);
  const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
  useEffect(()=>{
    const controller=new AbortController();
    setStatus("loading");setData(null);
    void runEyeResearch({country:"USA",pair:"EURUSD",ticker:"",year:new Date().getUTCFullYear()},controller.signal).then(result=>{
      if(!controller.signal.aborted){setData(result);setStatus("ready");}
    }).catch(()=>{if(!controller.signal.aborted)setStatus("error");});
    return ()=>controller.abort();
  },[revision]);
  const metrics=[
    {id:"MACRO",title:ru?"Рост ВВП США":"US GDP growth",digits:2,suffix:"%",fallback:"World Bank"},
    {id:"RATES",title:ru?"Доходность США · 10 лет":"US Treasury · 10Y",digits:2,suffix:"%",fallback:"US Treasury"},
    {id:"FX",title:"EUR/USD",digits:4,suffix:"",fallback:"ECB"}
  ] as const;
  const brief=buildEyeObservatoryBrief(desk);
  const events=brief.records;
  const [showAll,setShowAll]=useState(false);
  const tape=desk.marketIsFresh?market.markets.find(x=>x.symbol===selectedMarket&&x.priceObservedAt===market.observedAt&&Number.isFinite(x.markPx)&&x.markPx>0&&Number.isFinite(x.change24hPct)):undefined;
  const observed=metrics.filter(m=>data?.receipts.some(x=>x.id===m.id&&x.status==="OBSERVED"&&x.value!==null)).length;
  return <section id="eye-world-brief" className="vel-world-brief" aria-label={ru?"Мировая сводка":"World briefing"}>
    <header><div><small>VETO EYE / GLOBAL OBSERVATORY</small><h2>{ru?"Мировая сводка":"World briefing"}</h2><p>{ru?"Наблюдения, события и пробелы в доказательствах.":"Observations, events and evidence gaps."}</p></div>
      <button type="button" disabled={status==="loading"} onClick={()=>{setRevision(v=>v+1);onRefresh();}}><RefreshCw size={14} aria-hidden="true"/>{ru?"Обновить":"Refresh"}</button></header>
    <div className="vel-world-brief-metrics">
      {metrics.map(m=>{
        const receipt=data?.receipts.find(x=>x.id===m.id&&x.status==="OBSERVED");
        return <article key={m.id}><h3>{m.title}</h3><strong>{receipt?.value!=null?format(receipt.value,ru,m.digits)+m.suffix:"—"}</strong>
          <span>{receipt?.period??(status==="loading"?(ru?"Загрузка":"Loading"):(ru?"Нет данных":"Unavailable"))}</span>
          {receipt?.sourceUrl?<a href={receipt.sourceUrl} target="_blank" rel="noopener noreferrer">{receipt.source} <ArrowUpRight size={12} aria-hidden="true"/></a>:<small>{m.fallback}</small>}
        </article>;
      })}
      <article><h3>{selectedMarket} · {ru?"перпетуал":"perpetual"}</h3><strong>{tape?"$"+format(tape.markPx,ru,4):"—"}</strong>
        <span data-direction={tape?tape.change24hPct>0?"up":tape.change24hPct<0?"down":"unknown":"unknown"}>{tape?(tape.change24hPct>0?"+":"")+format(tape.change24hPct,ru,2)+"% · 24h":ru?"Нет свежей цены":"No recent price"}</span>
        <small>{tape?date(tape.priceObservedAt,ru)+" · ":""}Hyperliquid</small>
      </article>
    </div>
    <p className="vel-world-brief-status" role="status">{status==="loading"?(ru?"Загружаем официальные данные…":"Loading official observations…"):(ru?"Доступно официальных показателей: ":"Official indicators available: ")+observed+"/3"} · {ru?"Периоды наблюдений различаются.":"Observation periods differ."}</p>
    <div className="vel-observatory-integrity" aria-label={ru?"Качество источников":"Source integrity"}>
      <article><h3>{ru?"Информационные источники":"News sources"}</h3><strong>{desk.sourceIsFresh?(ru?"Свежий снимок":"Current snapshot"):(ru?"Нет свежего снимка":"No current snapshot")}</strong><small>{desk.sourceObservedAt?date(desk.sourceObservedAt,ru):"—"}</small></article>
      <article><h3>{ru?"Покрытие исследований":"Research coverage"}</h3><strong>{brief.coveredLenses}/{brief.totalLenses}</strong><small>{ru?"Направления с публикациями, не полное покрытие мира":"Lenses with publications, not full world coverage"}</small></article>
      <article><h3>{ru?"Рыночные наблюдения":"Market observations"}</h3><strong>{tape?(ru?"Котировка доступна":"Quote available"):(ru?"Нет свежей котировки":"No current quote")}</strong><small>{ru?"Выбранный перпетуал Hyperliquid":"Selected Hyperliquid perpetual"}</small></article>
      <article><h3>{ru?"Глобальный риск":"Global risk"}</h3><strong>{ru?"Не оценён":"Not assessed"}</strong><small>{ru?"Нет валидированной интегральной модели":"No validated aggregate model"}</small></article>
    </div>
    <div className="vel-observatory-split"><div className="vel-world-brief-events"><h3>{ru?"Лента наблюдений":"Observation timeline"}</h3>
      {events.length?(showAll?events:events.slice(0,3)).map(item=><article key={item.url}><div><small>{item.source} · {date(item.observedAt,ru)} · {item.clock==="PUBLISHER_PUBLISHED"?(ru?"Публикация":"Published"):item.clock==="INDEX_FIRST_SEEN"?(ru?"Обнаружено":"First indexed"):(ru?"Время источника":"Source time")}</small><button type="button" onClick={()=>onInspect(item.id)}>{item.title}</button></div><a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={(ru?"Источник: ":"Source: ")+item.source}><ArrowUpRight size={16} aria-hidden="true"/></a></article>):<p>{ru?"Свежие публикации пока недоступны.":"Recent publications are currently unavailable."}</p>}
      {events.length>3&&<button className="vel-brief-more" type="button" aria-expanded={showAll} onClick={()=>setShowAll(v=>!v)}>{showAll?(ru?"Свернуть":"Show less"):(ru?"Ещё публикации":"More publications")}</button>}
      <p className="vel-observatory-note">{ru?"Публикация не равна подтверждённому событию.":"A publication is not an independently verified event."} {brief.sampleCount>0?(ru?"В выборке: ":"In sample: ")+brief.publisherCount+(ru?" с временем издателя, ":" publisher-timed, ")+brief.indexedCount+(ru?" с временем индексации.":" index-timed."):""}</p>
    </div><aside className="vel-observatory-research"><h3>{ru?"Что проверить дальше":"Research priorities"}</h3><p>{ru?"Причинное влияние и сценарии пока не установлены.":"Causal impact and scenarios are not established."}</p>{brief.researchGaps.length>0?<><h4>{ru?"Пробелы текущей выборки":"Gaps in current sample"}</h4><ul>{brief.researchGaps.map(g=><li key={g.id}>{ru?g.titleRu:g.titleEn}</li>)}</ul></>:<p>{ru?"Есть публикации по всем направлениям; это не подтверждение всех фактов.":"All lenses have publications; this does not verify all claims."}</p>}<a href="#eye-research-tools">{ru?"Проверить рыночные связи":"Inspect market relationships"} <ArrowUpRight size={13} aria-hidden="true"/></a><a href="#eye-impact">{ru?"Исследовать влияние":"Investigate impact"} <ArrowUpRight size={13} aria-hidden="true"/></a></aside></div>
    <nav aria-label={ru?"Дальнейший анализ":"Further research"}><Link to="/markets">{ru?"Рынки":"Markets"} <ArrowUpRight size={13} aria-hidden="true"/></Link><a href="#eye-research-tools">{ru?"Исследования":"Research"} <ArrowUpRight size={13} aria-hidden="true"/></a><Link to="/treasury-rates">{ru?"Ставки":"Rates"} <ArrowUpRight size={13} aria-hidden="true"/></Link><Link to="/world-macro">{ru?"Макроэкономика":"World macro"} <ArrowUpRight size={13} aria-hidden="true"/></Link><a href="#eye-global">{chartsProductSite?(ru?"Глобальный поток":"Global stream"):(ru?"Карта мира":"World map")} <ArrowUpRight size={13} aria-hidden="true"/></a></nav>
  </section>;
}

/** Explicit research workspace, kept outside the first-screen briefing. */
export function VetoEyeResearchTools({ru}:{ru:boolean}){
  const [revision,setRevision]=useState(0);
  return <section id="eye-research-tools" className="vel-world-brief vel-world-research-tools" aria-label={ru?"Исследования мировых рынков":"Global market research"}>
    <header><div><h2>{ru?"Исследования мировых рынков":"Global market research"}</h2><p>{ru?"Сравнивайте экономические показатели, цены и связи между активами.":"Compare economies, prices and relationships between assets."}</p></div><button type="button" onClick={()=>setRevision(v=>v+1)}><RefreshCw size={14} aria-hidden="true"/>{ru?"Обновить цены":"Refresh prices"}</button></header>
    <VetoEyeMarketOverview ru={ru} revision={revision}/>
    <VetoEyeWorldEconomy ru={ru}/>
    <VetoEyeDailyRelationship ru={ru}/>
  </section>;
}
