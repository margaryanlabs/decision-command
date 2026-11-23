/**
 * HELIX Private V242 / Observed Market Terminal.
 * Read-only venue-specific OHLCV from the existing Charts market adapters.
 * Does not touch API keys, connected account balances, exchange orders,
 * HELIX execution authority, paid access, or paper simulations.
 * Closed candles / AutoCharts research are NOT autonomous HELIX signals.
 */
import {useEffect,useMemo,useState} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowUpRight,Clock3,RefreshCw,ShieldCheck} from "lucide-react";
import {fetchCandles,fetchChartMarkets,type Candle,type ChartMarketCatalog} from "@/data/market/market-intelligence";
import {analyzeAutoChart,type AutoChartInterval} from "@/domain/auto-chart-analysis";

import {buildChartSourceReceipt,chartReceiptUtc,nextChartCandlePollDelay} from "@/domain/chart-source-receipt";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {filterHelixChartMarkets,helixChartSource,type HelixChartClass} from "@/domain/veto-helix-chart-source-v242";
import "./veto-helix-live-terminal-v242.css";

type Status="loading"|"ready"|"failed";
type Snapshot={key:string;rows:Candle[];fetchedAt:number;status:Status};
const TIMEFRAMES:readonly AutoChartInterval[]=["5m","15m","1h","4h","1d"];
const safePrice=(value:number|null|undefined)=>
  value!=null&&Number.isFinite(value)&&value>0?formatVetoPrice(value):"—";
const readableTime=(value:number,ru:boolean)=>new Date(value).toLocaleString(
  ru?"ru-RU":"en-GB",{timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"}
)+" UTC";


function CandleFigure({rows,ru}: {rows:readonly Candle[];ru:boolean}) {
  const [selected,setSelected]=useState<number|null>(null);
  const series=rows.slice(-56);
  const low=Math.min(...series.map(x=>x.low));
  const high=Math.max(...series.map(x=>x.high));
  const spread=Math.max(high-low,high*.0001,Number.EPSILON);
  const floor=low-spread*.08,ceiling=high+spread*.08;
  const top=24,bottom=273,left=28,right=934;
  const toY=(price:number)=>bottom-(price-floor)/(ceiling-floor)*(bottom-top);
  const step=(right-left)/Math.max(1,series.length);
  const maxVolume=Math.max(1,...series.map(x=>x.volume));
  const chosen=series[selected??series.length-1]??null;
  if(!series.length||!Number.isFinite(low)||!Number.isFinite(high)||low<=0)
    return <p role="status">{ru?"Нет проверенных свечей для графика.":"No verified candles available for charting."}</p>;
  return <div className="vhx-live-chart">
    <svg viewBox="0 0 960 362" preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={ru?"Биржевые свечи по закрытым интервалам, отображены только полученные данные":"Observed exchange candlesticks from closed bars; no simulated data"}
      onMouseLeave={()=>setSelected(null)}>
      {[0,.25,.5,.75,1].map(fr=>{
        const y=top+fr*(bottom-top);
        const price=ceiling-fr*(ceiling-floor);
        return <g key={fr}><line x1={left} x2={right} y1={y} y2={y} stroke="#2E2E33" strokeWidth=".7"/>
          <text x={right+6} y={y+4} fill="#919198" fontSize="10">{safePrice(price)}</text></g>;
      })}
      <line x1={left} x2={right} y1="282" y2="282" stroke="#36363C" strokeWidth=".8"/>
      {series.map((bar,i)=>{
        const x=left+step*(i+.5),w=Math.max(2,Math.min(12,step*.6));
        const up=bar.close>=bar.open;
        const color=up?"#64A994":"#B87580";
        const yOpen=toY(bar.open),yClose=toY(bar.close);
        const bodyY=Math.min(yOpen,yClose);
        return <g key={bar.openTime} onMouseEnter={()=>setSelected(i)}
          opacity={selected===null||selected===i?1:.67}>
          <line x1={x} x2={x} y1={toY(bar.high)} y2={toY(bar.low)} stroke={color} strokeWidth="1.6"/>
          <rect x={x-w/2} y={bodyY} width={w} height={Math.max(1.7,Math.abs(yOpen-yClose))}
            fill={up?color:"none"} stroke={color} strokeWidth="1.5" rx=".7"/>
          <rect x={x-w/2} y={322-35*(bar.volume/maxVolume)}
            width={w} height={Math.max(.6,35*bar.volume/maxVolume)} fill={color} opacity=".5"/>
          <rect x={x-step/2} y="18" width={step} height="310" fill="transparent"/>
        </g>;
      })}
      {[0,Math.floor((series.length-1)/2),series.length-1].map(i=>{
        const bar=series[i];
        return bar?<text key={bar.openTime} x={left+step*(i+.5)} y="349"
          fontSize="10" textAnchor={i===0?"start":i===series.length-1?"end":"middle"} fill="#909098">
          {new Date(bar.openTime).toLocaleDateString("en-GB",{timeZone:"UTC",day:"2-digit",month:"short"})}
        </text>:null;
      })}
      <text x={left} y="312" fill="#88888F" fontSize="9" letterSpacing="1.4">VOLUME</text>
    </svg>
    {chosen&&<div className="vhx-live-chart-ohlc" aria-live="off">
      <span>{readableTime(chosen.closeTime,ru)}</span>
      <span>O {safePrice(chosen.open)}</span>
      <span>H {safePrice(chosen.high)}</span>
      <span>L {safePrice(chosen.low)}</span>
      <span>C {safePrice(chosen.close)}</span>
      <span>VOL {new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(chosen.volume)}</span>
    </div>}
  </div>;
}

export function VetoHelixLiveTerminal({ru}:{ru:boolean}) {
  const [catalog,setCatalog]=useState<ChartMarketCatalog|null>(null);
  const [catalogStatus,setCatalogStatus]=useState<Status>("loading");
  const [catalogRevision,setCatalogRevision]=useState(0);
  const [venue,setVenue]=useState<"all"|"Hyperliquid"|"Binance">("all");
  const [kind,setKind]=useState<"all"|"spot"|"perp">("all");
  const [assetClass,setAssetClass]=useState<HelixChartClass>("all");
  const [filter,setFilter]=useState("");
  const [selectedCoin,setSelectedCoin]=useState<string|null>(null);
  const [interval,setIntervalValue]=useState<AutoChartInterval>("15m");
  const [refresh,setRefresh]=useState(0);
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [clock,setClock]=useState(()=>Date.now());

  useEffect(()=>{
    const controller=new AbortController();
    setCatalogStatus("loading");
    setCatalog(null);
    void fetchChartMarkets(controller.signal,{includeBinance:true}).then(result=>{
      if(controller.signal.aborted)return;
      setCatalog(result);setCatalogStatus("ready");
    }).catch(()=>{
      if(!controller.signal.aborted)setCatalogStatus("failed");
    });
    return ()=>controller.abort();
  },[catalogRevision]);

  useEffect(()=>{
    const tick=()=>setClock(Date.now());
    const ticker=window.setInterval(tick,5_000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{window.clearInterval(ticker);document.removeEventListener("visibilitychange",tick);};
  },[]);

  const choices=useMemo(()=>filterHelixChartMarkets(catalog?.markets??[],{
    venue,kind,assetClass,query:filter,
  }),[catalog,venue,kind,assetClass,filter]);
  // Only source-discovered instruments can be selected; never infer a ticker.
  const market=choices.find(m=>m.coin===selectedCoin)??choices[0]??null;
  const marketKey=market?market.coin+":"+interval:null;
  useEffect(()=>{
    if(!marketKey||!market)return;
    let cancelled=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let running:AbortController|null=null;
    setSnapshot(null);
    async function poll(){
      if(cancelled||running)return;
      if(document.hidden||!navigator.onLine){
        timer=window.setTimeout(()=>void poll(),15_000);
        return;
      }
      const controller=new AbortController();
      running=controller;
      const timeout=window.setTimeout(()=>controller.abort(),12_000);
      let failed=false;
      let lastClose:number|null=null;
      try{
        const rows=await fetchCandles(market!.coin,interval,120,controller.signal);
        if(cancelled)return;
        if(controller.signal.aborted)throw Error("MARKET_REQUEST_TIMEOUT");
        const now=Date.now();
        const analysis=analyzeAutoChart(rows,interval,now);
        lastClose=analysis.lastCloseTime;
        setSnapshot({key:marketKey!,rows,fetchedAt:now,status:"ready"});
      }catch{
        failed=true;
        if(!cancelled)setSnapshot(previous=>
          previous?.key===marketKey?{...previous,status:"failed"}:
          {key:marketKey!,rows:[],fetchedAt:0,status:"failed"});
      }finally{
        window.clearTimeout(timeout);
        running=null;
        if(!cancelled)timer=window.setTimeout(()=>void poll(),
          nextChartCandlePollDelay(interval,Date.now(),lastClose,failed));
      }
    }
    void poll();
    const onVisibility=()=>{
      if(!document.hidden&&navigator.onLine&&!running){
        window.clearTimeout(timer);
        void poll();
      }
    };
    document.addEventListener("visibilitychange",onVisibility);
    window.addEventListener("online",onVisibility);
    return ()=>{
      cancelled=true;
      window.clearTimeout(timer);
      running?.abort();
      document.removeEventListener("visibilitychange",onVisibility);
      window.removeEventListener("online",onVisibility);
    };
  },[marketKey,interval,refresh]);

  const observed=snapshot?.key===marketKey?snapshot:null;
  const analysis=useMemo(()=>
    observed?analyzeAutoChart(observed.rows,interval,clock):null,
    [observed,interval,clock]);
  const receipt=analysis&&observed&&market?
    buildChartSourceReceipt({
      status:analysis.status,replaying:false,
      loading:observed.status==="loading",
      failed:observed.status==="failed",
      fetchedAt:observed.fetchedAt,lastCloseTime:analysis.lastCloseTime,
      interval,now:clock,provider:helixChartSource(market)??"Unverified source",
    }):null;
  const ready=receipt?.state==="ready";
  const visibleChoices=choices.slice(0,120);
  const shownChoices=market&&!visibleChoices.some(m=>m.coin===market.coin)
    ? [market,...visibleChoices]:visibleChoices;

  return <section className="vhx-live-terminal" data-helix-live-terminal
    data-market-receipt={receipt?.state??"loading"} aria-labelledby="vhx-live-terminal-title">
    <header className="vhx-live-terminal-head">
      <div>
        <span className="vhx-eyebrow">HELIX / MARKET TERMINAL</span>
        <h3 id="vhx-live-terminal-title">{ru?"Рынок и торговый контекст":"Market & trading context"}</h3>
        <p>{ru
          ?"Реальные закрытые свечи биржевых источников. Решения и реальные ордера HELIX отображаются отдельно по вашему счёту."
          :"Real exchange-sourced closed candles. HELIX decisions and actual orders are tracked separately per account."}</p>
      </div>
      <button type="button" className="vhx-live-refresh" onClick={()=>{
        if(catalogStatus==="failed")setCatalogRevision(n=>n+1);
        else setRefresh(n=>n+1);
      }} aria-label={ru?"Обновить рыночные данные":"Refresh market observation"}>
        <RefreshCw size={15} aria-hidden="true"/>{ru?"Обновить":"Refresh"}
      </button>
    </header>
    <div className="vhx-live-selector">
      <label>{ru?"Источник":"Venue"}
        <select value={venue} onChange={e=>{setVenue(e.target.value as typeof venue);setSelectedCoin(null);}}>
          <option value="all">{ru?"Все проверенные":"All discovered"}</option>
          <option value="Hyperliquid">Hyperliquid</option>
          <option value="Binance">Binance</option>
        </select>
      </label>
      <label>{ru?"Рынок":"Market"}
        <select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setSelectedCoin(null);}}>
          <option value="all">{ru?"Spot + Perpetual":"Spot + Perpetual"}</option>
          <option value="spot">Spot</option>
          <option value="perp">Perpetual</option>
        </select>
      </label>
      <label>{ru?"Класс актива":"Asset class"}
        <select value={assetClass} onChange={e=>{
          setAssetClass(e.target.value as HelixChartClass);setSelectedCoin(null);
        }}>
          <option value="all">{ru?"Все категории":"All classes"}</option>
          <option value="crypto">{ru?"Крипторынок":"Crypto"}</option>
          <option value="equity">{ru?"Привязанные к акциям":"Equity-linked"}</option>
          <option value="index">{ru?"Привязанные к индексам":"Index-linked"}</option>
          <option value="commodity">{ru?"Привязанные к товарам":"Commodity-linked"}</option>
          <option value="hip3">HIP-3</option>
        </select>
      </label>
      <label>{ru?"Поиск инструмента":"Find instrument"}
        <input value={filter} onChange={e=>{setFilter(e.target.value.slice(0,50));setSelectedCoin(null);}}
          maxLength={50} placeholder={ru?"Тикер или актив":"Ticker or asset"}/>
      </label>
      <label>{ru?"Инструмент":"Instrument"}
        <select value={market?.coin??""} onChange={e=>setSelectedCoin(e.target.value)}
          disabled={!shownChoices.length||catalogStatus!=="ready"}>
          {!shownChoices.length && <option value="">{ru?"Нет доступного инструмента":"No confirmed instrument"}</option>}
          {shownChoices.map(m=><option value={m.coin} key={m.coin}>
            {m.base}/{m.quote} · {m.venue} {m.kind==="spot"?"Spot":m.dex?"HIP-3":"Perp"}
          </option>)}
        </select>
      </label>
      <div className="vhx-live-tf" role="group" aria-label={ru?"Интервал свечей":"Candle timeframe"}>
        {TIMEFRAMES.map(tf=><button type="button" key={tf} aria-pressed={tf===interval}
          onClick={()=>setIntervalValue(tf)}>{tf}</button>)}
      </div>
    </div>
    {catalogStatus==="loading"&&<p role="status" className="vhx-live-alert">
      {ru?"Получаем каталог действующих инструментов…":"Discovering exchange-listed instruments…"}</p>}
    {catalogStatus==="failed"&&<p role="alert" className="vhx-live-alert">
      {ru?"Каталог бирж сейчас недоступен. Обновите запрос; подмена источника не выполняется."
        :"Exchange listing unavailable. Retry; no substitute venue or prices will be used."}</p>}
    {catalogStatus==="ready"&&!market&&<p role="status" className="vhx-live-alert">
      {ru?"Не найдено инструментов. Измените фильтры.":"No instruments match. Change the filters."}</p>}
    {market&&<>
      <div className="vhx-live-source">
        <div>
          <span className="vhx-live-source-label">{market.base}/{market.quote} · {market.venue} · {market.kind==="spot"?"Spot":"Perpetual"}</span>
          <strong>{ready?safePrice(analysis?.latestPrice):"—"} <small>{market.quote}</small></strong>
          <small>{ru?"Последнее закрытие, не поток котировок":"Last closed candle, not a streaming quote"}</small>
          {market.dex&&<small>{ru?"HIP-3 · биржевой дериватив, не базовая акция или товар":"HIP-3 · listed derivative, not the underlying stock or commodity"}</small>}
        </div>
        <div className="vhx-live-source-status">
          <span data-verified={ready?"true":"false"}>
            <Clock3 size={13} aria-hidden="true"/>
            {receipt?.state==="ready"?(ru?"Свечи обновлены":"Closed bars current"):
              receipt?.state==="error"?(ru?"Источник недоступен":"Source unavailable"):
              receipt?.state==="stale"?(ru?"Данные устарели":"Data stale"):
              receipt?.state==="insufficient"?(ru?"Недостаточно данных":"Insufficient observations"):
              (ru?"Загрузка рынка":"Loading market")}
          </span>
          <small>{helixChartSource(market)}</small>
          {receipt?.lastCloseTime && <small>{ru?"Закрытие":"Bar closed"} · {chartReceiptUtc(receipt.lastCloseTime)}</small>}
        </div>
      </div>
      {analysis?.rows.length ? <CandleFigure key={marketKey} rows={analysis.rows} ru={ru}/>:
        <div className="vhx-live-chart-empty" role="status">
          {ru?"Свечи ещё не получены. Дождитесь ответа выбранного источника.":"No verified bars received for this market yet."}
        </div>}
      <div className="vhx-live-evidence">
        <div><span>{ru?"Режим рынка":"Observed regime"}</span>
          <strong>{ready?analysis?.direction??"—":"—"}</strong></div>
        <div><span>RSI · 14</span><strong>{ready&&analysis?.rsi14!=null?analysis.rsi14.toFixed(1):"—"}</strong></div>
        <div><span>ATR · 14</span><strong>{ready?safePrice(analysis?.atr14):"—"}</strong></div>
        <div><span>{ru?"Поддержка":"Support"}</span>
          <strong>{ready?safePrice(analysis?.supports[0]?.price):"—"}</strong></div>
        <div><span>{ru?"Сопротивление":"Resistance"}</span>
          <strong>{ready?safePrice(analysis?.resistances[0]?.price):"—"}</strong></div>
      </div>
      <div className="vhx-live-decision">
        <div>
          <span className="vhx-eyebrow">HELIX / DECISION & EXECUTION</span>
          <strong>{ru?"Решения HELIX проверяются отдельно":"HELIX decisions are account-verified"}</strong>
          <p>{ru
            ?"LONG / SHORT / WAIT — возможные исходы стратегии, а не автоматически сформированный сигнал этого графика. Реальные решения, риск и исполнения смотрите в подключённом HELIX."
            :"LONG / SHORT / WAIT are strategy outcomes, not signals generated by this chart. View actual decisions, risk and execution in your connected HELIX workspace."}</p>
        </div>
        <div className="vhx-live-decision-options" aria-label={ru?"Возможные решения":"Possible decisions"}>
          <span>LONG</span><span>SHORT</span><span>WAIT</span>
        </div>
      </div>
    </>}
    <footer className="vhx-live-terminal-foot">
      <span><ShieldCheck size={14} aria-hidden="true"/>
        {ru?"Проверка данных не предоставляет торговый допуск":"Market observations do not grant trading authority"}</span>
      <div>
        <Link to="/helix-private" search={{view:"positions",mode:"live"}}>
          {ru?"Ордера и позиции":"Orders & positions"} <ArrowUpRight size={13} aria-hidden="true"/></Link>
        <Link to="/helix-private" search={{view:"risk",mode:"live"}}>
          Risk Mandate <ArrowUpRight size={13} aria-hidden="true"/></Link>
      </div>
    </footer>
  </section>;
}
