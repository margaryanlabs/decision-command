import {useCallback,useEffect,useMemo,useState} from "react";
import {useEyeEvidenceClock} from "./use-eye-evidence-clock";
import type {AtlasConnectionFocus} from "@/domain/veto-atlas-connection-focus";
import {ArrowUpRight,Activity,Clock3,ExternalLink,GitBranch,Globe2,Info,Link2,ShieldCheck} from "lucide-react";
import type {EyeLiveContext} from "@/domain/eye-lite-context";
import type {EyeMarketLoadState,EyeMarketReport,EyeMarketSymbol} from "@/domain/eye-lite-market";
import {eyePrice,eyeUsdCompact} from "@/domain/eye-lite-market";
import {buildEyeMarketPulse,eyeHeadlineMentionsAsset} from "@/domain/eye-market-pulse";
import {verifyEyeAutopsySnapshot,type EyeAutopsySnapshot} from "@/domain/eye-market-autopsy";
import {VetoEyeEventResponse} from "./veto-eye-event-response";
import {VetoEyeRelationshipLab} from "./veto-eye-relationship-lab";
import {VetoEyeChallengeDesk} from "./veto-eye-challenge-desk";
import {VetoEyeImpactGraph} from "./veto-eye-impact-graph";
import {VetoEyeHistoricalAnalogs} from "./veto-eye-historical-analogs";
import {VetoEyeOfficialMacro} from "./veto-eye-official-macro";
import type {EyeEventStudy} from "@/domain/eye-event-reaction";
import type {EyeCrossMarketRelationship} from "@/domain/eye-cross-market-relationship";
import {chartLinkForMarketContext} from "@/domain/veto-charts-v74-market-links";
import {localizedPublicHref,chartsProductSite} from "@/lib/veto-charts-public-seo";
import {VetoAtlasSentinelEvidence} from "./veto-atlas-sentinel-evidence";
import {useOptionalI18n} from "@/lib/i18n";
import "./veto-eye-market-pulse.css";

const asUTC=(value:number,ru:boolean)=>new Date(value).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"
})+" UTC";
const signed=(n:number)=>(n>=0?"+":"")+n.toFixed(2)+"%";
export function VetoEyeMarketPulse({
  ru,selectedMarket,market,marketState,data,snapshotState,onInspect,connectionRequest
}:{
  ru:boolean;selectedMarket:EyeMarketSymbol;market:EyeMarketReport;
  marketState:EyeMarketLoadState;data:EyeLiveContext;
  snapshotState:"loading"|"ready"|"stale"|"error";
  onInspect:(id:string)=>void;
  connectionRequest?:{revision:number;focus:AtlasConnectionFocus|null}|null;
}){
  const locale=useOptionalI18n()?.locale??(ru?"ru":"en");
  const [autopsy,setAutopsy]=useState<EyeAutopsySnapshot|null>(null);
  const [studyEventId,setStudyEventId]=useState<string|null>(null);
  const [historyExploreRevision,setHistoryExploreRevision]=useState(0);
  const [macroExploreRevision,setMacroExploreRevision]=useState(0);
  const [observedStudies,setObservedStudies]=useState<Record<string,EyeEventStudy>>({});
  const [observedRelationships,setObservedRelationships]=useState<Record<string,EyeCrossMarketRelationship>>({});
  const onEventMeasured=useCallback((study:EyeEventStudy)=>{
    setObservedStudies(previous=>({...previous,[study.symbol+"|"+study.eventId]:study}));
  },[]);
  const onRelationshipMeasured=useCallback((relation:EyeCrossMarketRelationship)=>{
    setObservedRelationships(previous=>({...previous,[relation.base+"|"+relation.peer]:relation}));
  },[]);
  const exploreMacroFromGraph=useCallback(()=>{
    setMacroExploreRevision(revision=>revision+1);
    document.getElementById("eye-official-macro")?.scrollIntoView({behavior:"smooth",block:"start"});
  },[]);
  const exploreHistoricalFromGraph=useCallback(()=>{
    setHistoryExploreRevision(revision=>revision+1);
    document.getElementById("eye-historical-analogs")?.scrollIntoView({behavior:"smooth",block:"start"});
  },[]);
  const investigateGraphEvent=useCallback((eventId:string)=>{
    setStudyEventId(eventId);
    document.getElementById("eye-pulse-sources")?.scrollIntoView({behavior:"smooth",block:"center"});
  },[]);
  useEffect(()=>{
    let active=true;
    let controller:AbortController|null=null;
    setAutopsy(null);
    const load=async()=>{
      controller?.abort();
      const request=new AbortController();
      controller=request;
      try{
        const response=await fetch("/api/eye-market-autopsy?symbol="+encodeURIComponent(selectedMarket),{
          cache:"no-store",signal:AbortSignal.any([request.signal,AbortSignal.timeout(8500)])
        });
        if(!response.ok)throw Error("AUTOPSY_UNAVAILABLE");
        const raw:unknown=await response.json();
        const result=verifyEyeAutopsySnapshot(raw,selectedMarket,Date.now());
        if(active&&!request.signal.aborted)
          setAutopsy(result&&result.status!=="UNAVAILABLE"?result:null);
      }catch{
        if(active&&!request.signal.aborted)setAutopsy(null);
      }
    };
    void load();
    const timer=window.setInterval(()=>{
      if(document.visibilityState==="visible")void load();
    },120000);
    return()=>{active=false;controller?.abort();window.clearInterval(timer);};
  },[selectedMarket]);

  const evidenceNow=useEyeEvidenceClock();
  const pulse=useMemo(()=>buildEyeMarketPulse(
    market,marketState,data,snapshotState,selectedMarket,evidenceNow
  ),[market,marketState,data,snapshotState,selectedMarket,evidenceNow]);
  const current=pulse.snapshot;
  const studyFromPulse=pulse.evidence.find(item=>item.id===studyEventId);
  const sourceFromGlobal=pulse.newsAsOf!==null
    ?data.news.find(item=>item.id===studyEventId):undefined;
  const activeStudyEvent=studyFromPulse??(sourceFromGlobal?{
    ...sourceFromGlobal,
    timestampBasis:sourceFromGlobal.timestampBasis??"UNSPECIFIED",
    relation:eyeHeadlineMentionsAsset(sourceFromGlobal.title,selectedMarket)
      ?"EXPLICIT_ASSET_MENTION" as const:"BROAD_MARKET_CONTEXT" as const
  }:null);
  const observed=pulse.status==="OBSERVED"||pulse.status==="PARTIAL";
  const chart=observed?chartLinkForMarketContext(selectedMarket,"1h","changes"):null;
  const statusLabel=pulse.status==="OBSERVED"?(ru?"Наблюдение":"Observed"):
    pulse.status==="PARTIAL"?(ru?"Частичные данные":"Partial data"):
    pulse.status==="CACHED"?(ru?"Кэш · источник недоступен":"Cached · upstream offline"):
    pulse.status==="STALE"?(ru?"Устаревшие данные":"Stale data"):
    ru?"Рыночные данные недоступны":"Market data unavailable";
  return <section id="eye-pulse" className="vel-pulse-root"
    aria-label={ru?"VETO — аналитика движения рынка":"VETO market movement intelligence"}>
    <header className="vel-pulse-header">
      <div className="vel-pulse-heading">
        <span className="vel-pulse-kicker"><Activity size={14} aria-hidden="true"/> {ru?"VETO / ДВИЖЕНИЕ РЫНКА":"VETO / MARKET PULSE"}</span>
        <h2>{ru?"Почему движется рынок?":"Why is the market moving?"}</h2>
        <p>{ru?"Рыночные наблюдения, источники и проверяемые гипотезы — без выдуманных причин.":"Observed markets, source evidence and testable hypotheses — never invented causes."}</p>
      </div>
      <span className="vel-pulse-state" data-status={pulse.status}><ShieldCheck size={14} aria-hidden="true"/>{statusLabel}</span>
    </header>
    <div className="vel-pulse-grid">
      <article className="vel-pulse-primary" aria-label={ru?"Состояние актива":"Asset state"}>
        <div className="vel-pulse-eyebrow"><Globe2 size={14} aria-hidden="true"/>
          {ru?"НАБЛЮДАЕМЫЙ АКТИВ":"SELECTED MARKET"}
          <span>HYPERLIQUID / PERPETUAL</span>
        </div>
        <div className="vel-pulse-quote">
          <div><h3>{selectedMarket}</h3><span>{ru?"Маркировочная цена":"Mark price"}</span></div>
          <div className="vel-pulse-price">
            <strong>{current?"$"+eyePrice(current.markPx,ru):"—"}</strong>
            <span data-direction={current?(current.change24hPct>=0?"up":"down"):"unknown"}>
              {current?signed(current.change24hPct):"—"}
              <small> / 24H</small>
            </span>
          </div>
        </div>
        <div className="vel-pulse-facts">
          <div><span>{ru?"Объём за 24 ч":"24h volume"}</span><strong>{current?eyeUsdCompact(current.volume24hUsd,ru):"—"}</strong></div>
          <div><span>{ru?"Открытый интерес":"Open Interest"}</span><strong>{current?eyeUsdCompact(current.openInterestUsd,ru):"—"}</strong></div>
          <div><span>{ru?"Ставка финансирования":"Funding"}</span><strong>{current?(current.fundingRate*100).toFixed(4)+"%":"—"}</strong></div>
          <div><span>{ru?"Реализ. волатильность 24 ч":"24h realized vol."}</span><strong>{current?.realizedVol24hPct!=null?current.realizedVol24hPct.toFixed(2)+"%":"—"}</strong></div>
        </div>
        <div className="vel-pulse-autopsy" aria-label={ru?"Измеренные движения закрытых свечей":"Measured closed-candle movements"}>
          <div className="vel-pulse-autopsy-top">
            <strong><Activity size={13} aria-hidden="true"/>{ru?"Движение по закрытым свечам":"Closed-candle movement"}</strong>
            <span>{autopsy?.lastClosedCandleAt?asUTC(autopsy.lastClosedCandleAt,ru):ru?"Нет данных":"Unavailable"}</span>
          </div>
          <div className="vel-pulse-autopsy-windows">
            {(["1h","4h","24h"] as const).map(h=>{
              const item=autopsy?.windows[h];
              const value=item?.status==="OBSERVED"&&typeof item.changePct==="number"
                ?item.changePct:null;
              return <div key={h}>
                <span>{h.toUpperCase()}</span>
                <strong data-direction={value!==null?(value>=0?"up":"down"):"unknown"}>
                  {value!==null?signed(value):"—"}
                </strong>
              </div>;
            })}
          </div>
          {autopsy?.range24h?<span className="vel-pulse-range">
            {ru?"Диапазон закрытых свечей 24 ч":"24h closed-bar range"} ·
            {" $"+eyePrice(autopsy.range24h.low,ru)+" — $"+eyePrice(autopsy.range24h.high,ru)}
          </span>:null}
          {autopsy?.windows["4h"].status==="OBSERVED"&&
            autopsy.windows["24h"].status==="OBSERVED"&&
            autopsy.windows["4h"].changePct!==null&&autopsy.windows["24h"].changePct!==null&&
            Math.abs(autopsy.windows["4h"].changePct!)>=0.25&&
            Math.abs(autopsy.windows["24h"].changePct!)>=0.25&&
            Math.sign(autopsy.windows["4h"].changePct!)!==Math.sign(autopsy.windows["24h"].changePct!)
            ?<span className="vel-pulse-horizon-note">
              {ru?"Горизонты расходятся: 4H и 24H движутся в разные стороны. Это не прогноз разворота.":"Timeframes diverge: 4H and 24H have opposite directions. This is not a reversal forecast."}
            </span>:null}
          <small>{ru?"Hyperliquid perpetual · последовательные закрытые свечи 1 ч · без прогнозов":"Hyperliquid perpetual · consecutive closed 1h candles · no forecast"}</small>
        </div>
        <div className="vel-pulse-provenance"><Clock3 size={13} aria-hidden="true"/>
          {pulse.asOf?asUTC(pulse.asOf,ru):ru?"Нет свежего снимка":"No recent snapshot"}
          <span>· {ru?"Показатели не являются торговым сигналом":"Observations, not trading signals"}</span>
        </div>
        <div className="vel-pulse-interpretation">
          <Info size={16} aria-hidden="true"/>
          <p>{current
            ?(ru?"Изменение за 24 часа наблюдается на Hyperliquid. Оно само по себе не устанавливает причину движения или направление следующей сделки.":"The 24-hour move is observed on Hyperliquid. It does not establish the cause of the move or the next trade direction.")
            :(ru?"Нет проверенного свежего снимка выбранного контракта. Цена и риск не подставляются.":"No verified recent snapshot for this contract. No price or risk figures are substituted.")}</p>
        </div>
        {chart&&<a className="vel-pulse-charts-link" href={localizedPublicHref(chart,locale)}>
          {ru?"Исследовать в VETO Charts":"Investigate in VETO Charts"}<ArrowUpRight size={15} aria-hidden="true"/>
        </a>}
      </article>
      <article id="eye-pulse-sources" className="vel-pulse-sources" aria-label={ru?"События с источниками":"Sourced events"}>
        <div className="vel-pulse-section-title">
          <span><Link2 size={15} aria-hidden="true"/>{ru?"События для проверки":"Events to investigate"}</span>
          <small>{pulse.newsAsOf?asUTC(pulse.newsAsOf,ru):ru?"Лента недоступна":"Feed unavailable"}</small>
        </div>
        <p className="vel-pulse-hint">{pulse.directCount>0
          ?(ru?"Есть прямые упоминания выбранного актива. Влияние на цену не доказано.":"Direct mentions found; price impact is not established.")
          :(ru?"Прямых упоминаний в доступной выборке нет. Общие события не являются объяснением цены.":"No direct asset mentions in the available sample. Broader events do not explain price action.")}</p>
        <div className="vel-pulse-source-list">
          {pulse.evidence.slice(0,4).map(item=><div className="vel-pulse-source" key={item.id}>
            <div className="vel-pulse-source-top">
              <span data-relation={item.relation}>{item.relation==="EXPLICIT_ASSET_MENTION"
                ?(ru?"УПОМИНАНИЕ АКТИВА":"ASSET MENTION")
                :(ru?"ШИРОКИЙ КОНТЕКСТ":"BROAD CONTEXT")}</span>
              <time dateTime={new Date(item.publishedAt).toISOString()}>{asUTC(item.publishedAt,ru)}</time>
            </div>
            <button type="button" onClick={()=>onInspect(item.id)}>{item.title}<ArrowUpRight size={13} aria-hidden="true"/></button>
            <div className="vel-pulse-source-bottom"><span>{item.source}</span>
              <span className="vel-pulse-time-basis">{item.timestampBasis==="PUBLISHER_PUBLISHED"
                ?(ru?"Время издателя":"Publisher time"):
                item.timestampBasis==="INDEX_FIRST_SEEN"
                  ?(ru?"Первая индексация":"First indexed"):
                  (ru?"Тип времени неизвестен":"Time basis unknown")}</span>
              {current?<button type="button" className="vel-pulse-measure"
                aria-pressed={studyEventId===item.id}
                onClick={()=>setStudyEventId(previous=>previous===item.id?null:item.id)}>
                {studyEventId===item.id?(ru?"Закрыть":"Close"):(ru?"Измерить реакцию":"Measure reaction")}
              </button>:null}
              <a href={item.url} target="_blank" rel="noopener noreferrer"
                aria-label={(ru?"Источник: ":"Original source: ")+item.source}>
                {ru?"Источник":"Source"} <ExternalLink size={12} aria-hidden="true"/></a>
            </div>
          </div>)}
          {!pulse.evidence.length?<p className="vel-pulse-empty" role="status">
            {ru?"Подтверждённых свежих публикаций для выбранного контекста нет. Не создаём вымышленные причины.":"No current source-backed publications for this context. No fabricated drivers."}
          </p>:null}
        </div>
        {activeStudyEvent&&current?<VetoEyeEventResponse key={activeStudyEvent.id+"-"+selectedMarket}
          event={activeStudyEvent} symbol={selectedMarket} ru={ru}
          onClose={()=>setStudyEventId(null)} onMeasured={onEventMeasured}/>:null}
      </article>
    </div>
    <div className="vel-pulse-research">
      <article className="vel-pulse-paths">
        <h3><GitBranch size={16} aria-hidden="true"/>{ru?"Возможные каналы влияния":"Potential impact pathways"}</h3>
        <p>{ru?"Исследовательские гипотезы по темам публикаций, не доказанная причинность.":"Research paths derived from headline topics, not established causal effects."}</p>
        <div className="vel-pulse-path-list">
          {pulse.paths.map(path=><details key={path.topic}>
            <summary><span>{path.topic}</span><small>{path.sourceIds.length} {ru?"источн.":"sources"}</small></summary>
            <div className="vel-pulse-steps">{(ru?path.stepsRu:path.stepsEn).map((step,i)=>
              <span key={step}><b>{i+1}</b>{step}</span>)}</div>
            <small>{ru?"Верификация: сопоставить временные метки, ожидания и фактические цены.":"Verify publication timing, expectations and observed market response."}</small>
          </details>)}
          {!pulse.paths.length?<p className="vel-pulse-empty">{ru?"Недостаточно контекста для построения проверяемых путей.":"Insufficient source context for research pathways."}</p>:null}
        </div>
      </article>
      <article className="vel-pulse-peers">
        <h3><Activity size={16} aria-hidden="true"/>{ru?"Соседние рынки":"Cross-market observation"}</h3>
        <p>{ru?"Синхронные снимки 24-часового изменения на одной площадке; не корреляция и не причинный граф.":"Same-venue 24h observations; not a correlation estimate or causal graph."}</p>
        <div className="vel-pulse-peer-list">
          {pulse.peers.map(peer=><div key={peer.symbol}>
            <span>{peer.symbol}</span><strong data-direction={peer.change24hPct>=0?"up":"down"}>{signed(peer.change24hPct)}</strong>
          </div>)}
          {!pulse.peers.length?<p className="vel-pulse-empty">{ru?"Недостаточно свежих рыночных данных для сравнения.":"Insufficient fresh market observations for comparison."}</p>:null}
        </div>
        {pulse.divergentPeers.length>0?<p className="vel-pulse-divergence">
          {ru?"Разные направления изменения за 24 ч: ":"Opposite 24h move direction: "}
          <strong>{pulse.divergentPeers.join(", ")}</strong>.
          {ru?" Требуется отдельная проверка связи.":" Relationship requires separate testing."}
        </p>:null}
      </article>
    </div>
    <div id="atlas-relationship-lab"><VetoEyeRelationshipLab ru={ru} base={selectedMarket} onMeasured={onRelationshipMeasured}
      peers={current?market.markets.filter(item=>item.symbol!==selectedMarket&&
        Number.isSafeInteger(item.priceObservedAt)&&item.priceObservedAt>0&&
        Math.abs(item.priceObservedAt-market.observedAt)<=180000).map(item=>({
        symbol:item.symbol,change24hPct:item.change24hPct,
        priceObservedAt:item.priceObservedAt})):[]} available={Boolean(current)}/></div>
    {chartsProductSite&&<VetoAtlasSentinelEvidence ru={ru} base={selectedMarket} relations={Object.values(observedRelationships)} now={evidenceNow}/>}
    <VetoEyeChallengeDesk ru={ru} pulse={pulse} autopsy={autopsy}/>
    <VetoEyeOfficialMacro ru={ru} exploreRevision={macroExploreRevision}/>
    <VetoEyeHistoricalAnalogs ru={ru} symbol={selectedMarket} available={Boolean(current)}
      exploreRevision={historyExploreRevision}/>
    <VetoEyeImpactGraph key={connectionRequest?.revision??0} initialFocus={connectionRequest?.focus??null} initialOpen={!!connectionRequest} ru={ru} pulse={pulse}
      marketSymbols={market.markets.map(item=>item.symbol)}
      studies={Object.values(observedStudies)}
      relations={Object.values(observedRelationships)}
      headlines={data.news}
      onInvestigate={investigateGraphEvent} onExploreHistory={exploreHistoricalFromGraph}
      onExploreMacro={exploreMacroFromGraph}/>
    <footer className="vel-pulse-footer">
      <ShieldCheck size={14} aria-hidden="true"/>
      {ru?"Факты отделены от гипотез. В этом модуле нет прогноза LONG/SHORT, причинного вывода или разрешения HELIX на сделку.":"Facts are separate from hypotheses. This module does not issue LONG/SHORT forecasts, causal verdicts, or HELIX execution approval."}
    </footer>
  </section>;
}
