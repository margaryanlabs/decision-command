import {useEffect,useState} from "react";
import {ArrowUpRight} from "lucide-react";
import {fetchEyeOverview,type EyeOverviewSymbol,type EyeOverviewObservation} from "@/domain/eye-market-overview";
const energy=["WTI","BRENT","NATGAS"] as const;
const equity=["SPY","QQQ"] as const;
const labels:Record<EyeOverviewSymbol,[string,string]>={WTI:["Нефть WTI · спот","WTI crude · spot"],BRENT:["Нефть Brent · спот","Brent crude · spot"],NATGAS:["Природный газ · Henry Hub","Natural gas · Henry Hub"],SPY:["SPY · ETF S&P 500","SPY · S&P 500 ETF"],QQQ:["QQQ · ETF Nasdaq-100","QQQ · Nasdaq-100 ETF"]};
export function VetoEyeMarketOverview({ru,revision}:{ru:boolean;revision:number}){
  const [rows,setRows]=useState<Partial<Record<EyeOverviewSymbol,EyeOverviewObservation|null>>>({});
  const [equities,setEquities]=useState(false);
  useEffect(()=>{
    const c=new AbortController();
    setRows({});
    const symbols:readonly EyeOverviewSymbol[]=equities?[...energy,...equity]:energy;
    for(const symbol of symbols)void fetchEyeOverview(symbol,c.signal).then(value=>{
      if(!c.signal.aborted)setRows(old=>({...old,[symbol]:value}));
    });
    return()=>c.abort();
  },[revision,equities]);
  const fmt=(v:number)=>v.toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:2,minimumFractionDigits:2});
  const render=(symbol:EyeOverviewSymbol)=>{
    const row=rows[symbol],loading=!(symbol in rows)&&(symbol!=="SPY"&&symbol!=="QQQ"||equities);
    return <article key={symbol}>
      <h3>{labels[symbol][ru?0:1]}</h3>
      <strong>{row?"$"+fmt(row.value):"—"}</strong>
      <span>{row?row.period+" · "+(ru?(symbol==="NATGAS"?"USD / млн БТЕ":symbol==="WTI"||symbol==="BRENT"?"USD / баррель":"USD / пай"):row.unit):loading?(ru?"Загрузка":"Loading"):ru?"Нет данных":"Unavailable"}</span>
      {row?.change20!=null&&<span data-direction={row.change20>0?"up":row.change20<0?"down":"unknown"}>{row.change20>0?"+":""}{fmt(row.change20)}% · {ru?"20 наблюдений":"20 observations"}</span>}
      {row?<a href={row.sourceUrl} target="_blank" rel="noopener noreferrer">{row.source} <ArrowUpRight size={12} aria-hidden="true"/></a>:<small>{symbol==="SPY"||symbol==="QQQ"?"Twelve Data":"EIA / FRED"}</small>}
    </article>;
  };
  return <section className="vel-world-cross-market" aria-label={ru?"Акции и сырьё":"Equities and commodities"}>
    <div className="vel-world-cross-heading"><div><h3>{ru?"Энергетика":"Energy"}</h3><p>{ru?"Опубликованные спотовые цены EIA.":"Published EIA spot prices."}</p></div></div>
    <div className="vel-world-brief-metrics vel-world-energy-metrics">{energy.map(render)}</div>
    <div className="vel-world-cross-heading"><div><h3>{ru?"Фондовый рынок":"Equities"}</h3><p>{ru?"Цены закрытия ETF с поправкой на сплиты, без дивидендов.":"Split-adjusted ETF closes, excluding dividends."}</p></div>
      {!equities&&<button type="button" onClick={()=>setEquities(true)}>{ru?"Загрузить котировки":"Load quotes"}</button>}</div>
    {equities?<div className="vel-world-brief-metrics vel-world-equity-metrics">{equity.map(render)}</div>:null}
    <p>{ru?"Изменение за 20 наблюдений рассчитано отдельно по каждому ряду. Даты могут различаться; это не синхронное сравнение и не оценка причинности.":"20-observation changes are calculated separately for each series. Dates may differ; this is neither a synchronized comparison nor causal analysis."}</p>
  </section>;
}
