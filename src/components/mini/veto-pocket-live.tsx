import { useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, Clock3, Info, RefreshCw, ShieldCheck, ShieldAlert, TrendingDown, TrendingUp } from "lucide-react";
import { AUTO_CHART_SYMBOLS, type ChartInterval } from "@/domain/veto-auto-chart-analysis";
import { getVetoAutoChart, type AutoChartResponse } from "./veto-auto-chart.functions";
import "./veto-pocket-live.css";
import { VetoEngineReadOnly } from "./veto-engine-readonly";
import { usePublicEvidenceClock } from "./use-public-evidence-clock";

type PublicStatus = { key:string; loading:boolean; result:AutoChartResponse|null };
const words=(ru:boolean,r:string,en:string)=>ru?r:en;
const formatPrice=(value:number)=>new Intl.NumberFormat("en-US",{
  maximumFractionDigits:value>=100?2:value>=1?4:7,
}).format(value);

/**
 * Telegram LIVE is a public-observation desk, not a streaming trade feed.
 * The original Decision Engine remains disabled in this public surface.
 */
export function VetoPocketLive({ru,onChart,onSymbolChange,initialSymbol="BTC",selectionRevision=0,active=true}:{
  ru:boolean;onChart:(symbol:string)=>void;onSymbolChange?:(symbol:string)=>void;initialSymbol?:string;
  selectionRevision?:number;active?:boolean;
}) {
  const [symbol,setSymbol]=useState(()=>
    AUTO_CHART_SYMBOLS.some(s=>s===initialSymbol)?initialSymbol:"BTC");
  const lastSelection=useRef({symbol:initialSymbol,revision:selectionRevision});
  useEffect(()=>{
    if(lastSelection.current.symbol===initialSymbol&&
       lastSelection.current.revision===selectionRevision)return;
    lastSelection.current={symbol:initialSymbol,revision:selectionRevision};
    if(AUTO_CHART_SYMBOLS.some(s=>s===initialSymbol))setSymbol(initialSymbol);
  },[initialSymbol,selectionRevision]);
  const [interval,setInterval]=useState<ChartInterval>("15m");
  const [refreshKey,setRefreshKey]=useState(0);
  const [status,setStatus]=useState<PublicStatus>({key:"",loading:true,result:null});
  const sourceNow=usePublicEvidenceClock(active);
  const key=symbol+"/"+interval;
  useEffect(()=>{
    if(!active)return;
    let canceled=false;
    let inFlight=false;
    const update=async()=>{
      if(canceled||inFlight||document.visibilityState==="hidden")return;
      inFlight=true;
      const started=Date.now();
      setStatus(prev=>{
        const valid=prev.key===key&&prev.result&&prev.result.expiresAt>started?prev.result:null;
        return {key,loading:true,result:valid};
      });
      try{
        const response=await getVetoAutoChart({data:{symbol,interval}});
        if(canceled)return;
        const now=Date.now();
        setStatus(prev=>{
          const fresh=response&&response.symbol===symbol&&response.interval===interval&&
            response.expiresAt>now?response:null;
          const fallback=prev.key===key&&prev.result&&prev.result.expiresAt>now?prev.result:null;
          return {key,loading:false,result:fresh??fallback};
        });
      }catch{
        if(!canceled)setStatus(prev=>{
          const valid=prev.key===key&&prev.result&&prev.result.expiresAt>Date.now()?prev.result:null;
          return {key,loading:false,result:valid};
        });
      }finally{inFlight=false;}
    };
    void update();
    const timer=window.setInterval(()=>void update(),35_000);
    const onForeground=()=>{if(document.visibilityState==="visible")void update();};
    document.addEventListener("visibilitychange",onForeground);
    window.addEventListener("focus",onForeground);
    return ()=>{
      canceled=true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",onForeground);
      window.removeEventListener("focus",onForeground);
    };
  },[symbol,interval,refreshKey,key,active]);

  const busy=status.key===key&&status.loading;
  const result=status.key===key&&status.result&&status.result.expiresAt>sourceNow
    ? status.result : null;
  const expired=status.key===key&&status.result!==null&&status.result.expiresAt<=sourceNow;
  const current=result?.bars.at(-1)??null;
  const previous=result?.bars.at(-2)??null;
  const change=current&&previous&&previous.close>0
    ? (current.close-previous.close)/previous.close*100 : null;
  const trend=result?.analysis.trend??null;
  return <section className="vc-pocket-live" aria-label={words(ru,"Рынок VETO LIVE","VETO LIVE market desk")} aria-busy={busy}>
    <header className="vc-pocket-live__header">
      <span className="vc-pocket-live__kicker"><Activity size={14}/> VETO / MARKET OBSERVATIONS</span>
      <h1>VETO <em>LIVE</em></h1>
      <p>{words(ru,
        "Наблюдай проверенные закрытые свечи и техническую структуру рынка. Это не поток биржевых тиков и не рекомендации на вход.",
        "Follow verified completed market candles and technical structure. Not a tick feed or entry recommendations.")}</p>
    </header>
    <div className="vc-pocket-live__controls">
      <label><span>{words(ru,"Актив","Asset")}</span>
        <select value={symbol} onChange={e=>{const next=e.currentTarget.value;if(!AUTO_CHART_SYMBOLS.some(s=>s===next))return;setSymbol(next);onSymbolChange?.(next);}}>
          {AUTO_CHART_SYMBOLS.map(asset=><option value={asset} key={asset}>{asset}/USDT</option>)}
        </select>
      </label>
      <label><span>{words(ru,"Интервал","Interval")}</span>
        <select value={interval} onChange={e=>setInterval(e.currentTarget.value as ChartInterval)}>
          <option value="15m">15M</option><option value="1h">1H</option>
        </select>
      </label>
      <button type="button" aria-label={words(ru,"Обновить наблюдения","Refresh observations")}
        disabled={busy} onClick={()=>setRefreshKey(value=>value+1)}>
        <RefreshCw size={18}/></button>
    </div>
    {busy&&result?<div className="vc-pocket-live__fetch-state" role="status">{words(ru,"Обновляем подтверждённые свечи…","Refreshing verified candles…")}</div>:null}
    {result&&current ? <>
      <div className="vc-pocket-live__quote">
        <span className="vc-pocket-live__source"><ShieldCheck size={15}/> HYPERLIQUID / CLOSED OHLCV</span>
        <div className="vc-pocket-live__price">
          <strong>{formatPrice(current.close)}</strong>
          <small>USDT</small>
        </div>
        <div className="vc-pocket-live__change">
          {change!==null?<span data-positive={change>=0}>
            {change>=0?<TrendingUp size={16}/>:<TrendingDown size={16}/>}
            {change>=0?"+":""}{change.toFixed(2)}%
          </span>:null}
          <span>{words(ru,"Изменение за одну закрытую свечу","Change over one completed candle")}</span>
        </div>
        <div className="vc-pocket-live__time"><Clock3 size={14}/>
          {words(ru,"Последняя закрытая свеча","Last completed bar")} · {new Date(current.closedAt).toLocaleString(ru?"ru-RU":"en-GB",{
            timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
          })} UTC
        </div>
      </div>
      <div className="vc-pocket-live__readouts">
        <div><span>EMA / {words(ru,"структура","structure")}</span>
          <strong>{trend==="UP"?words(ru,"Восходящая","Upward"):trend==="DOWN"?words(ru,"Нисходящая","Downward"):words(ru,"Без направления","Inconclusive")}</strong>
          <small>{words(ru,"Алгоритмическая оценка, не сигнал","Algorithmic reading, not a signal")}</small>
        </div>
        <div><span>RSI (14)</span>
          <strong>{result.analysis.rsi14===null?"—":result.analysis.rsi14.toFixed(1)}</strong>
          <small>{words(ru,"По закрытым свечам","Completed candles only")}</small>
        </div>
        <div><span>{words(ru,"Подтверждённые зоны","Observed zones")}</span>
          <strong>{result.analysis.bands.length}</strong>
          <small>{words(ru,"Исторические уровни, не прогноз","Historical levels, not a forecast")}</small>
        </div>
        <div><span>{words(ru,"Свечей в расчёте","Analyzed bars")}</span>
          <strong>{result.bars.length}</strong><small>{interval.toUpperCase()} / Hyperliquid</small>
        </div>
      </div>
    </>:<div className="vc-pocket-live__unavailable" role="status">
      {status.key===key&&status.loading?<Activity size={24}/>:<ShieldAlert size={24}/>}
      <strong>{expired?words(ru,"Наблюдения устарели","Observations expired"):
        status.key!==key||busy?words(ru,"Получаем наблюдения","Loading observations"):
        words(ru,"Подтверждённых данных пока нет","Verified data unavailable")}</strong>
      <p>{expired?words(ru,"Ранее подтверждённые свечи больше не актуальны. Обнови данные.",
        "Previously verified candle evidence expired. Refresh the observations."):
        words(ru,"Никаких подставных цен или сигналов. Проверь соединение либо выбери другой интервал.",
        "No made-up prices or signals. Check connectivity or choose another interval.")}</p>
      {!busy?<button type="button" className="vc-pocket-live__retry"
        onClick={()=>setRefreshKey(x=>x+1)}><RefreshCw size={16}/>
        {words(ru,"Повторить проверку","Retry observations")}
      </button>:null}
    </div>
    <VetoEngineReadOnly ru={ru} symbol={symbol} active={active}/>
    <button type="button" className="vc-pocket-live__chart" onClick={()=>onChart(symbol)}>
      <span>{words(ru,"Подробный AUTO CHART","Open full AUTO CHART")}</span><ArrowRight size={19}/>
    </button>
    <p className="vc-pocket-live__foot"><Info size={15}/>{words(ru,
      "Блок показывает цену закрытия последней подтверждённой свечи, не цену исполнения прямо сейчас. Биржевые ордера и приватные аккаунты не подключены.",
      "Displayed value is the last verified candle close, not an executable real-time quote. Orders and private accounts are not connected.")}</p>
  </section>;
}
